import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { jwtVerify, createRemoteJWKSet, decodeProtectedHeader } from "https://esm.sh/jose@5.9.6";

// ============================================================
// CORS con lista dei domini autorizzati (allowlist)
// ------------------------------------------------------------
// Prima: "Access-Control-Allow-Origin: *" => QUALUNQUE sito web poteva
// leggere le risposte delle nostre API dal browser di un visitatore.
// Ora rispondiamo solo a richieste provenienti da:
//   - il dominio ufficiale dell'app (produzione)
//   - gli ambienti di anteprima Lovable (*.lovable.app / *.lovableproject.com)
//   - localhost / 127.0.0.1 (sviluppo in locale)
//   - capacitor://localhost (eventuale futura app nativa)
// Le chiamate server-to-server (webhook Paddle, client MCP, script)
// non inviano l'header Origin e NON sono influenzate dal CORS.
// ============================================================

const PRIMARY_ORIGIN = "https://erga-demo.lovable.app";
// Dominio custom di produzione: è il BASE_URL usato da sitemap/SEO
// (scripts/generate-sitemap.ts, SeoHead). Se un utente arriva da qui e
// l'origine non è in allowlist, TUTTE le Edge Function vengono bloccate
// dal browser (CORS) e l'app interpreta il fallimento come "utente nuovo"
// → onboarding + dati vuoti. Aggiungere qui ogni nuovo dominio custom.
const PRODUCTION_CUSTOM_ORIGIN = "https://erga-learning.app";

const ALLOWED_ORIGINS_EXACT = new Set([
  PRIMARY_ORIGIN,
  PRODUCTION_CUSTOM_ORIGIN,
  "https://www.erga-learning.app", // stesso dominio con www
  "capacitor://localhost", // iOS (Capacitor)
]);

const ALLOWED_HOST_SUFFIXES = [".lovable.app", ".lovableproject.com", ".erga-learning.app"];
const ALLOWED_LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1"]);

/**
 * Restituisce l'origine se e' autorizzata a chiamare le API, altrimenti null.
 */
export function resolveAllowedOrigin(origin: string | null): string | null {
  if (!origin) return null;
  if (ALLOWED_ORIGINS_EXACT.has(origin)) return origin;
  try {
    const url = new URL(origin);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const host = url.hostname;
    if (ALLOWED_LOCAL_HOSTNAMES.has(host)) return origin;
    if (ALLOWED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) return origin;
    return null;
  } catch {
    return null;
  }
}

const ALLOW_HEADERS =
  "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version";

/**
 * Header CORS completi per un'origine: se l'origine non e' autorizzata,
 * l'header Access-Control-Allow-Origin non viene incluso (il browser
 * blocchera' la richiesta).
 */
export function corsHeadersFor(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": ALLOW_HEADERS,
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    Vary: "Origin",
  };
  const allowed = resolveAllowedOrigin(origin);
  if (allowed) headers["Access-Control-Allow-Origin"] = allowed;
  return headers;
}

/**
 * withCors avvolge l'handler di una Edge Function e:
 *  1. risponde automaticamente alle richieste preflight OPTIONS;
 *  2. applica gli header CORS corretti a OGNI risposta (ok o errore),
 *     eliminando un eventuale "*" residuo.
 * Uso:  serve(withCors(async (req) => { ... }))
 */
export function withCors(
  handler: (req: Request) => Promise<Response> | Response,
) {
  return async (req: Request): Promise<Response> => {
    const origin = req.headers.get("origin");
    if (req.method === "OPTIONS") {
      return new Response(null, { headers: { ...corsHeadersFor(origin), "X-Content-Type-Options": "nosniff" } });
    }
    // Anti-CSRF (difesa in profondità). L'autenticazione è un Bearer JWT scelto da
    // codice JavaScript dell'app, non un cookie: un sito terzo non può allegarlo.
    // Restano due regole a costo zero:
    //  1) GET/HEAD non cambiano mai stato: nessuna funzione le usa, quindi 405.
    //  2) Una richiesta che dichiara un'Origin non in allowlist (incluso "null")
    //     non arriva all'handler: il CORS da solo protegge la lettura della
    //     risposta, non l'esecuzione di una "simple request" (es. POST text/plain).
    //     Le chiamate server-to-server non inviano Origin e non sono toccate.
    if (req.method === "GET" || req.method === "HEAD") {
      return new Response(JSON.stringify({ error: "Method not allowed" }), {
        status: 405,
        headers: { ...corsHeadersFor(origin), "Content-Type": "application/json", Allow: "POST, DELETE, OPTIONS", "X-Content-Type-Options": "nosniff" },
      });
    }
    if (origin !== null && !resolveAllowedOrigin(origin)) {
      return new Response(JSON.stringify({ error: "Origin not allowed" }), {
        status: 403,
        headers: { "Content-Type": "application/json", Vary: "Origin", "X-Content-Type-Options": "nosniff" },
      });
    }
    const res = await handler(req);
    res.headers.delete("Access-Control-Allow-Origin");
    const allowed = resolveAllowedOrigin(origin);
    if (allowed) res.headers.set("Access-Control-Allow-Origin", allowed);
    res.headers.append("Vary", "Origin");
    res.headers.set("X-Content-Type-Options", "nosniff");
    return res;
  };
}

/**
 * Normalizza un'email per i confronti (trim + lowercase).
 * Usata per il fallback di lettura dei dati legacy salvati sotto email
 * invece che sotto l'UUID di auth.uid().
 */
export function normalizeEmail(email?: string | null): string | null {
  if (!email) return null;
  const value = email.trim().toLowerCase();
  return value.length > 0 ? value : null;
}

export { emailLikePattern } from "./likePattern.ts";

export { timingSafeEqualStrings } from "./secretCompare.ts";

export interface AuthResult {
  userId: string;
  isAuthenticated: boolean;
  userEmail?: string;
  // deno-lint-ignore no-explicit-any
  supabase: any;
}

// Cache the remote JWKS resolver in module scope (per isolate).
// jose handles HTTP caching + key rotation automatically.
let jwksResolver: ReturnType<typeof createRemoteJWKSet> | null = null;

function getJwks() {
  if (!jwksResolver) {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    jwksResolver = createRemoteJWKSet(
      new URL(`${supabaseUrl}/auth/v1/.well-known/jwks.json`),
    );
  }
  return jwksResolver;
}

interface JwtPayload {
  sub?: string;
  email?: string;
  exp?: number;
  /** Identificatore della sessione GoTrue: cambia a ogni accesso, sparisce al logout. */
  session_id?: string;
}

// ------------------------------------------------------------
// Sessioni revocate
// ------------------------------------------------------------
// La verifica locale della firma (sopra) non sa se la sessione esiste ancora:
// dopo logout, "esci dagli altri dispositivi" o cambio password, un access
// token già emesso resterebbe valido fino alla scadenza (di norma 1 ora).
// Per questo ogni token con claim `session_id` viene confrontato con
// `auth.sessions` tramite la funzione `is_auth_session_active` (solo service
// role, migrazione 20261231090000).
//  - risposta `false`  -> sessione chiusa: la richiesta è NON autenticata;
//  - errore/funzione assente/rete -> si lascia passare (fail-open), come prima
//    di questa modifica: un guasto del controllo non deve buttare fuori tutti;
//  - esito positivo ricordato SESSION_CHECK_TTL_MS in questo isolate, per non
//    aggiungere una query a ogni richiesta (finestra massima di revoca).
export const SESSION_CHECK_TTL_MS = 15_000;
const SESSION_CHECK_MAX_ENTRIES = 500;
const activeSessions = new Map<string, number>();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// deno-lint-ignore no-explicit-any
async function isSessionRevoked(admin: any, sessionId: unknown): Promise<boolean> {
  // I token firmati da Supabase hanno sempre un UUID; altro = niente da controllare.
  if (typeof sessionId !== "string" || !UUID_RE.test(sessionId)) return false;
  const now = Date.now();
  const until = activeSessions.get(sessionId);
  if (until !== undefined && until > now) return false;
  try {
    const { data, error } = await admin.rpc("is_auth_session_active", { p_session_id: sessionId });
    if (error) {
      console.error("session check unavailable:", error.message);
      return false;
    }
    if (data === false) {
      activeSessions.delete(sessionId);
      return true;
    }
    if (data === true) {
      if (activeSessions.size >= SESSION_CHECK_MAX_ENTRIES) {
        for (const [k, v] of activeSessions) if (v <= now) activeSessions.delete(k);
        if (activeSessions.size >= SESSION_CHECK_MAX_ENTRIES) {
          activeSessions.delete(activeSessions.keys().next().value as string);
        }
      }
      activeSessions.set(sessionId, now + SESSION_CHECK_TTL_MS);
    }
    return false;
  } catch (e) {
    console.error("session check threw:", (e as Error).message);
    return false;
  }
}

/**
 * Verify a Supabase JWT locally using the JWKS public keys.
 * This avoids GoTrue server calls (which can fail with session_not_found
 * even when the JWT itself is still valid and unexpired).
 */
async function verifyJwtLocally(token: string): Promise<JwtPayload | null> {
  try {
    const header = decodeProtectedHeader(token);
    // Legacy HS256 tokens cannot be verified with JWKS — fall back to caller
    if (header.alg === "HS256") return null;
    const { payload } = await jwtVerify(token, getJwks());
    return payload as JwtPayload;
  } catch (e) {
    console.error("Local JWT verify failed:", (e as Error).message);
    return null;
  }
}

/**
 * Validates the request and returns authenticated user information.
 * Requires a valid JWT token in the Authorization header.
 */
export async function validateAuth(
  req: Request,
  _requestBody?: { userId?: string }
): Promise<AuthResult> {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

  const authHeader = req.headers.get("Authorization");

  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.replace("Bearer ", "");

    // Skip if it's just the anon key (not a user token)
    if (token !== supabaseAnonKey) {
      const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

      // 1) Try LOCAL JWKS verification first (fast + does not depend on
      //    the GoTrue session existing). This is what fixes the
      //    "session_not_found" 403s we were seeing in auth logs.
      const payload = await verifyJwtLocally(token);
      if (payload?.sub) {
        if (await isSessionRevoked(supabaseAdmin, payload.session_id)) {
          // Stesso esito di "nessun token": niente fallback, niente accesso.
          throw new Error("Missing authentication");
        }
        return {
          userId: payload.sub,
          userEmail: payload.email,
          isAuthenticated: true,
          supabase: supabaseAdmin,
        };
      }

      // 2) Fallback: legacy HS256 tokens or missing JWKS — ask GoTrue.
      try {
        const { data, error } = await supabaseAdmin.auth.getUser(token);
        if (!error && data?.user) {
          return {
            userId: data.user.id,
            userEmail: data.user.email ?? undefined,
            isAuthenticated: true,
            supabase: supabaseAdmin,
          };
        }
        console.error("auth.getUser fallback failed:", error?.message);
      } catch (e) {
        console.error("auth.getUser threw:", (e as Error).message);
      }
    }
  }

  throw new Error("Missing authentication");
}

/**
 * Create unauthorized response.
 * Nota: gli header CORS vengono aggiunti dal wrapper withCors che
 * avvolge ogni handler, quindi qui serve solo il Content-Type.
 */
export function unauthorizedResponse(message = "Unauthorized"): Response {
  return new Response(
    JSON.stringify({ error: message }),
    { status: 401, headers: { "Content-Type": "application/json" } }
  );
}

/**
 * Create error response - always returns generic messages to clients
 */
export function errorResponse(message: string, status = 500): Response {
  return new Response(
    JSON.stringify({ error: message }),
    { status, headers: { "Content-Type": "application/json" } }
  );
}

/**
 * Create success response
 */
export function successResponse(data: unknown): Response {
  return new Response(
    JSON.stringify(data),
    { headers: { "Content-Type": "application/json" } }
  );
}
