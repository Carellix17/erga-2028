// Controlla una password candidata contro le violazioni di dati note,
// usando l'API k-anonymity di HaveIBeenPwned (nessuna password intera
// lascia mai il server: inviamo solo i primi 5 caratteri dell'hash SHA-1).
// Chiamata prima della registrazione (utente non ancora autenticato),
// sostituisce il "Leaked password protection" di Supabase (riservato al
// piano Pro). In caso di errore/timeout del servizio esterno non blocca
// mai la registrazione (fail-open).
import { withCors } from "../_shared/auth.ts";
import { checkRateLimit, rateLimitResponse, hashIp } from "../_shared/rateLimit.ts";

const MAX_PASSWORD_LENGTH = 128;

async function sha1Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-1", data);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

Deno.serve(withCors(async (req) => {
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json" },
    });
  }

  let body: { password?: unknown };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid request" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const rl = await checkRateLimit({ bucket: "check-password-breach", identity: await hashIp(req), windowSeconds: 60, max: 10 });
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

  const password = body?.password;
  if (typeof password !== "string" || password.length === 0 || password.length > MAX_PASSWORD_LENGTH) {
    return new Response(JSON.stringify({ error: "Invalid password" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  try {
    const hash = await sha1Hex(password);
    const prefix = hash.slice(0, 5);
    const suffix = hash.slice(5);

    const response = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { "Add-Padding": "true" },
    });

    if (!response.ok) {
      return new Response(JSON.stringify({ breached: false, checked: false }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    const text = await response.text();
    const breached = text
      .split("\n")
      .some((line) => line.split(":")[0]?.trim() === suffix);

    return new Response(JSON.stringify({ breached, checked: true }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch {
    console.error("check-password-breach: lookup failed");
    return new Response(JSON.stringify({ breached: false, checked: false }), {
      headers: { "Content-Type": "application/json" },
    });
  }
}));
