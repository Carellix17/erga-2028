/**
 * Autorizzazione a livello di oggetto (object-level) per le Edge Function.
 *
 * Le Edge Function usano la chiave di servizio: l'RLS di Postgres NON le
 * protegge. Ogni record raggiunto tramite un id che arriva dal client deve
 * quindi essere verificato qui, contro l'identità ricavata dal token di
 * sessione (`validateAuth`), mai da campi del body (userId, ruoli, ecc.).
 *
 * Gli helper sono volutamente "stupidi" e senza dipendenze, così si testano
 * con un client finto.
 */

// deno-lint-ignore no-explicit-any
type Db = any;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Tabelle su cui `ownedIds`/`ownsRecord` possono essere chiamate. L'identificatore
 * di tabella non deve mai arrivare dal client: lista chiusa, controllata a runtime.
 */
export const OWNERSHIP_TABLES = ["study_contexts", "evaluations", "mini_lessons", "exercise_jobs"] as const;
export type OwnershipTable = (typeof OWNERSHIP_TABLES)[number];

export function assertOwnershipTable(table: string): asserts table is OwnershipTable {
  if (!(OWNERSHIP_TABLES as readonly string[]).includes(table)) {
    throw new Error(`Tabella non ammessa per il controllo di proprietà: ${String(table)}`);
  }
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value.trim());
}

/**
 * Identificatori con cui un utente può risultare proprietario di una riga:
 * il suo uuid e, per i dati storici salvati prima della migrazione, la sua
 * email (presa dal token verificato, mai dal body).
 */
export function ownerIds(userId: string, userEmail?: string | null): string[] {
  const legacy = userEmail && userEmail !== userId ? userEmail : null;
  return legacy ? [userId, legacy] : [userId];
}

/**
 * Alcune tabelle (es. `evaluations`) hanno `user_id` di tipo **uuid**, non text.
 * Interrogarle con l'email dei dati storici fa fallire l'intera query in
 * Postgres (22P02), e l'helper la leggerebbe come "non è tuo": per quelle
 * tabelle si passa `{ uuidOwners: true }`, che scarta gli identificatori non-uuid.
 * (Su una colonna uuid non possono comunque esistere righe intestate a un'email.)
 */
export interface OwnerColumnOptions {
  uuidOwners?: boolean;
}

/**
 * Restituisce l'insieme degli id (tra quelli richiesti) che appartengono
 * davvero all'utente. Gli id non UUID e gli id altrui vengono semplicemente
 * esclusi: chi chiama decide se rifiutare la richiesta.
 */
export async function ownedIds(
  supabase: Db,
  table: string,
  ids: unknown[],
  owners: string[],
  options: OwnerColumnOptions = {},
): Promise<Set<string>> {
  assertOwnershipTable(table);
  const wanted = [...new Set(ids.filter(isUuid).map((id) => id.trim().toLowerCase()))];
  const ownerList = options.uuidOwners ? owners.filter(isUuid) : owners;
  if (wanted.length === 0 || ownerList.length === 0) return new Set();
  const { data, error } = await supabase
    .from(table)
    .select("id")
    .in("id", wanted)
    .in("user_id", ownerList);
  if (error || !Array.isArray(data)) return new Set();
  return new Set(data.map((row: { id: string }) => String(row.id).toLowerCase()));
}

/** Vero solo se `id` è un UUID e la riga di `table` appartiene all'utente. */
export async function ownsRecord(
  supabase: Db,
  table: string,
  id: unknown,
  owners: string[],
  options: OwnerColumnOptions = {},
): Promise<boolean> {
  if (!isUuid(id)) return false;
  const owned = await ownedIds(supabase, table, [id], owners, options);
  return owned.has(id.trim().toLowerCase());
}

/**
 * Un percorso di storage è accettabile solo se sta nella cartella dell'utente
 * e non può uscirne (niente "..", niente barre rovesciate, niente "//").
 */
export function isOwnStoragePath(path: unknown, userId: string): boolean {
  if (typeof path !== "string" || !path) return false;
  if (!path.startsWith(`${userId}/`)) return false;
  if (path.includes("\\") || path.includes("//") || path.includes("\0")) return false;
  return !path.split("/").some((segment) => segment === ".." || segment === ".");
}

/**
 * Come `isOwnStoragePath`, ma compatibile con i percorsi storici. Sul database
 * live (2027-01-02, 113 percorsi): 111 hanno come cartella l'uuid del
 * proprietario; 2 hanno come cartella l'EMAIL (riga intestata all'uuid); altri
 * contesti del gennaio 2026 sono intestati a un vecchio username (né uuid né
 * email) e nessun utente attuale può raggiungerli. Qui la cartella è accettata
 * solo se è l'uuid del chiamante o la sua email. L'email viene sempre dal
 * token verificato, mai dal body: un altro utente non può avere la stessa
 * email. La cartella uuid di un ALTRO utente resta respinta. Richiede anche un
 * nome file non vuoto (niente "uid/" da solo).
 */
export function isOwnStoragePathOrLegacy(path: unknown, userId: string, userEmail?: string | null): boolean {
  if (typeof path !== "string" || !path || path.endsWith("/")) return false;
  if (isOwnStoragePath(path, userId)) return true;
  const email = typeof userEmail === "string" ? userEmail.trim() : "";
  if (!email || email === userId || !email.includes("@") || email.includes("/") || email.includes("\\")) return false;
  const slash = path.indexOf("/");
  if (slash <= 0 || path.slice(0, slash).toLowerCase() !== email.toLowerCase()) return false;
  return isOwnStoragePath(`${email}${path.slice(slash)}`, email);
}
