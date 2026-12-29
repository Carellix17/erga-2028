/**
 * URL e immagini che arrivano da contenuto salvato (profilo, chat, testo
 * generato dall'AI da materiali dell'utente) NON sono fidati. React esegue già
 * l'escape del testo; qui si chiudono i due buchi che restano: gli schemi
 * eseguibili (`javascript:`, `data:text/html`…) negli attributi URL, e le
 * immagini remote arbitrarie (pixel di tracciamento / esfiltrazione).
 */

const SAFE_DATA_IMAGE = /^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[a-z0-9+/=\s]+$/i;
/** Host da cui l'app carica davvero immagini remote. */
const IMAGE_HOST_ALLOWLIST = [/^upload\.wikimedia\.org$/i, /^[a-z0-9-]+\.supabase\.co$/i];
const MAX_URL_LENGTH = 2048 * 1024; // le immagini data: possono essere grandi

function stripControl(value: string): string {
  // I browser ignorano tab/newline/controlli dentro lo schema ("java\tscript:").
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\u0000-\u0020\u007f-\u009f\u200b-\u200f\u2028\u2029\ufeff]/g, "");
}

/** http(s) o mailto, per i link cliccabili. Null se non sicuro. */
export function safeLinkHref(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 4096) return null;
  const compact = stripControl(raw);
  if (!compact) return null;
  if (compact.startsWith("#") || (compact.startsWith("/") && !compact.startsWith("//"))) return raw.trim();
  try {
    const u = new URL(compact);
    return ["http:", "https:", "mailto:"].includes(u.protocol) ? u.href : null;
  } catch {
    return null;
  }
}

/** Sorgente immagine ammessa: data:image base64, blob:, https da host noti. */
export function safeImageSrc(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_URL_LENGTH) return null;
  const value = raw.trim();
  if (SAFE_DATA_IMAGE.test(value)) return value;
  const compact = stripControl(value);
  if (compact.startsWith("blob:")) return compact;
  try {
    const u = new URL(compact);
    if (u.protocol !== "https:" || u.username || u.password) return null;
    return IMAGE_HOST_ALLOWLIST.some((re) => re.test(u.hostname)) ? u.href : null;
  } catch {
    return null;
  }
}

/** Destinazione di un redirect del server di autorizzazione: mai script/dati. */
export function safeRedirectTarget(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 4096) return null;
  const compact = stripControl(raw);
  try {
    const u = new URL(compact);
    // Gli schemi custom (app native via OAuth) sono leciti; questi no.
    const banned = ["javascript:", "data:", "vbscript:", "file:", "blob:", "about:"];
    return banned.includes(u.protocol) ? null : u.href;
  } catch {
    return null;
  }
}

/** `urlTransform` di react-markdown: stessa regola dei link. */
export function markdownUrlTransform(url: string): string {
  return safeLinkHref(url) ?? "";
}
