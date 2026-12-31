import { jwtVerify, decodeProtectedHeader } from "https://esm.sh/jose@5.9.6";

// ============================================================
// Verifica degli access token Supabase (JWT) — politica esplicita
// ------------------------------------------------------------
// Libreria: jose (mantenuta, usata anche da @lovable.dev/mcp-js).
// Si accetta SOLO un token che:
//  - è firmato in modo asimmetrico con ES256 (l'unico algoritmo della chiave
//    attuale del progetto, vedi /auth/v1/.well-known/jwks.json); `none`,
//    HS*, RS*, ES384... sono rifiutati;
//  - è verificato con le chiavi pubbliche del NOSTRO progetto (JWKS), mai con
//    chiavi, `jwk`, `jku`, `x5u` o `x5c` portati dal token stesso;
//  - ha `iss` = `${SUPABASE_URL}/auth/v1` e `aud` = "authenticated";
//  - non è scaduto (`exp` obbligatorio) e non è "non ancora valido" (`nbf`);
//  - porta `sub` (UUID), `session_id` (UUID) e `role` = "authenticated"
//    (restano fuori i token anon e service_role).
// Tre esiti:
//  - "valid":        token verificato, claims in `payload`;
//  - "invalid":      rifiuto definitivo (firma, algoritmo, scadenza, claims):
//                    niente fallback, niente chiamate di rete;
//  - "unverifiable": non si può decidere in locale (token legacy HS256, JWKS
//                    irraggiungibile, `kid` sconosciuto per rotazione): decide
//                    GoTrue con `auth.getUser(token)`, che verifica da sé.
// ============================================================

export const ALLOWED_JWT_ALGORITHMS = ["ES256"] as const;
export const EXPECTED_AUDIENCE = "authenticated";
export const EXPECTED_ROLE = "authenticated";
export const CLOCK_TOLERANCE_SECONDS = 5;
export const MAX_TOKEN_LENGTH = 8192;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const B64URL_SEGMENT = /^[A-Za-z0-9_-]+$/;
// Intestazioni con cui un attaccante prova a portare la PROPRIA chiave.
const KEY_INJECTION_HEADERS = ["jwk", "jku", "x5u", "x5c", "x5t", "x5t#S256"];

export interface VerifiedClaims {
  sub: string;
  session_id: string;
  role: string;
  email?: string;
  exp: number;
  [claim: string]: unknown;
}

export type VerifyOutcome =
  | { status: "valid"; payload: VerifiedClaims }
  | { status: "invalid"; reason: string }
  | { status: "unverifiable"; reason: string };

const invalid = (reason: string): VerifyOutcome => ({ status: "invalid", reason });
const unverifiable = (reason: string): VerifyOutcome => ({ status: "unverifiable", reason });

/** Errori di jose che dipendono dall'infrastruttura (JWKS) e non dal token. */
function isKeySetAvailabilityError(e: unknown): boolean {
  const code = (e as { code?: unknown })?.code;
  if (code === "ERR_JWKS_TIMEOUT" || code === "ERR_JWKS_NO_MATCHING_KEY" || code === "ERR_JOSE_GENERIC") return true;
  // Errore di rete (fetch fallita): non è una proprietà del token.
  return !(typeof code === "string" && code.startsWith("ERR_"));
}

export function expectedIssuer(supabaseUrl: string): string {
  return `${supabaseUrl.replace(/\/+$/, "")}/auth/v1`;
}

export async function verifyAccessToken(
  token: unknown,
  keys: Parameters<typeof jwtVerify>[1],
  supabaseUrl: string,
  nowMs: number = Date.now(),
): Promise<VerifyOutcome> {
  // 1) forma: tre segmenti base64url, lunghezza limitata
  if (typeof token !== "string" || token.length === 0 || token.length > MAX_TOKEN_LENGTH) return invalid("malformed");
  const parts = token.split(".");
  if (parts.length !== 3 || !parts.every((p) => B64URL_SEGMENT.test(p))) return invalid("malformed");

  // 2) intestazione: algoritmo, chiave, niente chiavi portate dal token
  let header: Record<string, unknown>;
  try {
    header = decodeProtectedHeader(token) as Record<string, unknown>;
  } catch {
    return invalid("malformed_header");
  }
  const alg = header.alg;
  if (alg === "HS256") return unverifiable("legacy_hs256"); // firmato col segreto condiviso: lo verifica solo GoTrue
  if (typeof alg !== "string" || !(ALLOWED_JWT_ALGORITHMS as readonly string[]).includes(alg)) return invalid("alg_not_allowed");
  for (const h of KEY_INJECTION_HEADERS) if (h in header) return invalid("key_injection_header");
  if (typeof header.kid !== "string" || header.kid.length === 0 || header.kid.length > 128) return invalid("missing_kid");
  if (header.typ !== undefined && (typeof header.typ !== "string" || header.typ.toUpperCase() !== "JWT")) return invalid("bad_typ");
  if ("crit" in header) return invalid("crit_not_supported");

  // 3) firma e claims standard, con la libreria
  const issuer = expectedIssuer(supabaseUrl);
  let payload: Record<string, unknown>;
  try {
    const res = await jwtVerify(token, keys, {
      algorithms: [...ALLOWED_JWT_ALGORITHMS],
      issuer,
      audience: EXPECTED_AUDIENCE,
      requiredClaims: ["sub", "exp", "iss", "aud"],
      clockTolerance: CLOCK_TOLERANCE_SECONDS,
      currentDate: new Date(nowMs),
    });
    payload = res.payload as Record<string, unknown>;
  } catch (e) {
    if (isKeySetAvailabilityError(e)) return unverifiable("keyset_unavailable");
    return invalid(String((e as { code?: unknown })?.code ?? "verify_failed"));
  }

  // 4) claims dell'app, riverificati in modo esplicito (difesa in profondità)
  if (typeof payload.exp !== "number" || !Number.isFinite(payload.exp) || payload.exp * 1000 + CLOCK_TOLERANCE_SECONDS * 1000 <= nowMs) return invalid("expired");
  if (payload.nbf !== undefined && (typeof payload.nbf !== "number" || payload.nbf * 1000 - CLOCK_TOLERANCE_SECONDS * 1000 > nowMs)) return invalid("not_yet_valid");
  if (payload.iss !== issuer) return invalid("bad_issuer");
  const aud = payload.aud;
  if (!(aud === EXPECTED_AUDIENCE || (Array.isArray(aud) && aud.includes(EXPECTED_AUDIENCE)))) return invalid("bad_audience");
  if (payload.role !== EXPECTED_ROLE) return invalid("bad_role");
  if (typeof payload.sub !== "string" || !UUID_RE.test(payload.sub)) return invalid("bad_sub");
  if (typeof payload.session_id !== "string" || !UUID_RE.test(payload.session_id)) return invalid("bad_session_id");
  if (payload.email !== undefined && typeof payload.email !== "string") return invalid("bad_email");

  return { status: "valid", payload: payload as VerifiedClaims };
}
