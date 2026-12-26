// @vitest-environment node
/**
 * Autorizzazione a livello di oggetto — endpoint sui dati.
 *
 * Due account reali (Alice e Bob) con dati propri. Bob, autenticato, prova a
 * leggere / modificare / cancellare i record di Alice passando id, userId o
 * percorsi di Alice. Ogni test controlla tre cose:
 *   1. la richiesta è respinta (o non ha effetto) e la risposta non contiene
 *      alcun dato di Alice;
 *   2. lo stato di Alice (righe + file) è identico a prima;
 *   3. i percorsi legittimi dell'utente su dati PROPRI continuano a funzionare.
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

describe("autenticazione: nessuna sessione valida, nessun accesso", () => {
  const targets: [string, Record<string, unknown>][] = [
    ["get-lessons", { action: "listContexts" }],
    ["save-event", { action: "list" }],
    ["delete-context", { action: "list" }],
    ["user-data", { action: "get", key: "settings" }],
    ["user-profile", { action: "get" }],
    ["cognitive-profile", { action: "get" }],
    ["generate-exercises", { contextId: "x" }],
    ["extract-lesson-figures", { lessonId: "x" }],
    ["extract-pdf", { action: "reprocess", contextId: "x" }],
    ["push-subscribe", { subscription: { endpoint: "https://e", keys: { p256dh: "p", auth: "a" } } }],
  ];

  for (const [fn, body] of targets) {
    it(`${fn}: senza token è respinta`, async () => {
      const res = await s.call(fn, { body });
      expectDenied(res, A.secret);
    });
    it(`${fn}: con un token falso è respinta e ignora un userId nel body`, async () => {
      const res = await s.call(fn, { rawToken: "token-falso", body: { ...body, userId: s.alice.id } });
      expectDenied(res, A.secret);
    });
  }
});

describe("get-lessons", () => {
  it("Bob non legge le lezioni di un percorso di Alice", async () => {
    const before = snapshotOf(s, s.alice);
    const res = await s.call("get-lessons", { as: s.bob, body: { action: "get", contextId: A.contextId } });
    expectDenied(res, A.secret, [403]);
    expect(snapshotOf(s, s.alice)).toBe(before);
  });

  it("Bob non apre una lezione di Alice indicando il suo contextId", async () => {
    const res = await s.call("get-lessons", { as: s.bob, body: { action: "getLesson", lessonIndex: 0, contextId: A.contextId } });
    expect(res.text).not.toContain(A.secret);
    expect((res.json as { lesson?: unknown }).lesson ?? null).toBeNull();
  });

  it("Bob non scrive progresso su un percorso di Alice (updateProgress, markLessonComplete, saveFinalTest)", async () => {
    const before = snapshotOf(s, s.alice);
    const bobRows = rowsOf(s, "lesson_progress", s.bob).length;
    for (const body of [
      { action: "updateProgress", lessonIndex: 1, contextId: A.contextId },
      { action: "markLessonComplete", lessonIndex: 1, contextId: A.contextId, correct: 1, total: 1 },
      { action: "saveFinalTest", contextId: A.contextId, score: 100 },
    ]) {
      const res = await s.call("get-lessons", { as: s.bob, body });
      expectDenied(res, A.secret, [404]);
    }
    expect(snapshotOf(s, s.alice)).toBe(before);
    expect(rowsOf(s, "lesson_progress", s.bob).length).toBe(bobRows);
    expect(s.db.table("lesson_progress").some((r) => r.user_id === s.bob.id && r.context_id === A.contextId)).toBe(false);
  });

  it("un userId nel body non cambia identità: listContexts restituisce solo i percorsi di Bob", async () => {
    const res = await s.call("get-lessons", { as: s.bob, body: { action: "listContexts", userId: s.alice.id, user_id: s.alice.id } });
    expect(res.status).toBe(200);
    const ids = (res.json as { contexts: { id: string }[] }).contexts.map((c) => c.id);
    expect(ids).toEqual([B.contextId]);
    expect(res.text).not.toContain(A.secret);
  });

  // Nessun limite di piano sulla lettura: un utente Free (user_is_pro = false)
  // apre qualunque lezione del proprio corso, anche oltre la quinta.
  function seedLateLessons(user: SeededUser, userId: string) {
    s.db.seed("mini_lessons", [5, 6].map((i) => ({
      user_id: userId,
      context_id: user.contextId,
      title: `Lezione ${i}`,
      concept: `${user.secret} concetto ${i}`,
      explanation: `${user.secret} spiegazione ${i}`,
      example: null,
      exercises: [],
      lesson_order: i,
      is_generated: true,
    })));
  }

  it("un utente Free apre le lezioni dalla sesta in poi del proprio corso (nessun limite di piano)", async () => {
    s.db.rpcHandlers.user_is_pro = () => false;
    seedLateLessons(A, s.alice.id);
    for (const lessonIndex of [4, 5, 6]) {
      const res = await s.call("get-lessons", { as: s.alice, body: { action: "getLesson", lessonIndex, contextId: A.contextId } });
      expect(res.status, `lezione ${lessonIndex}`).toBe(200);
      const lesson = (res.json as { lesson?: { lesson_order: number; concept: string } }).lesson;
      if (lessonIndex === 4) { expect(lesson ?? null).toBeNull(); continue; }
      expect(lesson?.lesson_order).toBe(lessonIndex);
      expect(lesson?.concept).toContain(A.secret);
    }
    // il piano non viene più nemmeno consultato per leggere una lezione
    expect(s.db.rpcLog.some((c) => c.name === "user_is_pro")).toBe(false);
  });

  it("Bob (Free) non legge la sesta lezione di Alice: nessuna fuga di contenuto, stato di Alice invariato", async () => {
    s.db.rpcHandlers.user_is_pro = () => false;
    seedLateLessons(A, s.alice.id);
    const before = snapshotOf(s, s.alice);
    for (const body of [
      { action: "getLesson", lessonIndex: 5, contextId: A.contextId },
      { action: "getLesson", lessonIndex: 5 },
      { action: "getLesson", lessonIndex: 5, contextId: A.contextId, userId: s.alice.id, user_id: s.alice.id },
    ]) {
      const res = await s.call("get-lessons", { as: s.bob, body });
      expect(res.text, JSON.stringify(body)).not.toContain(A.secret);
      expect((res.json as { lesson?: unknown }).lesson ?? null).toBeNull();
    }
    expect(snapshotOf(s, s.alice)).toBe(before);
  });

  it("un utente legittimo continua a leggere e scrivere sui propri percorsi", async () => {
    const list = await s.call("get-lessons", { as: s.alice, body: { action: "get", contextId: A.contextId } });
    expect(list.status).toBe(200);
    expect((list.json as { lessons: unknown[] }).lessons).toHaveLength(2);
    for (const body of [
      { action: "updateProgress", lessonIndex: 1, contextId: A.contextId },
      { action: "markLessonComplete", lessonIndex: 1, contextId: A.contextId, correct: 2, total: 3 },
      { action: "saveFinalTest", contextId: A.contextId, score: 80 },
    ]) {
      const res = await s.call("get-lessons", { as: s.alice, body });
      expect(res.status, JSON.stringify(body)).toBe(200);
    }
    const progress = rowsOf(s, "lesson_progress", s.alice)[0];
    expect(progress.final_test).toMatchObject({ score: 80 });
  });
});

describe("delete-context", () => {
  it("Bob non elimina il percorso di Alice né le sue lezioni", async () => {
    const before = snapshotOf(s, s.alice);
    await s.call("delete-context", { as: s.bob, body: { action: "delete", contextId: A.contextId } });
    expect(snapshotOf(s, s.alice)).toBe(before);
    expect(rowsOf(s, "study_contexts", s.alice)).toHaveLength(1);
    expect(rowsOf(s, "mini_lessons", s.alice)).toHaveLength(2);
  });

  it("Bob non toglie file dal percorso di Alice", async () => {
    const before = snapshotOf(s, s.alice);
    const res = await s.call("delete-context", {
      as: s.bob,
      body: { action: "removeFile", contextId: A.contextId, filePath: `${s.alice.id}/dispensa.pdf` },
    });
    expectDenied(res, A.secret, [404]);
    expect(snapshotOf(s, s.alice)).toBe(before);
  });

  it("Bob non cancella un file di Alice dal storage usando un proprio percorso come grimaldello", async () => {
    const before = snapshotOf(s, s.alice);
    const res = await s.call("delete-context", {
      as: s.bob,
      body: { action: "removeFile", contextId: B.contextId, filePath: `${s.alice.id}/dispensa.pdf` },
    });
    expectDenied(res, A.secret, [404]);
    expect(snapshotOf(s, s.alice)).toBe(before);
    expect(s.db.storageLog.filter((l) => l.op === "remove")).toHaveLength(0);
  });

  it("list mostra solo i percorsi del chiamante", async () => {
    const res = await s.call("delete-context", { as: s.bob, body: { action: "list", userId: s.alice.id } });
    expect(res.status).toBe(200);
    expect((res.json as { contexts: { id: string }[] }).contexts.map((c) => c.id)).toEqual([B.contextId]);
  });

  it("un utente legittimo continua a eliminare il proprio percorso", async () => {
    const res = await s.call("delete-context", { as: s.alice, body: { action: "delete", contextId: A.contextId } });
    expect(res.status).toBe(200);
    expect(rowsOf(s, "study_contexts", s.alice)).toHaveLength(0);
    expect(rowsOf(s, "mini_lessons", s.alice)).toHaveLength(0);
    expect(rowsOf(s, "study_contexts", s.bob)).toHaveLength(1);
  });
});

describe("save-event", () => {
  const updatePayload = (id: string) => ({ action: "update", event: { id, version: 3, title: "HACKED" } });

  beforeEach(() => {
    // Replica del vincolo SQL di apply_plan_changes: scrive/cancella solo righe di p_user_id.
    s.db.rpcHandlers.apply_plan_changes = (args, db) => {
      const owner = args.p_user_id as string;
      for (const c of args.p_changes as { op: string; event_id?: string; version?: number; after?: Record<string, unknown> }[]) {
        const rows = db.table("study_events");
        if (c.op === "insert") rows.push({ id: crypto.randomUUID(), user_id: owner, ...c.after });
        else {
          const row = rows.find((r) => r.id === c.event_id && r.user_id === owner && r.version === c.version);
          if (!row) throw Object.assign(new Error("version_conflict"), { code: "40001" });
          if (c.op === "delete") rows.splice(rows.indexOf(row), 1);
          else Object.assign(row, c.after);
        }
      }
      return crypto.randomUUID();
    };
  });

  it("Bob non modifica un evento di Alice (update)", async () => {
    const before = snapshotOf(s, s.alice);
    const res = await s.call("save-event", { as: s.bob, body: updatePayload(A.eventId) });
    expectDenied(res, A.secret, [409]);
    expect(snapshotOf(s, s.alice)).toBe(before);
  });

  it("Bob non cancella eventi di Alice (delete, deleteByType, deleteAll)", async () => {
    const before = snapshotOf(s, s.alice);
    await s.call("save-event", { as: s.bob, body: { action: "delete", events: [A.eventId] } });
    await s.call("save-event", { as: s.bob, body: { action: "deleteByType", eventType: "study", userId: s.alice.id } });
    await s.call("save-event", { as: s.bob, body: { action: "deleteAll", userId: s.alice.id } });
    expect(snapshotOf(s, s.alice)).toBe(before);
    expect(rowsOf(s, "study_events", s.bob)).toHaveLength(0); // le sue sono state davvero cancellate
  });

  it("Bob non elenca gli eventi di Alice", async () => {
    const res = await s.call("save-event", { as: s.bob, body: { action: "list", userId: s.alice.id } });
    expect(res.status).toBe(200);
    expect(res.text).not.toContain(A.secret);
    expect((res.json as { events: unknown[] }).events).toHaveLength(1);
  });

  it("l'elenco eventi da cancellare deve essere un array di stringhe", async () => {
    const before = snapshotOf(s, s.alice);
    const res = await s.call("save-event", { as: s.bob, body: { action: "delete", events: { id: A.eventId } } });
    expect(res.status).toBe(400);
    expect(snapshotOf(s, s.alice)).toBe(before);
  });

  it("Bob non collega un proprio evento a un percorso o a una valutazione di Alice (add)", async () => {
    for (const extra of [{ contextId: A.contextId }, { evaluationId: A.evaluationId }]) {
      const res = await s.call("save-event", {
        as: s.bob,
        body: { action: "add", events: [{ subject: "Fisica", title: "Intruso", date: "2027-02-01", type: "study", ...extra }] },
      });
      expectDenied(res, A.secret, [403]);
    }
    expect(rowsOf(s, "study_events", s.bob).some((e) => e.title === "Intruso")).toBe(false);
  });

  it("Bob non inserisce via applyChanges un evento legato a un percorso di Alice", async () => {
    const res = await s.call("save-event", {
      as: s.bob,
      body: {
        action: "applyChanges",
        reason: "manual",
        changes: [{ op: "insert", after: { subject: "Fisica", title: "Intruso", event_date: "2027-02-01", context_id: A.contextId } }],
      },
    });
    expectDenied(res, A.secret, [403]);
    expect(s.db.rpcLog.some((c) => c.name === "apply_plan_changes")).toBe(false);
  });

  it("applyChanges agisce sempre come l'utente di sessione, anche con userId nel body", async () => {
    const before = snapshotOf(s, s.alice);
    const res = await s.call("save-event", {
      as: s.bob,
      body: {
        action: "applyChanges",
        reason: "manual",
        userId: s.alice.id,
        p_user_id: s.alice.id,
        changes: [{ op: "delete", event_id: A.eventId, version: 3 }],
      },
    });
    expectDenied(res, A.secret, [409]);
    const call = s.db.rpcLog.find((c) => c.name === "apply_plan_changes");
    expect(call?.args.p_user_id).toBe(s.bob.id);
    expect(snapshotOf(s, s.alice)).toBe(before);
  });

  it("un userId nel body non sposta la proprietà di un evento creato (add)", async () => {
    const res = await s.call("save-event", {
      as: s.bob,
      body: { action: "add", events: [{ subject: "Fisica", title: "Mio", date: "2027-02-01", type: "study", user_id: s.alice.id, userId: s.alice.id }] },
    });
    expect(res.status).toBe(200);
    expect(rowsOf(s, "study_events", s.alice).some((e) => e.title === "Mio")).toBe(false);
    expect(rowsOf(s, "study_events", s.bob).some((e) => e.title === "Mio")).toBe(true);
  });

  it("il Piano salva sessioni legate a una valutazione propria (add e applyChanges), anche con un'email nel token", async () => {
    // Regressione: evaluations.user_id è uuid; interrogarla con [uuid, email] fa fallire la query
    // e faceva rifiutare con 403 ogni salvataggio con evaluation_id.
    const add = await s.call("save-event", {
      as: s.alice,
      body: { action: "add", events: [{ subject: "Fisica", title: "Sessione", date: "2027-02-02", type: "study", evaluationId: A.evaluationId }] },
    });
    expect(add.status, add.text).toBe(200);
    const applied = await s.call("save-event", {
      as: s.alice,
      body: {
        action: "applyChanges",
        reason: "generate",
        changes: [{ op: "insert", after: { subject: "Fisica", title: "Slot generato", event_date: "2027-03-03", evaluation_id: A.evaluationId, context_id: A.contextId } }],
      },
    });
    expect(applied.status, applied.text).toBe(200);
    expect(rowsOf(s, "study_events", s.alice).filter((e) => e.evaluation_id === A.evaluationId)).toHaveLength(2);
  });

  it("un utente legittimo continua a creare, modificare e cancellare eventi propri", async () => {
    const add = await s.call("save-event", {
      as: s.alice,
      body: { action: "add", events: [{ subject: "Fisica", title: "Nuovo", date: "2027-02-01", type: "study", contextId: A.contextId, evaluationId: A.evaluationId }] },
    });
    expect(add.status).toBe(200);
    const upd = await s.call("save-event", { as: s.alice, body: updatePayload(A.eventId) });
    expect(upd.status).toBe(200);
    expect(rowsOf(s, "study_events", s.alice).find((e) => e.id === A.eventId)?.title).toBe("HACKED");
    const applied = await s.call("save-event", {
      as: s.alice,
      body: {
        action: "applyChanges",
        reason: "manual",
        changes: [{ op: "insert", after: { subject: "Fisica", title: "Via piano", event_date: "2027-03-01", context_id: A.contextId } }],
      },
    });
    expect(applied.status).toBe(200);
    const del = await s.call("save-event", { as: s.alice, body: { action: "delete", events: [A.eventId] } });
    expect(del.status).toBe(200);
    expect(rowsOf(s, "study_events", s.alice).some((e) => e.id === A.eventId)).toBe(false);
  });
});

describe("user-data, user-profile, cognitive-profile: l'identità è solo la sessione", () => {
  it("user-data: Bob legge e scrive solo i propri dati anche con userId di Alice", async () => {
    const before = snapshotOf(s, s.alice);
    const read = await s.call("user-data", { as: s.bob, body: { action: "get", key: "settings", userId: s.alice.id, user_id: s.alice.id } });
    expect(read.text).toContain(B.secret);
    expect(read.text).not.toContain(A.secret);
    await s.call("user-data", { as: s.bob, body: { action: "save", key: "settings", value: "HACKED", userId: s.alice.id, user_id: s.alice.id } });
    expect(snapshotOf(s, s.alice)).toBe(before);
    expect(rowsOf(s, "user_data", s.bob)[0].value).toBe("HACKED");
  });

  it("user-profile: get/save/uploadAvatar toccano solo il profilo e la cartella avatar di Bob", async () => {
    const before = snapshotOf(s, s.alice);
    const read = await s.call("user-profile", { as: s.bob, body: { action: "get", userId: s.alice.id } });
    expect(read.text).toContain(B.secret);
    expect(read.text).not.toContain(A.secret);
    await s.call("user-profile", { as: s.bob, body: { action: "save", first_name: "HACKED", user_id: s.alice.id, userId: s.alice.id } });
    await s.call("user-profile", {
      as: s.bob,
      body: { action: "uploadAvatar", fileData: btoa("img"), ext: `../../${s.alice.id}/avatar.png`, userId: s.alice.id },
    });
    expect(snapshotOf(s, s.alice)).toBe(before);
    expect(rowsOf(s, "user_profiles", s.bob)[0].first_name).toBe("HACKED");
    const uploads = s.db.storageLog.filter((l) => l.op === "upload");
    expect(uploads.length).toBeGreaterThan(0);
    for (const u of uploads) expect(u.path.startsWith(`${s.bob.id}/`) && !u.path.includes("..")).toBe(true);
  });

  it("cognitive-profile: get/save/updateFromPerformance toccano solo il profilo di Bob", async () => {
    const before = snapshotOf(s, s.alice);
    const read = await s.call("cognitive-profile", { as: s.bob, body: { action: "get", userId: s.alice.id } });
    expect(read.text).toContain(B.secret);
    expect(read.text).not.toContain(A.secret);
    await s.call("cognitive-profile", { as: s.bob, body: { action: "save", nome: "HACKED", log_score: 1, user_id: s.alice.id } });
    await s.call("cognitive-profile", { as: s.bob, body: { action: "updateFromPerformance", correct: 0, total: 10, user_id: s.alice.id } });
    expect(snapshotOf(s, s.alice)).toBe(before);
    expect(rowsOf(s, "cognitive_profiles", s.bob)[0].nome).toBe("HACKED");
  });
});

describe("push-subscribe / push-test", () => {
  const sub = (endpoint: string, keys: { p256dh: string; auth: string }) => ({ subscription: { endpoint, keys } });

  it("Bob non si appropria della sottoscrizione di Alice ripresentandone l'endpoint con chiavi sue", async () => {
    const before = snapshotOf(s, s.alice);
    const res = await s.call("push-subscribe", { as: s.bob, body: sub(A.pushEndpoint, { p256dh: "bob-p256dh", auth: "bob-auth" }) });
    expectDenied(res, A.secret, [403]);
    expect(snapshotOf(s, s.alice)).toBe(before);
    expect(s.db.table("push_subscriptions").filter((r) => r.endpoint === A.pushEndpoint)).toHaveLength(1);
  });

  it("Bob non cancella la sottoscrizione di Alice", async () => {
    const before = snapshotOf(s, s.alice);
    await s.call("push-subscribe", { as: s.bob, method: "DELETE", body: { endpoint: A.pushEndpoint } });
    expect(snapshotOf(s, s.alice)).toBe(before);
  });

  it("un utente legittimo si iscrive, si reiscrive e si disiscrive sul proprio dispositivo", async () => {
    const fresh = sub("https://push.example.test/bob-new", { p256dh: "k1", auth: "k2" });
    expect((await s.call("push-subscribe", { as: s.bob, body: fresh })).status).toBe(200);
    expect((await s.call("push-subscribe", { as: s.bob, body: fresh })).status).toBe(200);
    expect(s.db.table("push_subscriptions").filter((r) => r.endpoint === "https://push.example.test/bob-new")).toHaveLength(1);
    expect((await s.call("push-subscribe", { as: s.bob, method: "DELETE", body: { endpoint: "https://push.example.test/bob-new" } })).status).toBe(200);
    expect(s.db.table("push_subscriptions").some((r) => r.endpoint === "https://push.example.test/bob-new")).toBe(false);
  });

  it("stesso dispositivo dopo il cambio account: chi presenta anche le chiavi eredita la sottoscrizione", async () => {
    const res = await s.call("push-subscribe", { as: s.bob, body: sub(A.pushEndpoint, A.pushKeys) });
    expect(res.status).toBe(200);
    expect(s.db.table("push_subscriptions").find((r) => r.endpoint === A.pushEndpoint)?.user_id).toBe(s.bob.id);
  });

  it("push-test conta solo le sottoscrizioni del chiamante", async () => {
    const res = await s.call("push-test", { as: s.bob, body: {} });
    expect((res.json as { subscriptions?: number }).subscriptions).toBe(1);
  });
});
