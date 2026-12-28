import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { withCors, validateAuth, errorResponse, successResponse, normalizeEmail, emailLikePattern } from "../_shared/auth.ts";
import { checkRateLimit, rateLimitResponse } from "../_shared/rateLimit.ts";
import { logErrorDiag, logRef } from "../_shared/logRef.ts";
import { jsonWithinSize, userDataKey } from "../_shared/inputGuards.ts";

const MAX_VALUE_BYTES = 64 * 1024;

serve(withCors(async (req) => {
  try {
    const body = await req.json();
    const { action, key, value } = body;

    const auth = await validateAuth(req, body);
    const { userId, supabase } = auth;
    const email = normalizeEmail(auth.userEmail);

    const rl = await checkRateLimit({ bucket: "user-data", identity: userId, windowSeconds: 60, max: 90 });
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

    // La chiave finisce in .eq("key", …): deve essere una stringa breve e sicura,
    // mai un oggetto/array/stringa-operatore. Il valore (jsonb) ha un tetto di peso.
    const safeKey = userDataKey(key);
    if ((action === "get" || action === "save") && !safeKey) return errorResponse("Chiave non valida", 400);
    if (action === "save" && !jsonWithinSize(value, MAX_VALUE_BYTES)) {
      return errorResponse("Valore troppo grande", 413);
    }

    if (action === "get") {
      // 1) Lettura primaria per UUID (auth.uid()).
      const { data, error } = await supabase
        .from("user_data")
        .select("value")
        .eq("user_id", userId)
        .eq("key", safeKey)
        .maybeSingle();

      if (error) {
        console.error("user-data get error", logErrorDiag(error));
        return errorResponse("Errore nel servizio dati. Riprova.");
      }

      // 2) Fallback in sola lettura per dati legacy salvati sotto email.
      if (!data && email) {
        const { data: legacy, error: legacyError } = await supabase
          .from("user_data")
          .select("value")
          .ilike("user_id", emailLikePattern(email))
          .eq("key", safeKey)
          .maybeSingle();
        if (legacyError) {
          console.error("user-data legacy lookup error", logErrorDiag(legacyError));
        } else if (legacy) {
          console.warn("user-data: legacy row found by email for", logRef(userId));
          return successResponse({ value: legacy.value ?? null });
        }
      }

      return successResponse({ value: data?.value ?? null });
    }

    if (action === "save") {
      const { data: existing } = await supabase
        .from("user_data")
        .select("id")
        .eq("user_id", userId)
        .eq("key", safeKey)
        .maybeSingle();

      if (existing) {
        await supabase
          .from("user_data")
          .update({ value, updated_at: new Date().toISOString() })
          .eq("user_id", userId)
          .eq("key", safeKey);
      } else {
        await supabase
          .from("user_data")
          .insert({ user_id: userId, key: safeKey, value });
      }

      return successResponse({ success: true });
    }

    return errorResponse("Invalid action", 400);
  } catch (error) {
    console.error("Error", logErrorDiag(error));
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.includes("Missing authentication")) {
      return errorResponse("Sessione scaduta. Effettua di nuovo l'accesso.", 401);
    }
    return errorResponse("Errore nel servizio dati. Riprova.");
  }
}));
