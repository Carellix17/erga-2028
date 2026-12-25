// Salva (upsert) o cancella una subscription Web Push dell'utente loggato.
// POST { subscription: PushSubscriptionJSON } -> upsert
// DELETE { endpoint } -> cancella
import { withCors, validateAuth, unauthorizedResponse } from "../_shared/auth.ts";
import { checkRateLimit, rateLimitResponse } from "../_shared/rateLimit.ts";

Deno.serve(withCors(async (req) => {
  try {
    let auth;
    try { auth = await validateAuth(req); }
    catch { return unauthorizedResponse("Non autorizzato"); }
    const { userId, supabase } = auth;

    const rl = await checkRateLimit({ bucket: "push-subscribe", identity: userId, windowSeconds: 60, max: 10 });
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

    const body = await req.json().catch(() => ({}));

    if (req.method === "DELETE") {
      const endpoint = body?.endpoint;
      if (!endpoint) {
        return new Response(JSON.stringify({ error: "endpoint mancante" }), {
          status: 400, headers: { "Content-Type": "application/json" },
        });
      }
      await supabase
        .from("push_subscriptions")
        .delete()
        .eq("user_id", userId)
        .eq("endpoint", endpoint);
      return new Response(JSON.stringify({ success: true }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    const sub = body?.subscription;
    const endpoint = sub?.endpoint;
    const p256dh = sub?.keys?.p256dh;
    const authKey = sub?.keys?.auth;
    if (!endpoint || !p256dh || !authKey) {
      return new Response(JSON.stringify({ error: "Subscription invalida" }), {
        status: 400, headers: { "Content-Type": "application/json" },
      });
    }

    const userAgent = req.headers.get("user-agent") || null;
    const { error } = await supabase
      .from("push_subscriptions")
      .upsert(
        {
          user_id: userId,
          endpoint,
          p256dh,
          auth: authKey,
          user_agent: userAgent,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "endpoint" }
      );
    if (error) throw error;

    return new Response(JSON.stringify({ success: true }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("push-subscribe error:", err);
    return new Response(
      JSON.stringify({ error: "Si è verificato un errore. Riprova." }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}));