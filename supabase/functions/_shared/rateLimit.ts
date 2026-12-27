import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * Rate limiting generico per le Edge Function, basato sulla tabella +
 * funzione Postgres `public.rate_limits` / `public.check_rate_limit`
 * (vedi migrazione 20261225120000_generic_rate_limiting.sql).
 *
 * Ogni endpoint sceglie la propria "identità" (userId se autenticato,
 * altrimenti hashIp(req) per gli endpoint pubblici o protetti solo da
 * firma webhook) e una soglia per minuto adatta al proprio costo reale
 * (AI/esterne = soglia bassa, letture/scritture semplici = soglia alta).
 *
 * Fail-open: se il controllo stesso fallisce (rete, RPC assente, ecc.)
 * la richiesta passa comunque — un bug nel contatore non deve bloccare
 * l'app per utenti reali.
 */

export interface RateLimitParams {
  /** Nome della Edge Function (o sotto-azione), per separare i contatori. */
  bucket: string;
  /** userId autenticato, oppure hash IP per chiamate anonime/webhook. */
  identity: string;
  /** Ampiezza della finestra mobile, in secondi (tipicamente 60). */
  windowSeconds: number;
  /** Richieste massime consentite nella finestra. */
  max: number;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

let serviceClient: ReturnType<typeof createClient> | null = null;

function getServiceClient() {
  if (!serviceClient) {
    serviceClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
  }
  return serviceClient;
}

/**
 * Controlla (e consuma) una richiesta per questa identità su questo
 * bucket. Fail-open su qualunque errore infrastrutturale: in quel caso
 * `allowed` è sempre `true` e l'errore finisce solo nei log.
 */
export async function checkRateLimit(params: RateLimitParams): Promise<RateLimitResult> {
  try {
    const key = `${params.bucket}:${params.identity}`;
    const { data, error } = await getServiceClient().rpc("check_rate_limit", {
      p_key: key,
      p_window_seconds: params.windowSeconds,
      p_max: params.max,
    });
    if (error) {
      console.error(`rate-limit ${params.bucket}: controllo fallito:`, error.message);
      return { allowed: true, retryAfterSeconds: 0 };
    }
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return { allowed: true, retryAfterSeconds: 0 };
    return {
      allowed: row.allowed !== false,
      retryAfterSeconds:
        typeof row.retry_after_seconds === "number" ? row.retry_after_seconds : 0,
    };
  } catch (e) {
    console.error(`rate-limit ${params.bucket}: errore inatteso:`, (e as Error).message);
    return { allowed: true, retryAfterSeconds: 0 };
  }
}

/**
 * Risposta 429 standard, con Retry-After in secondi. Gli header CORS
 * vengono aggiunti dopo dal wrapper `withCors`, come per le altre
 * risposte di errore in `_shared/auth.ts`.
 */
export function rateLimitResponse(retryAfterSeconds: number): Response {
  return new Response(
    JSON.stringify({ error: "Troppe richieste, riprova tra poco." }),
    {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "Retry-After": String(Math.max(1, Math.ceil(retryAfterSeconds))),
      },
    },
  );
}

// Sale delle impronte IP: segreto lato server (Edge Function secret `IP_HASH_SALT`).
// Il valore di ripiego è pubblico nel repo e protegge poco: imposta il segreto.
const LEGACY_IP_HASH_SALT = "erga-ratelimit-v1";
function ipHashSalt(): string {
  return Deno.env.get("IP_HASH_SALT") || LEGACY_IP_HASH_SALT;
}

/**
 * Estrae l'IP del chiamante dagli header standard dei proxy (Supabase
 * sta dietro un edge proxy che valorizza x-forwarded-for).
 */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for") || "";
  const first = forwarded.split(",")[0]?.trim();
  return first || req.headers.get("x-real-ip") || "unknown";
}

/**
 * Impronta SHA-256 dell'IP (irreversibile): usata come identità per gli
 * endpoint senza utente autenticato, senza salvare mai l'IP in chiaro.
 * Stesso schema di hashing già usato in generate-lessons-demo.
 */
export async function hashIp(req: Request): Promise<string> {
  const ip = getClientIp(req);
  const data = new TextEncoder().encode(`${ipHashSalt()}:${ip}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
