// Regole condivise per individuare segreti privati nel codice consegnato al browser.
// Usate da src/test/noClientSecrets.test.ts e da scripts/check-bundle-secrets.mjs.
// Le chiavi pubbliche (publishable/anon Supabase, token client Paddle, VAPID pubblica) NON sono segreti.

export const ALLOWED_VITE_VARS = [
  "VITE_SUPABASE_URL",
  "VITE_SUPABASE_PROJECT_ID",
  "VITE_SUPABASE_PUBLISHABLE_KEY",
  "VITE_PAYMENTS_CLIENT_TOKEN",
];

const b64urlJson = (s) => {
  try {
    return JSON.parse(Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
  } catch {
    return null;
  }
};

/** Pattern semplici: nome -> RegExp. */
export const SECRET_PATTERNS = {
  "Supabase secret key": /sb_secret_[A-Za-z0-9_-]{16,}/,
  "Supabase access token": /sbp_[a-f0-9]{30,}/,
  "OpenAI-style key": /\bsk-[A-Za-z0-9_-]{20,}/,
  "Stripe secret key": /\bsk_(live|test)_[A-Za-z0-9]{16,}/,
  "Google API key": /AIza[0-9A-Za-z_-]{30,}/,
  "GitHub token": /\b(ghp|gho|ghs|ghu)_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}/,
  "Resend API key": /\bre_[A-Za-z0-9]{20,}/,
  "Webhook signing secret": /whsec_[A-Za-z0-9+/=]{10,}/,
  "Private key block": /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  "DB URL with password": /postgres(ql)?:\/\/[^\s"'@:/]+:[^\s"'@]+@/,
  "AWS access key id": /\bAKIA[0-9A-Z]{16}\b/,
  "Slack token": /\bxox[abprs]-[A-Za-z0-9-]{10,}/,
};

const JWT = /eyJ[A-Za-z0-9_-]{10,}\.(eyJ[A-Za-z0-9_-]{10,})\.[A-Za-z0-9_-]{10,}/g;

/** Restituisce l'elenco dei problemi trovati in `text` (vuoto = pulito). */
export function findSecrets(text) {
  const hits = [];
  for (const [name, re] of Object.entries(SECRET_PATTERNS)) {
    if (re.test(text)) hits.push(name);
  }
  for (const m of text.matchAll(JWT)) {
    const claims = b64urlJson(m[1]);
    if (claims && typeof claims.role === "string" && claims.role !== "anon" && claims.role !== "authenticated") {
      hits.push(`JWT with role "${claims.role}"`);
    }
  }
  return hits;
}
