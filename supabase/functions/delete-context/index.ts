import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { withCors, validateAuth, errorResponse, successResponse } from "../_shared/auth.ts";
import { checkRateLimit, rateLimitResponse } from "../_shared/rateLimit.ts";
import { logErrorDiag, logRef } from "../_shared/logRef.ts";
import { isOwnStoragePathOrLegacy, isUuid } from "../_shared/ownership.ts";

serve(withCors(async (req) => {
  try {
    const body = await req.json();
    const { contextId, action } = body;

    // Validate authentication and get userId
    let auth;
    try {
      auth = await validateAuth(req, body);
    } catch (authErr) {
      console.error("delete-context auth error:", (authErr as Error).message);
      return errorResponse("Unauthorized", 401);
    }
    const { userId, userEmail, supabase } = auth;

    const legacyUserId = userEmail && userEmail !== userId ? userEmail : null;

    console.log(`Delete context for user ${logRef(userId)} (authenticated: ${auth.isAuthenticated})`);

    const rl = await checkRateLimit({ bucket: "delete-context", identity: userId, windowSeconds: 60, max: 30 });
    if (!rl.allowed) return rateLimitResponse(rl.retryAfterSeconds);

    // List all contexts for user
    if (action === "list") {
      const { data: contexts, error } = await supabase
        .from("study_contexts")
        .select("id, file_name, created_at, file_path, new_material_pending")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      const { data: legacyContexts } = legacyUserId
        ? await supabase
            .from("study_contexts")
            .select("id, file_name, created_at, file_path, new_material_pending")
            .eq("user_id", legacyUserId)
            .order("created_at", { ascending: false })
        : { data: null };

      if (error) {
        console.error("Error fetching contexts:", error);
        return errorResponse("Errore nel recupero dei file");
      }

      // Get lesson counts per context
      const { data: lessons } = await supabase
        .from("mini_lessons")
        .select("context_id")
        .eq("user_id", userId);
      const { data: legacyLessons } = legacyUserId
        ? await supabase
            .from("mini_lessons")
            .select("context_id")
            .eq("user_id", legacyUserId)
        : { data: null };

      const lessonCounts: Record<string, number> = {};
      const allLessons = [...(lessons || []), ...(legacyLessons || [])];
      for (const l of allLessons) {
        if (l.context_id) {
          lessonCounts[l.context_id] = (lessonCounts[l.context_id] || 0) + 1;
        }
      }

      const allContexts = [...(contexts || []), ...(legacyContexts || [])];
      const contextsWithCounts = allContexts.map((c: { id: string; file_name: string; created_at: string }) => ({
        ...c,
        lesson_count: lessonCounts[c.id] || 0,
      }));

      return successResponse({ success: true, contexts: contextsWithCounts });
    }

    // Delete a specific context
    if ((action === "delete" || action === "removeFile") && contextId !== undefined && !isUuid(contextId)) {
      return errorResponse("Identificativo non valido.", 400);
    }

    if (action === "delete" && contextId) {
      console.log(`Deleting context ${logRef(contextId)} for user ${logRef(userId)}`);

      // First delete related lessons
      const { error: lessonsError } = await supabase
        .from("mini_lessons")
        .delete()
        .in("user_id", legacyUserId ? [userId, legacyUserId] : [userId])
        .eq("context_id", contextId);

      if (lessonsError) {
        console.error("Error deleting lessons:", lessonsError);
      }

      // Delete the context - ensure user owns it
      const { error } = await supabase
        .from("study_contexts")
        .delete()
        .eq("id", contextId)
        .in("user_id", legacyUserId ? [userId, legacyUserId] : [userId]);

      if (error) {
        console.error("Error deleting context:", error);
        return errorResponse("Errore nell'eliminazione del file");
      }

      console.log(`Successfully deleted context ${logRef(contextId)}`);

      return successResponse({ success: true });
    }

    // 🗑️ P17 — Togli UN file dal ripostiglio di un percorso.
    // Se era l'ultimo file, il percorso sparisce con le sue lezioni.
    if (action === "removeFile" && contextId) {
      const filePath = body.filePath;
      if (typeof filePath !== "string" || !filePath) return errorResponse("filePath mancante", 400);

      const owners = legacyUserId ? [userId, legacyUserId] : [userId];
      const { data: ctxRows } = await supabase
        .from("study_contexts")
        .select("id, user_id, file_path")
        .eq("id", contextId);
      const ctx = (ctxRows || []).find((c: { user_id: string }) => owners.includes(c.user_id));
      if (!ctx) return errorResponse("Percorso non trovato", 404);

      const paths = ((ctx.file_path as string | null) ?? "").split(",").filter(Boolean);
      if (!paths.includes(filePath)) return errorResponse("File non trovato nel percorso", 404);

      // Il record è tuo, ma il percorso che contiene potrebbe puntare altrove (riga alterata):
      // la chiave di servizio cancellerebbe qualunque oggetto. Si tocca lo storage solo se
      // il file sta nella cartella dell'utente (uuid, o email per i dati storici).
      if (!isOwnStoragePathOrLegacy(filePath, userId, userEmail)) {
        console.warn(`removeFile: percorso fuori dalla cartella dell'utente, rifiutato (context ${logRef(contextId)})`);
        return errorResponse("Percorso del file non valido", 403);
      }

      // Se lo storage fallisce NON si tocca il database: il record continuerebbe a dire
      // "file tolto" mentre l'oggetto esiste ancora. Un oggetto già assente non è un errore
      // (remove risponde senza errore e senza elementi): il riferimento può essere ripulito.
      const { data: removedObjects, error: storageError } = await supabase.storage.from("study-pdfs").remove([filePath]);
      if (storageError) {
        console.error("removeFile: errore dello storage", logErrorDiag(storageError));
        return errorResponse("Non sono riuscito a eliminare il file. Riprova.", 502);
      }
      if (Array.isArray(removedObjects) && removedObjects.length === 0) {
        console.log(`removeFile: oggetto già assente nello storage (context ${logRef(contextId)})`);
      }
      const remaining = paths.filter((p: string) => p !== filePath);

      if (remaining.length === 0) {
        const { error: lessonsErr } = await supabase.from("mini_lessons").delete()
          .in("user_id", owners)
          .eq("context_id", contextId);
        const { error: ctxErr } = await supabase.from("study_contexts").delete()
          .eq("id", contextId)
          .in("user_id", owners);
        if (lessonsErr || ctxErr) {
          console.error("removeFile: errore nell'eliminare il percorso", logErrorDiag(lessonsErr ?? ctxErr));
          return errorResponse("File eliminato, ma non sono riuscito a chiudere il percorso. Riprova.", 500);
        }
        console.log(`Ultimo file tolto: percorso ${logRef(contextId)} eliminato con le sue lezioni`);
        return successResponse({ success: true, removed: true, contextDeleted: true });
      }

      const { error: updErr } = await supabase.from("study_contexts").update({
        file_path: remaining.join(","),
        new_material_pending: true, // il testo estratto e' rimasto vecchio: avvisa di rigenerare
      }).eq("id", contextId).in("user_id", owners);
      if (updErr) {
        console.error("removeFile: errore nell'aggiornare il percorso", logErrorDiag(updErr));
        return errorResponse("File eliminato, ma non sono riuscito ad aggiornare il percorso. Riprova.", 500);
      }
      console.log(`File tolto dal percorso ${logRef(contextId)}: restano ${remaining.length} file`);
      return successResponse({ success: true, removed: true, contextDeleted: false });
    }

    return errorResponse("Invalid action", 400);

  } catch (error) {
    console.error("Error", logErrorDiag(error));
    return errorResponse("Errore nell'operazione. Riprova.");
  }
}));
