import { readFileSync } from "node:fs";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";
import * as material from "../../supabase/functions/_shared/studyMaterial";
import { extractJsonRobust } from "../../supabase/functions/_shared/lessonPayload";
import { logRef, logErrorDiag } from "../../supabase/functions/_shared/logRef";
import * as ownership from "../../supabase/functions/_shared/ownership";
import * as inputGuards from "../../supabase/functions/_shared/inputGuards";

// Gli id reali sono UUID: l'handler rifiuta qualsiasi altra forma (inputGuards).
const CONTEXT_ID = "3f2b8c1e-5a4d-4e6f-9a0b-1c2d3e4f5a6b";

function generationHandler(aiResponse: string | Error, overrides: Record<string, unknown> = {}) {
  const updates: Record<string, unknown>[] = [];
  const deleteLessons = vi.fn();
  const context = { id: CONTEXT_ID, user_id: "user", processing_status: "completed", generation_status: "idle", content: "Foto personale senza argomenti di studio.", file_name: "Foto", ...overrides };
  const supabase = { from: (table: string) => {
    const query = {
      select: () => query, eq: () => query, in: () => query,
      single: async () => ({ data: table === "study_contexts" ? context : null }),
      maybeSingle: async () => ({ data: table === "study_contexts" ? context : null }),
      update: (value: Record<string, unknown>) => { if (table === "study_contexts") updates.push(value); return query; },
      delete: () => { deleteLessons(); return query; },
      then: (resolve: (value: unknown) => unknown) => Promise.resolve({ error: null }).then(resolve),
    };
    return query;
  } };
  const jobs: Promise<unknown>[] = [];
  const callAIText = vi.fn(async () => { if (aiResponse instanceof Error) throw aiResponse; return aiResponse; });
  let handler: (req: Request) => Promise<Response>;
  const source = readFileSync("supabase/functions/generate-lessons/index.ts", "utf8").replace(/^import[\s\S]*?from ["'][^"']+["'];\r?\n/gm, "");
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;
  const deps = {
    serve: (fn: typeof handler) => { handler = fn; }, withCors: (fn: typeof handler) => fn,
    validateAuth: async () => ({ userId: "user", supabase }),
    errorResponse: (error: string, status = 500) => Response.json({ error }, { status }),
    fetchCognitiveProfile: async () => null, buildCognitivePromptAddon: () => "",
    normalizeLanguage: () => "it", languageDirective: () => "Italiano",
    detectSubject: async () => ({ family: "umanistiche", subject: "altro", confidence: 50, source: "test" }),
    maxPageNumber: () => 0, isLongDocument: () => false, buildPlanFamilyGuidance: () => "",
    // Rate limiting: sempre consentito, qui si prova la logica di generazione.
    checkRateLimit: async () => ({ allowed: true, retryAfterSeconds: 0 }),
    rateLimitResponse: () => Response.json({ error: "rate limited" }, { status: 429 }),
    callAIText, extractJsonRobust, logRef, logErrorDiag, ...material, ...ownership, ...inputGuards,
    EdgeRuntime: { waitUntil: (job: Promise<unknown>) => jobs.push(job) },
  };
  new Function(...Object.keys(deps), js)(...Object.values(deps));
  return {
    updates, deleteLessons, callAIText,
    run: async () => {
      const response = await handler(new Request("https://test.local", { method: "POST", body: JSON.stringify({ contextId: CONTEXT_ID }) }));
      await Promise.all(jobs);
      return response;
    },
  };
}

describe("generazione del percorso con materiale rifiutato", () => {
  it("un indice [] annulla il job prima di cancellare o sovrascrivere lezioni precedenti", async () => {
    const test = generationHandler("[]");
    expect((await test.run()).status).toBe(202);
    expect(test.updates[test.updates.length - 1]).toEqual(material.rejectedGenerationState());
    expect(test.deleteLessons).not.toHaveBeenCalled();
    expect(test.callAIText).toHaveBeenCalledTimes(1);
  });

  it("un rifiuto già salvato restituisce 422 senza riavviare l'AI", async () => {
    const test = generationHandler("[]", material.rejectedGenerationState());
    expect((await test.run()).status).toBe(422);
    expect(test.callAIText).not.toHaveBeenCalled();
  });

  it("l'aggiunta di materiale nuovo permette una nuova valutazione", async () => {
    const test = generationHandler("[]", {
      ...material.rejectedGenerationState(),
      new_material_pending: true,
      content: "Tavola periodica degli elementi, atomi, molecole e legami covalenti.",
    });
    expect((await test.run()).status).toBe(202);
    expect(test.updates).toContainEqual({
      subject_family: "umanistiche",
      subject: "altro",
    });
    expect(test.callAIText).toHaveBeenCalledTimes(1);
  });

  it("un errore temporaneo chiude il job ma conserva la possibilità di riprovare", async () => {
    const test = generationHandler(new Error("Provider temporaneamente indisponibile"));
    await test.run();
    const last = test.updates[test.updates.length - 1];
    expect(last).toMatchObject({ generation_status: "failed", generation_progress: {}, generation_started_at: null });
    expect(material.isStudyMaterialRejected(last)).toBe(false);
    expect(test.deleteLessons).not.toHaveBeenCalled();
  });
});
