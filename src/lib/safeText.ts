/**
 * Testo che arriva da richiesta/server (parametri URL, nomi di client OAuth,
 * messaggi d'errore, valori di form) e viene mostrato in pagina.
 *
 * L'escape HTML lo fa React quando il valore è un figlio JSX: qui si limitano
 * solo lunghezza e caratteri invisibili/di controllo (spoofing, bidi override,
 * log injection). Mai passare questi valori a HTML grezzo.
 */

// eslint-disable-next-line no-control-regex
const INVISIBLE = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\u2028\u2029\ufeff]/g;

export function displayText(value: unknown, max = 200): string {
  if (typeof value !== "string") return "";
  const clean = value.replace(INVISIBLE, "").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

/** Messaggio d'errore sicuro da mostrare: stringa, limitata, o il fallback. */
export function errorMessage(err: unknown, fallback: string, max = 300): string {
  const raw = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  return displayText(raw, max) || fallback;
}

/** Path per canonical/og:url: solo caratteri di un path normale, altrimenti "/". */
export function safeCanonicalPath(path: unknown): string {
  if (typeof path !== "string" || path.length > 200) return "/";
  if (!/^\/[A-Za-z0-9/_.-]*$/.test(path) || path.startsWith("//") || path.split("/").includes("..")) return "/";
  return path;
}
