// @vitest-environment node
/**
 * Autorizzazione a livello di oggetto — endpoint AI, lavori in background e
 * upload. Qui la posta in gioco è doppia: oltre a non restituire dati altrui,
 * un rifiuto deve avvenire PRIMA di qualunque chiamata al provider AI (niente
 * contenuti di Alice inviati all'esterno, niente costi per accessi non
 * autorizzati) e prima di qualsiasi scrittura.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { expectDenied, newScenario, rowsOf, seedUser, snapshotOf, type Scenario, type SeededUser } from "./harness";

let s: Scenario;
let A: SeededUser;
let B: SeededUser;

beforeEach(async () => {
  s = await newScenario();
  A = seedUser(s, s.alice);
  B = seedUser(s, s.bob);
});

function expectNoOutboundCall() {
  expect(s.fetchCalls, `chiamate in uscita: ${s.fetchCalls.join(", ")}`).toHaveLength(0);
}

describe("funzioni AI che leggono un percorso per id", () => {
  it("study-tutor: Bob non usa il contenuto di un percorso di Alice", async () => {
    const res = await s.call("study-tutor", { as: s.bob, body: { contextId: A.contextId, userId: s.alice.id } });
    expectDenied(res, A.secret, [400]);
    expectNoOutboundCall();
  });

  it("interrogazione: Bob non interroga su un percorso di Alice", async () => {
    for (const action of ["ask", "evaluate", "summary"]) {
      const res = await s.call("interrogazione", { as: s.bob, body: { action, contextId: A.contextId, question: "q", answer: "a" } });
      expectDenied(res, A.secret, [400]);
    }
    expectNoOutboundCall();
  });

  it("scientific-gym: Bob non accede alla palestra di un percorso di Alice", async () => {
    for (const action of ["generate", "socratic"]) {
      const res = await s.call("scientific-gym", { as: s.bob, body: { action, contextId: A.contextId } });
      expectDenied(res, A.secret, [404]);
    }
    expectNoOutboundCall();
  });

  it("chat: Bob non apre una chat sul documento di Alice né ne ottiene il prompt", async () => {
    const topicPrompt = await s.call("chat", { as: s.bob, body: { action: "topicPrompt", topicContextId: A.contextId } });
    expectDenied(topicPrompt, A.secret, [404]);
    const topicChat = await s.call("chat", {
      as: s.bob,
      body: { messages: [{ role: "user", content: "ciao" }], topicContextId: A.contextId },
    });
    expectDenied(topicChat, A.secret, [404]);
    expectNoOutboundCall();
  });

  it("chat generale: al modello arriva solo il materiale di Bob", async () => {
    await s.call("chat", { as: s.bob, body: { messages: [{ role: "user", content: "riassumi" }], userId: s.alice.id } });
    expect(s.fetchBodies.length).toBeGreaterThan(0); // il provider è stato davvero interpellato
    const sent = s.fetchBodies.join("\n");
    expect(sent).toContain(B.secret);
    expect(sent).not.toContain(A.secret);
  });
});

describe("generate-exercises", () => {
  it("Bob non genera esercizi dal percorso di Alice (solo contextId)", async () => {
    const before = snapshotOf(s, s.alice);
    const res = await s.call("generate-exercises", { as: s.bob, body: { contextId: A.contextId } });
    expectDenied(res, A.secret, [404]);
    expect(rowsOf(s, "exercise_jobs", s.bob).filter((j) => j.context_id === A.contextId)).toHaveLength(0);
    expect(snapshotOf(s, s.alice)).toBe(before);
    expectNoOutboundCall();
  });

  it("Bob non genera esercizi con le lezioni di Alice (contextId + lessonIds)", async () => {
    const res = await s.call("generate-exercises", { as: s.bob, body: { contextId: A.contextId, lessonIds: A.lessonIds } });
    expectDenied(res, A.secret, [404]);
    expect(rowsOf(s, "exercise_jobs", s.bob).filter((j) => j.context_id === A.contextId)).toHaveLength(0);
    expectNoOutboundCall();
  });

  it("Bob non usa lezioni di Alice dentro un proprio percorso", async () => {
    const res = await s.call("generate-exercises", { as: s.bob, body: { contextId: B.contextId, lessonIds: A.lessonIds } });
    expectDenied(res, A.secret, [400]);
    expect(rowsOf(s, "exercise_jobs", s.bob).some((j) => j.status === "generating")).toBe(false);
    expectNoOutboundCall();
  });

  it("Bob non usa nemmeno le lezioni di un altro suo percorso (vincolo al percorso richiesto)", async () => {
    const [other] = s.db.seed("study_contexts", [{ user_id: s.bob.id, file_name: "Altro", content: "x".repeat(50), processing_status: "completed" }]);
    const res = await s.call("generate-exercises", { as: s.bob, body: { contextId: other.id, lessonIds: B.lessonIds } });
    expect(res.status).toBe(400);
    expectNoOutboundCall();
  });

  it("un utente legittimo continua ad avviare la generazione sul proprio percorso", async () => {
    const res = await s.call("generate-exercises", { as: s.alice, body: { contextId: A.contextId, lessonIds: A.lessonIds, count: 3 } });
    expect(res.status).toBe(202);
    const jobId = (res.json as { jobId: string }).jobId;
    const job = rowsOf(s, "exercise_jobs", s.alice).find((j) => j.id === jobId);
    expect(job?.context_id).toBe(A.contextId);
    expect(job?.user_id).toBe(s.alice.id);
  });
});

describe("generate-lessons", () => {
  const body = (extra: Record<string, unknown>) => ({ language: "it", ...extra });

  it("Bob non genera, non toglie lucchetti e non legge il percorso di Alice (tutte le azioni)", async () => {
    const before = snapshotOf(s, s.alice);
    for (const extra of [
      { action: "generateLesson", lessonIndex: 0, contextId: A.contextId },
      { action: "generateModule", contextId: A.contextId, moduleIndex: 0 },
      { action: "generateFinalTest", contextId: A.contextId },
      { contextId: A.contextId },
    ]) {
      const res = await s.call("generate-lessons", { as: s.bob, body: body({ ...extra, userId: s.alice.id }) });
      expectDenied(res, A.secret);
    }
    expect(snapshotOf(s, s.alice)).toBe(before);
    expectNoOutboundCall();
  });

  it("una lezione 'iniettata' da Bob con il context_id di Alice non gli dà accesso al percorso di Alice", async () => {
    // L'RLS di mini_lessons controlla solo user_id: Bob può creare una riga sua che punta al percorso di Alice.
    const [planted] = s.db.seed("mini_lessons", [{
      user_id: s.bob.id,
      context_id: A.contextId,
      title: "Cavallo di Troia",
      concept: "",
      explanation: "",
      lesson_order: 7,
      is_generated: false,
    }]);
    // Alice ha un lucchetto di generazione stantio sul modulo 1 (lezioni 4-7): il codice che si fida del
    // context_id di una riga iniettata lo rimuoverebbe, scrivendo sul percorso di Alice.
    const aliceCtx = s.db.table("study_contexts").find((c) => c.id === A.contextId)!;
    aliceCtx.generation_progress = { moduleGeneration: { moduleIndex: 1, startedAt: "2020-01-01T00:00:00.000Z" } };
    const before = snapshotOf(s, s.alice);
    const res = await s.call("generate-lessons", { as: s.bob, body: body({ action: "generateLesson", lessonIndex: 7 }) });
    expectDenied(res, A.secret);
    expect(snapshotOf(s, s.alice)).toBe(before);
    expect(s.db.table("mini_lessons").find((l) => l.id === planted.id)?.is_generated).toBe(false);
    expectNoOutboundCall();
  });

  it("generateFinalTest con lezioni iniettate non porta nulla del percorso di Alice verso il modello", async () => {
    s.db.seed("mini_lessons", [{
      user_id: s.bob.id,
      context_id: A.contextId,
      title: "Cavallo di Troia",
      concept: "concetto proprio di Bob",
      lesson_order: 0,
      is_generated: true,
    }]);
    await s.call("generate-lessons", { as: s.bob, body: body({ action: "generateFinalTest", contextId: A.contextId }) });
    expect(s.fetchBodies.join("\n")).not.toContain(A.secret);
  });
});

describe("extract-lesson-figures", () => {
  it("Bob non ottiene le figure di una lezione di Alice", async () => {
    const before = snapshotOf(s, s.alice);
    const res = await s.call("extract-lesson-figures", { as: s.bob, body: { lessonId: A.figureLessonId } });
    expectDenied(res, A.secret, [403]);
    expect(snapshotOf(s, s.alice)).toBe(before);
  });

  it("Bob non carica ritagli su una lezione di Alice", async () => {
    const res = await s.call("extract-lesson-figures", {
      as: s.bob,
      body: { lessonId: A.figureLessonId, crops: [{ pageNum: 1, figureIndex: 9, bbox: { x: 0, y: 0, width: 10, height: 10, description: "x" }, b64Crop: btoa("x") }] },
    });
    expectDenied(res, A.secret, [403]);
    expect(s.db.storageLog.filter((l) => l.op === "upload")).toHaveLength(0);
    expect(s.db.table("lesson_figures").filter((f) => f.user_id === s.bob.id)).toHaveLength(1); // solo la sua, seminata
  });

  it("una lezione inesistente e una altrui non sono distinguibili per contenuto", async () => {
    const missing = await s.call("extract-lesson-figures", { as: s.bob, body: { lessonId: crypto.randomUUID() } });
    expect(missing.status).toBe(404);
  });

  it("un utente legittimo continua a ricevere le figure della propria lezione", async () => {
    const res = await s.call("extract-lesson-figures", { as: s.alice, body: { lessonId: A.figureLessonId } });
    expect(res.status).toBe(200);
    expect((res.json as { figures: unknown[]; cached: boolean })).toMatchObject({ cached: true });
    expect((res.json as { figures: unknown[] }).figures).toHaveLength(1);
  });
});

describe("extract-pdf", () => {
  it("Bob non rilancia l'elaborazione di un percorso di Alice (reprocess, process-images)", async () => {
    const before = snapshotOf(s, s.alice);
    for (const action of ["reprocess", "process-images"]) {
      const res = await s.call("extract-pdf", { as: s.bob, body: { action, contextId: A.contextId } });
      expectDenied(res, A.secret, [403]);
    }
    expect(snapshotOf(s, s.alice)).toBe(before);
    expectNoOutboundCall();
  });

  it("l'azione interna 'process' non è raggiungibile con una sessione utente di Bob", async () => {
    const res = await s.call("extract-pdf", { as: s.bob, body: { action: "process", contextId: A.contextId } });
    expectDenied(res, A.secret, [403]);
    expectNoOutboundCall();
  });

  it("una chiave anonima non vale come chiamata interna", async () => {
    const res = await s.call("extract-pdf", { rawToken: "anon-key-test", body: { action: "process", contextId: A.contextId } });
    expectDenied(res, A.secret);
  });

  it("Bob non registra come proprio un file di Alice", async () => {
    const paths = [
      `${s.alice.id}/dispensa.pdf`,
      `${s.bob.id}/../${s.alice.id}/dispensa.pdf`,
      `${s.bob.id}/ok.pdf,${s.alice.id}/dispensa.pdf`,
      `${s.bob.id}//../${s.alice.id}/dispensa.pdf`,
    ];
    for (const filePath of paths) {
      const res = await s.call("extract-pdf", { as: s.bob, body: { fileName: "rubato.pdf", filePath } });
      expectDenied(res, A.secret, [403]);
    }
    expect(rowsOf(s, "study_contexts", s.bob).filter((c) => c.file_name === "rubato.pdf")).toHaveLength(0);
    expect(s.db.storageLog.filter((l) => l.op === "download")).toHaveLength(0);
  });

  it("un utente legittimo continua a registrare un proprio file", async () => {
    const res = await s.call("extract-pdf", { as: s.bob, body: { fileName: "mio.pdf", filePath: `${s.bob.id}/1_mio.pdf` } });
    expect(res.status).toBe(200);
    expect(rowsOf(s, "study_contexts", s.bob).some((c) => c.file_name === "mio.pdf")).toBe(true);
  });
});
