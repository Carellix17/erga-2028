/**
 * Regole per i template server-side (email): i template sono SEMPRE file fissi
 * nel repo; i valori dell'utente entrano solo come dati (props JSX, che React
 * esce per default) e non diventano mai sorgente, nome di template o
 * espressione. Nessuna dipendenza, così si testano senza Deno.
 */

// deno-lint-ignore no-control-regex
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g;

/** Testo breve per un template: solo stringhe, senza caratteri di controllo, lunghezza limitata. */
export function safeTemplateText(value: unknown, max = 120): string | undefined {
  if (typeof value !== "string") return undefined;
  const cleaned = value.replace(CONTROL_CHARS, " ").trim().slice(0, max);
  return cleaned.length ? cleaned : undefined;
}

/**
 * Tiene solo i valori primitivi (stringa, numero, booleano) con chiave propria.
 * Oggetti, array, funzioni e `__proto__` non raggiungono mai le props del template.
 */
export function sanitizeTemplateData(data: unknown): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = Object.create(null);
  if (typeof data !== "object" || data === null || Array.isArray(data)) return { ...out };
  for (const key of Object.keys(data)) {
    if (key === "__proto__") continue;
    const value = (data as Record<string, unknown>)[key];
    if (typeof value === "string") {
      const text = value.replace(CONTROL_CHARS, " ").slice(0, 500);
      out[key] = text;
    } else if (typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value))) {
      out[key] = value;
    }
  }
  return { ...out };
}

/** Lookup solo su chiavi proprie: "constructor", "__proto__", "toString" non sono template. */
export function pickOwn<T>(map: Record<string, T>, key: unknown): T | undefined {
  if (typeof key !== "string") return undefined;
  return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : undefined;
}

/** Link mailto con l'indirizzo codificato: niente `?`, `&`, virgolette o spazi che cambino il link. */
export function mailtoHref(address: unknown): string {
  const value = typeof address === "string" ? address.replace(CONTROL_CHARS, "").trim().slice(0, 254) : "";
  return `mailto:${encodeURIComponent(value).replace(/%40/g, "@")}`;
}
