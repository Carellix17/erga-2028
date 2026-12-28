/**
 * Validazione della FORMA dell'input prima che arrivi al database.
 *
 * Le Edge Function parlano con Postgres tramite supabase-js/PostgREST: un valore
 * che arriva dal body e non è uno scalare del tipo atteso (oggetto, array,
 * stringa-operatore come "x,id.neq.0") cambia la forma del filtro o produce un
 * errore 22P02. Questi helper costruiscono i valori da campi espliciti e
 * restituiscono `null` quando il valore non è quello atteso: chi chiama risponde
 * 400 senza toccare il DB. Nessuna dipendenza, così si testano senza Deno.
 */
import { isUuid } from "./ownership.ts";

/** UUID normalizzato (trim + minuscolo) oppure null. Mai oggetti, array o numeri. */
export function uuidOrNull(value: unknown): string | null {
  return isUuid(value) ? value.trim().toLowerCase() : null;
}

/**
 * Elenco di UUID: deve essere un array di al massimo `max` UUID validi.
 * Un solo elemento non valido invalida tutto l'elenco (niente filtraggio
 * silenzioso: il client ha mandato qualcosa di inatteso). Duplicati rimossi.
 */
export function uuidList(value: unknown, max: number): string[] | null {
  if (!Array.isArray(value) || value.length > max) return null;
  const out: string[] = [];
  for (const item of value) {
    const id = uuidOrNull(item);
    if (!id) return null;
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

/** Stringa di lunghezza 1..max (dopo trim) oppure null. Non converte altri tipi. */
export function boundedString(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length >= 1 && trimmed.length <= max ? trimmed : null;
}

/** Intero finito in [min, max] oppure null. Le stringhe numeriche NON passano. */
export function finiteInt(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isInteger(value)) return null;
  return value >= min && value <= max ? value : null;
}

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export interface PlainRecordOptions<V> {
  /** Numero massimo di chiavi. */
  maxKeys: number;
  /** Se presente, solo queste chiavi sono ammesse. */
  allowedKeys?: readonly string[];
  /** Lunghezza massima di ogni chiave. */
  maxKeyLength?: number;
  /** Controllo di ogni valore. */
  isValue: (value: unknown) => value is V;
}

/**
 * Oggetto "piatto" con chiavi e valori controllati, oppure null.
 * Rifiuta array, null, chiavi con prefisso `$` (operatori in stile Mongo),
 * `__proto__`/`constructor`/`prototype`, chiavi non ammesse e valori non validi.
 * Restituisce una COPIA senza prototipo: i campi non verificati non passano.
 */
export function plainRecord<V>(value: unknown, options: PlainRecordOptions<V>): Record<string, V> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) return null;
  const keys = Object.keys(value);
  if (keys.length > options.maxKeys) return null;
  const maxKeyLength = options.maxKeyLength ?? 80;
  const out: Record<string, V> = Object.create(null);
  for (const key of keys) {
    if (key.length === 0 || key.length > maxKeyLength) return null;
    if (key.startsWith("$") || FORBIDDEN_KEYS.has(key)) return null;
    if (options.allowedKeys && !options.allowedKeys.includes(key)) return null;
    const v = (value as Record<string, unknown>)[key];
    if (!options.isValue(v)) return null;
    out[key] = v;
  }
  return out;
}

/** true se il valore JSON serializzato non supera `maxBytes` (e non è ciclico). */
export function jsonWithinSize(value: unknown, maxBytes: number): boolean {
  try {
    const text = JSON.stringify(value);
    if (text === undefined) return true;
    return new TextEncoder().encode(text).length <= maxBytes;
  } catch {
    return false;
  }
}

/** Chiave di `user_data`: identificatore breve, solo caratteri sicuri. */
export const USER_DATA_KEY_RE = /^[A-Za-z0-9_.:-]{1,100}$/;
export function userDataKey(value: unknown): string | null {
  return typeof value === "string" && USER_DATA_KEY_RE.test(value) ? value : null;
}

export type OptionalUuid = { ok: true; value: string | null } | { ok: false };

/**
 * Id facoltativo: assente/null/"" → { ok: true, value: null }; UUID valido →
 * normalizzato; qualsiasi altra cosa (oggetto, array, numero, stringa-operatore)
 * → { ok: false }, da trasformare in 400.
 */
export function optionalUuid(value: unknown): OptionalUuid {
  if (value === undefined || value === null || value === "") return { ok: true, value: null };
  const id = uuidOrNull(value);
  return id ? { ok: true, value: id } : { ok: false };
}
