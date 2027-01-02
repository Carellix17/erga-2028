/**
 * Database + Storage finti, in memoria, per i test di autorizzazione.
 *
 * Replicano la semantica dei filtri di PostgREST usata dalle Edge Function
 * (eq / in / is / ilike / gte / lte / order / limit / single / maybeSingle,
 * insert / update / delete / upsert con onConflict) e si comportano come il
 * client con chiave di servizio: NESSUN RLS. È voluto: in produzione le Edge
 * Function bypassano l'RLS, quindi l'unica difesa contro l'accesso a record
 * altrui è il controllo di proprietà scritto nel codice della funzione.
 */

export type Row = Record<string, unknown>;
type Result<T = unknown> = { data: T; error: { message: string; code?: string } | null };

export interface FakeUser {
  id: string;
  email: string;
}

const b64u = (value: unknown) =>
  btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64u = (segment: string) => JSON.parse(atob(segment.replace(/-/g, "+").replace(/_/g, "/")));

/** Sessione "di default" di un utente nei test: stabile e in formato UUID. */
export const defaultSessionId = (user: FakeUser) => `00000000-0000-4000-8000-${user.id.replace(/-/g, "").slice(-12)}`;

/**
 * Token nel formato di un access token Supabase (header.payload.firma, base64url).
 * Lo stub di jose (stubs/jose.ts) considera valida la firma solo se è "valid":
 * i test dei casi ostili la cambiano o alterano header/claims con le opzioni.
 */
export function tokenFor(
  user: FakeUser,
  opts?: { sessionId?: string | null; claims?: Record<string, unknown>; header?: Record<string, unknown>; sig?: string },
): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: Record<string, unknown> = {
    iss: "https://project.supabase.test/auth/v1",
    aud: "authenticated",
    role: "authenticated",
    iat: now,
    exp: now + 3600,
    sub: user.id,
    email: user.email,
    ...(opts?.sessionId === null ? {} : { session_id: opts?.sessionId ?? defaultSessionId(user) }),
    ...(opts?.claims ?? {}),
  };
  const header = { alg: "ES256", typ: "JWT", kid: "test-kid", ...(opts?.header ?? {}) };
  return `${b64u(header)}.${b64u(payload)}.${opts?.sig ?? "valid"}`;
}

function likeToRegExp(pattern: string): RegExp {
  let out = "";
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i];
    if (ch === "\\" && i + 1 < pattern.length) {
      out += pattern[++i].replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    } else if (ch === "%") out += ".*";
    else if (ch === "_") out += ".";
    else out += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${out}$`, "i");
}

const UNIQUE_KEYS: Record<string, string[]> = {
  push_subscriptions: ["endpoint"],
};

/**
 * Colonne uuid del database reale. Postgres rifiuta con 22P02 un confronto tra
 * una colonna uuid e un valore che non è un uuid (es. un'email): l'emulazione
 * è essenziale, perché un fake "tollerante" nasconde proprio questa classe di bug.
 * `evaluations.user_id` è uuid, mentre quasi tutte le altre tabelle usano text.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UUID_COLUMN_NAMES = new Set(["id", "context_id", "evaluation_id", "lesson_id"]);
function isUuidColumn(table: string, col: string): boolean {
  return UUID_COLUMN_NAMES.has(col) || (table === "evaluations" && col === "user_id");
}

type Filter = (row: Row) => boolean;
type RpcHandler = (args: Record<string, unknown>, db: FakeDb) => unknown;

class Query implements PromiseLike<Result> {
  private op: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  private filters: Filter[] = [];
  private payload: Row[] = [];
  private patch: Row = {};
  private conflict: string | null = null;
  private wantsRows = false;
  private columns = "*";
  private orderBy: { col: string; asc: boolean }[] = [];
  private max: number | null = null;
  private mode: "none" | "single" | "maybe" = "none";
  private typeError: { message: string; code: string } | null = null;

  constructor(private db: FakeDb, private table: string) {}

  select(columns = "*") {
    this.columns = columns;
    if (this.op !== "select") this.wantsRows = true;
    return this;
  }
  insert(rows: Row | Row[]) {
    this.op = "insert";
    this.payload = (Array.isArray(rows) ? rows : [rows]).map((r) => ({ ...r }));
    return this;
  }
  upsert(rows: Row | Row[], options?: { onConflict?: string }) {
    this.op = "upsert";
    this.conflict = options?.onConflict ?? null;
    this.payload = (Array.isArray(rows) ? rows : [rows]).map((r) => ({ ...r }));
    return this;
  }
  update(patch: Row) {
    this.op = "update";
    this.patch = { ...patch };
    return this;
  }
  delete() {
    this.op = "delete";
    return this;
  }
  private checkType(col: string, val: unknown) {
    if (isUuidColumn(this.table, col) && typeof val === "string" && !UUID_RE.test(val)) {
      this.typeError ??= { message: `invalid input syntax for type uuid: "${val}"`, code: "22P02" };
    }
  }
  private logFilter(op: string, col: string, val: unknown) {
    this.db.filterLog.push({ table: this.table, op, col, val });
  }
  eq(col: string, val: unknown) {
    this.logFilter("eq", col, val);
    this.checkType(col, val);
    this.filters.push((r) => r[col] === val);
    return this;
  }
  neq(col: string, val: unknown) {
    this.logFilter("neq", col, val);
    this.checkType(col, val);
    this.filters.push((r) => r[col] !== val);
    return this;
  }
  in(col: string, vals: unknown[]) {
    this.logFilter("in", col, vals);
    if (Array.isArray(vals)) for (const v of vals) this.checkType(col, v);
    this.filters.push((r) => Array.isArray(vals) && vals.includes(r[col]));
    return this;
  }
  is(col: string, val: unknown) {
    this.logFilter("is", col, val);
    this.filters.push((r) => (val === null ? r[col] == null : r[col] === val));
    return this;
  }
  ilike(col: string, pattern: string) {
    this.logFilter("ilike", col, pattern);
    const re = likeToRegExp(pattern);
    this.filters.push((r) => typeof r[col] === "string" && re.test(r[col] as string));
    return this;
  }
  gte(col: string, val: unknown) {
    this.filters.push((r) => (r[col] as number) >= (val as number));
    return this;
  }
  lte(col: string, val: unknown) {
    this.filters.push((r) => (r[col] as number) <= (val as number));
    return this;
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.orderBy.push({ col, asc: opts?.ascending !== false });
    return this;
  }
  limit(n: number) {
    this.max = n;
    return this;
  }
  maybeSingle() {
    this.mode = "maybe";
    return this;
  }
  single() {
    this.mode = "single";
    return this;
  }

  private project(rows: Row[]): Row[] {
    if (this.columns === "*" || !this.columns) return rows.map((r) => ({ ...r }));
    const cols = this.columns.split(",").map((c) => c.trim()).filter(Boolean);
    return rows.map((r) => Object.fromEntries(cols.map((c) => [c, r[c]])));
  }

  private shape(rows: Row[]): Result {
    let out = rows;
    for (const { col, asc } of [...this.orderBy].reverse()) {
      out = [...out].sort((a, b) => {
        const x = a[col] as string | number, y = b[col] as string | number;
        return (x === y ? 0 : x! < y! ? -1 : 1) * (asc ? 1 : -1);
      });
    }
    if (this.max !== null) out = out.slice(0, this.max);
    const projected = this.project(out);
    if (this.mode === "maybe") {
      if (projected.length > 1) return { data: null, error: { message: "multiple rows", code: "PGRST116" } };
      return { data: projected[0] ?? null, error: null };
    }
    if (this.mode === "single") {
      if (projected.length !== 1) return { data: null, error: { message: "no single row", code: "PGRST116" } };
      return { data: projected[0], error: null };
    }
    return { data: projected, error: null };
  }

  private run(): Result {
    if (this.typeError) return { data: null, error: this.typeError };
    const rows = this.db.table(this.table);
    const match = (r: Row) => this.filters.every((f) => f(r));

    if (this.op === "select") return this.shape(rows.filter(match));

    if (this.op === "insert" || this.op === "upsert") {
      const inserted: Row[] = [];
      for (const raw of this.payload) {
        const row: Row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), version: 0, ...raw };
        const keys = this.op === "upsert" && this.conflict
          ? this.conflict.split(",").map((k) => k.trim())
          : UNIQUE_KEYS[this.table] ?? [];
        const clash = keys.length ? rows.find((r) => keys.every((k) => r[k] === row[k])) : undefined;
        if (clash) {
          if (this.op === "insert") {
            return { data: null, error: { message: "duplicate key value violates unique constraint", code: "23505" } };
          }
          Object.assign(clash, raw); // come ON CONFLICT DO UPDATE: la riga esistente viene sovrascritta
          inserted.push(clash);
        } else {
          rows.push(row);
          inserted.push(row);
        }
      }
      return this.wantsRows ? this.shape(inserted) : { data: null, error: null };
    }

    if (this.op === "update") {
      const hit = rows.filter(match);
      for (const r of hit) Object.assign(r, this.patch);
      return this.wantsRows ? this.shape(hit) : { data: null, error: null };
    }

    // delete
    const hit = rows.filter(match);
    for (const r of hit) rows.splice(rows.indexOf(r), 1);
    return this.wantsRows ? this.shape(hit) : { data: null, error: null };
  }

  then<A = Result, B = never>(
    onfulfilled?: ((value: Result) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return Promise.resolve().then(() => this.run()).then(onfulfilled, onrejected);
  }
}

export class FakeDb {
  tables: Record<string, Row[]> = {};
  storage: Record<string, Map<string, unknown>> = {};
  storageLog: { op: string; bucket: string; path: string }[] = [];
  /** Se impostato, `storage.remove` risponde con questo errore e non cancella nulla. */
  storageRemoveError: string | null = null;
  rpcHandlers: Record<string, RpcHandler> = {
    check_rate_limit: () => [{ allowed: true, retry_after_seconds: 0 }],
    user_is_pro: () => true,
    is_auth_session_active: () => true,
  };
  rpcLog: { name: string; args: Record<string, unknown> }[] = [];
  /** Ogni filtro (eq/neq/in/is/ilike) ricevuto dal client: per provare che nessun valore non-scalare arriva al DB. */
  filterLog: { table: string; op: string; col: string; val: unknown }[] = [];
  users = new Map<string, FakeUser>();
  /** Quante volte è stato chiesto a GoTrue (auth.getUser) di decidere su un token. */
  getUserCalls = 0;

  table(name: string): Row[] {
    return (this.tables[name] ??= []);
  }

  seed(table: string, rows: Row[]): Row[] {
    const stored = rows.map((r) => ({ id: crypto.randomUUID(), version: 0, ...r }));
    this.table(table).push(...stored);
    return stored;
  }

  /** Copia profonda dello stato di una o più tabelle, per provare che un attacco non ha cambiato nulla. */
  snapshot(...names: string[]): string {
    const tables = names.length ? names : Object.keys(this.tables);
    return JSON.stringify(Object.fromEntries(tables.map((n) => [n, this.table(n)])));
  }

  registerUser(user: FakeUser) {
    this.users.set(user.id, user);
    return user;
  }

  client(opts?: { authHeader?: string }) {
    return buildClient(this, opts);
  }
}

function buildClient(db: FakeDb, opts?: { authHeader?: string }) {
  return {
    from: (table: string) => new Query(db, table),
    rpc: async (name: string, args: Record<string, unknown>): Promise<Result> => {
      db.rpcLog.push({ name, args });
      const h = db.rpcHandlers[name];
      if (!h) return { data: null, error: { message: `rpc ${name} non definita nel test` } };
      try {
        return { data: h(args, db), error: null };
      } catch (e) {
        const err = e as { message?: string; code?: string };
        return { data: null, error: { message: err.message ?? "rpc failed", code: err.code } };
      }
    },
    auth: {
      getUser: async (jwt?: string): Promise<Result<{ user: FakeUser | null }>> => {
        db.getUserCalls++;
        const raw = jwt ?? opts?.authHeader?.replace(/^Bearer\s+/i, "");
        try {
          // GoTrue verifica la firma da sé: qui vale solo "valid" (ES256) o "legacy-valid" (HS256 con il segreto).
          const sig = (raw ?? "").split(".")[2];
          if (sig !== "valid" && sig !== "legacy-valid") throw new Error("invalid signature");
          const payload = fromB64u((raw ?? "").split(".")[1] ?? "");
          const known = db.users.get(payload.sub);
          if (known) return { data: { user: known }, error: null };
        } catch { /* token non valido */ }
        return { data: { user: null }, error: { message: "invalid token" } };
      },
    },
    storage: {
      from: (bucket: string) => ({
        upload: async (path: string, data: unknown): Promise<Result> => {
          db.storageLog.push({ op: "upload", bucket, path });
          (db.storage[bucket] ??= new Map()).set(path, data);
          return { data: { path }, error: null };
        },
        download: async (path: string): Promise<Result> => {
          db.storageLog.push({ op: "download", bucket, path });
          const f = db.storage[bucket]?.get(path);
          if (f === undefined) return { data: null, error: { message: "Object not found" } };
          return { data: new Blob([f as BlobPart]), error: null };
        },
        remove: async (paths: string[]): Promise<Result> => {
          if (db.storageRemoveError) {
            for (const path of paths) db.storageLog.push({ op: "remove-failed", bucket, path });
            return { data: null, error: { message: db.storageRemoveError } };
          }
          const removed: { name: string }[] = [];
          for (const path of paths) {
            db.storageLog.push({ op: "remove", bucket, path });
            if (db.storage[bucket]?.delete(path)) removed.push({ name: path });
          }
          return { data: removed, error: null };
        },
      }),
    },
  };
}

// Lo stato vive su globalThis: i test resettano i moduli (vi.resetModules) a ogni
// scenario, quindi una variabile di modulo sarebbe diversa tra harness e stub.
type G = { __fakeDb?: FakeDb };
export function installDb(db: FakeDb) {
  (globalThis as unknown as G).__fakeDb = db;
}
export function currentDb(): FakeDb {
  const db = (globalThis as unknown as G).__fakeDb;
  if (!db) throw new Error("FakeDb non installato: usa newScenario() nel test");
  return db;
}
