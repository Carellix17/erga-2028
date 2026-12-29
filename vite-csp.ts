import type { Plugin } from "vite";

/**
 * Content Security Policy di Erga (difesa in profondità: l'escape di React e
 * `SafeMarkdown` restano la protezione principale contro lo stored XSS).
 *
 * - script-src 'self': nessuno script inline, nessun eval. Anche se un
 *   payload salvato arrivasse nel DOM, non potrebbe eseguire codice.
 *   (Conseguenza nota: il widget "codice" valuta con `new Function` in un
 *   Worker blob, che eredita la policy: l'esecuzione viene rifiutata.)
 * - style-src 'unsafe-inline': React/KaTeX/Radix scrivono attributi `style`.
 * - img-src: app, data:/blob: (anteprime), Wikimedia (immagini dei corsi),
 *   storage Supabase (avatar, tavole).
 * - connect-src: solo il backend Supabase (REST, Edge Functions, realtime).
 * - object-src/base-uri/form-action chiusi; frame-ancestors via header.
 */
export const CSP_DIRECTIVES: Record<string, string[]> = {
  "default-src": ["'self'"],
  "script-src": ["'self'"],
  "style-src": ["'self'", "'unsafe-inline'"],
  "img-src": ["'self'", "data:", "blob:", "https://upload.wikimedia.org", "https://*.supabase.co"],
  "font-src": ["'self'", "data:"],
  "connect-src": ["'self'", "https://*.supabase.co", "wss://*.supabase.co"],
  "worker-src": ["'self'", "blob:"],
  "manifest-src": ["'self'"],
  "media-src": ["'self'", "blob:", "data:"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'self'"],
};

/** Direttive che il tag <meta> non supporta: vanno solo nell'header HTTP. */
export const HEADER_ONLY_DIRECTIVES: Record<string, string[]> = {
  "frame-ancestors": ["'none'"],
};

const serialize = (d: Record<string, string[]>) =>
  Object.entries(d).map(([k, v]) => `${k} ${v.join(" ")}`).join("; ");

export const CSP_META = serialize(CSP_DIRECTIVES);
export const CSP_HEADER = `${CSP_META}; ${serialize(HEADER_ONLY_DIRECTIVES)}; upgrade-insecure-requests`;

/** Inserisce la CSP come <meta> nel build di produzione (in dev romperebbe HMR). */
export function cspPlugin(): Plugin {
  return {
    name: "erga-csp",
    apply: "build",
    transformIndexHtml(html) {
      return html.replace(
        "<head>",
        `<head>\n    <meta http-equiv="Content-Security-Policy" content="${CSP_META}" />\n    <meta name="referrer" content="strict-origin-when-cross-origin" />`,
      );
    },
  };
}
