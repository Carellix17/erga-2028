/**
 * Harness dei test di autorizzazione: esegue gli HANDLER REALI delle Edge
 * Function (supabase/functions/<nome>/index.ts) contro un database finto,
 * con la sessione di un utente specifico. Così un test come
 * "Bob non può leggere il percorso di Alice" prova il comportamento del
 * codice che gira in produzione, non una copia.
 */
import { vi } from "vitest";
import { FakeDb, installDb, tokenFor, type FakeUser, type Row } from "./fakeDb";

const loaders = import.meta.glob("../../../supabase/functions/*/index.ts");

const ENV: Record<string, string> = {
  SUPABASE_URL: "https://project.supabase.test",
  SUPABASE_ANON_KEY: "anon-key-test",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-key-test",
  SUPABASE_PUBLISHABLE_KEY: "anon-key-test",
  // Con una chiave configurata il provider AI viene davvero tentato (via fetch finto):
  // senza, "nessuna chiamata AI in uscita" sarebbe vero per ragioni sbagliate.
  ERGA_GEMINI_KEY_APRIL: "gemini-key-test",
};

type G = { __edgeHandler?: (req: Request) => Promise<Response> | Response; Deno?: unknown };

function installDeno() {
  (globalThis as unknown as G).Deno = {
    env: { get: (k: string) => ENV[k] },
    serve: (handler: (req: Request) => Promise<Response> | Response) => {
      (globalThis as unknown as G).__edgeHandler = handler;
    },
  };
}

export interface CallOptions {
  /** Utente della sessione; omesso = nessun Authorization. */
  as?: FakeUser | null;
  /** Token grezzo (per provare token falsi/scaduti). Ha la precedenza su `as`. */
  rawToken?: string;
  body?: Record<string, unknown>;
  method?: string;
  headers?: Record<string, string>;
}

export interface CallResult {
  status: number;
  json: unknown;
  text: string;
  headers: Headers;
}

export interface Scenario {
  db: FakeDb;
  alice: FakeUser;
  bob: FakeUser;
  /** Chiamate fetch uscite dal codice (le chiamate AI/rete non devono partire in un rifiuto). */
  fetchCalls: string[];
  /** Corpi delle richieste in uscita (per verificare cosa verrebbe inviato al modello). */
  fetchBodies: string[];
  call(fn: string, opts?: CallOptions): Promise<CallResult>;
}

const uuid = () => crypto.randomUUID();

export async function newScenario(): Promise<Scenario> {
  vi.resetModules();
  const db = new FakeDb();
  installDb(db);
  installDeno();

  const alice = db.registerUser({ id: uuid(), email: "alice@example.test" });
  const bob = db.registerUser({ id: uuid(), email: "bob@example.test" });

  const fetchCalls: string[] = [];
  const fetchBodies: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: unknown, init?: { body?: unknown }) => {
      fetchCalls.push(String(typeof input === "string" ? input : (input as { url?: string })?.url ?? input));
      fetchBodies.push(String(init?.body ?? ""));
      // 400: non transitorio, così i fallback AI passano oltre senza attese di retry.
      return new Response(JSON.stringify({ error: "rete non disponibile nei test" }), { status: 400 });
    }),
  );

  const handlers = new Map<string, (req: Request) => Promise<Response> | Response>();

  async function handlerFor(fn: string) {
    const cached = handlers.get(fn);
    if (cached) return cached;
    const key = `../../../supabase/functions/${fn}/index.ts`;
    const load = loaders[key];
    if (!load) throw new Error(`Edge Function sconosciuta: ${fn}`);
    (globalThis as unknown as G).__edgeHandler = undefined;
    await load();
    const handler = (globalThis as unknown as G).__edgeHandler;
    if (!handler) throw new Error(`${fn}: nessun handler registrato da serve()`);
    handlers.set(fn, handler);
    return handler;
  }

  return {
    db,
    alice,
    bob,
    fetchCalls,
    fetchBodies,
    async call(fn, opts = {}) {
      const handler = await handlerFor(fn);
      const headers: Record<string, string> = { "Content-Type": "application/json", ...(opts.headers ?? {}) };
      const token = opts.rawToken ?? (opts.as ? tokenFor(opts.as) : undefined);
      if (token) headers.Authorization = `Bearer ${token}`;
      const method = opts.method ?? "POST";
      const req = new Request(`https://project.supabase.test/functions/v1/${fn}`, {
        method,
        headers,
        body: method === "GET" || method === "HEAD" ? undefined : JSON.stringify(opts.body ?? {}),
      });
      const res = await handler(req);
      const text = await res.text();
      let json: unknown = null;
      try {
        json = JSON.parse(text);
      } catch { /* risposta non JSON (es. SSE) */ }
      return { status: res.status, json, text, headers: res.headers };
    },
  };
}

/** Dati realistici e *riconoscibili* di un utente: il marcatore SECRET finisce nelle risposte solo se c'è una fuga. */
export interface SeededUser {
  user: FakeUser;
  secret: string;
  contextId: string;
  lessonIds: string[];
  eventId: string;
  evaluationId: string;
  figureLessonId: string;
  pushEndpoint: string;
  pushKeys: { p256dh: string; auth: string };
}

export function seedUser(s: Scenario, user: FakeUser): SeededUser {
  const { db } = s;
  const name = user.email.split("@")[0].toUpperCase();
  const secret = `SECRET-${name}-CONTENT`;
  const [ctx] = db.seed("study_contexts", [{
    user_id: user.id,
    file_name: `Dispensa di ${name}`,
    file_path: `${user.id}/dispensa.pdf`,
    content: `${secret} ${"testo ".repeat(40)}`,
    processing_status: "completed",
    generation_status: "idle",
    subject_family: "scientifiche",
    subject: "Fisica",
    is_demo: false,
    new_material_pending: false,
  }]);
  const lessons = db.seed("mini_lessons", [0, 1].map((i) => ({
    user_id: user.id,
    context_id: ctx.id,
    title: `Lezione ${i} di ${name}`,
    concept: `${secret} concetto ${i}`,
    explanation: `${secret} spiegazione ${i}`,
    example: null,
    exercises: [],
    lesson_order: i,
    is_generated: true,
  })));
  db.seed("lesson_progress", [{
    user_id: user.id,
    context_id: ctx.id,
    current_lesson_index: 1,
    completed_lessons: [{ order: 0 }],
    final_test: null,
  }]);
  const [evaluation] = db.seed("evaluations", [{ user_id: user.id, title: `Verifica di ${name}` }]);
  const [event] = db.seed("study_events", [{
    user_id: user.id,
    subject: "Fisica",
    title: `Studio di ${name}`,
    event_date: "2027-01-10",
    event_type: "study",
    status: "planned",
    version: 3,
    context_id: ctx.id,
    notes: secret,
  }]);
  db.seed("user_data", [{ user_id: user.id, key: "settings", value: { secret } }]);
  db.seed("user_profiles", [{ user_id: user.id, institute_type: "liceo_scientifico", subject_levels: {}, first_name: name, school: secret }]);
  db.seed("cognitive_profiles", [{ user_id: user.id, nome: name, istituto: secret, log_score: 70, mem_score: 60, foc_score: 50, voc_score: 40, ans_score: 30, app_score: 20 }]);
  db.seed("lesson_figures", [{
    lesson_id: lessons[0].id,
    user_id: user.id,
    context_id: ctx.id,
    page_number: 1,
    figure_index: 0,
    bbox: { x: 0, y: 0, width: 100, height: 100 },
    storage_path: `lesson-figures/${lessons[0].id}/p1_f0.jpg`,
    description: secret,
  }]);
  db.seed("exercise_jobs", [{ user_id: user.id, context_id: ctx.id, lesson_ids: [], status: "completed", result: secret }]);
  const pushEndpoint = `https://push.example.test/${name.toLowerCase()}-endpoint`;
  const pushKeys = { p256dh: `${name}-p256dh`, auth: `${name}-auth` };
  db.seed("push_subscriptions", [{ user_id: user.id, endpoint: pushEndpoint, ...pushKeys }]);
  (db.storage["study-pdfs"] ??= new Map()).set(`${user.id}/dispensa.pdf`, secret);
  return {
    user,
    secret,
    contextId: ctx.id as string,
    lessonIds: lessons.map((l: Row) => l.id as string),
    eventId: event.id as string,
    evaluationId: evaluation.id as string,
    figureLessonId: lessons[0].id as string,
    pushEndpoint,
    pushKeys,
  };
}

/**
 * Fotografia di TUTTO ciò che appartiene a un utente (righe con user_id suo,
 * oggetti di storage nella sua cartella). Se un attacco ha toccato qualcosa,
 * la fotografia prima/dopo differisce.
 */
export function snapshotOf(s: Scenario, user: FakeUser): string {
  const rows: Record<string, Row[]> = {};
  for (const [name, list] of Object.entries(s.db.tables)) {
    const mine = list.filter((r) => r.user_id === user.id);
    if (mine.length) rows[name] = JSON.parse(JSON.stringify(mine));
  }
  const files: Record<string, unknown> = {};
  for (const [bucket, store] of Object.entries(s.db.storage)) {
    for (const [path, content] of store) if (path.startsWith(`${user.id}/`)) files[`${bucket}/${path}`] = String(content);
  }
  return JSON.stringify({ rows, files });
}

/** Risposta di rifiuto: errore 4xx/5xx e nessun segreto della vittima nel corpo. */
export function expectDenied(res: CallResult, victimSecret: string, statuses?: number[]) {
  if (statuses) {
    if (!statuses.includes(res.status)) throw new Error(`status ${res.status} non in [${statuses}]: ${res.text.slice(0, 200)}`);
  } else if (res.status < 400) {
    throw new Error(`atteso un rifiuto, ricevuto ${res.status}: ${res.text.slice(0, 200)}`);
  }
  if (res.text.includes(victimSecret)) throw new Error("la risposta contiene dati della vittima");
}

export function rowsOf(s: Scenario, table: string, user: FakeUser): Row[] {
  return s.db.table(table).filter((r) => r.user_id === user.id);
}
