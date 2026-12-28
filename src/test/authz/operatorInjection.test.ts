// @vitest-environment node
/**
 * Iniezione di operatori / filtri e bypass di autenticazione.
 *
 * Il database è Postgres via PostgREST, non un NoSQL, ma il rischio è lo stesso:
 * un valore del body che NON è lo scalare atteso (oggetto `{"$ne":null}`, array,
 * stringa-filtro "x,id.neq.0") cambia la forma di un filtro o di una scrittura.
 * Qui gli HANDLER REALI ricevono questi payload da Bob e si verifica che:
 *   1. rispondano 400 (la guardia scatta prima del DB);
 *   2. nessun filtro con valore non-scalare arrivi mai al client del database;
 *   3. nessun dato di Alice compaia nella risposta e lo stato di Alice resti invariato;
 *   4. nessuna chiamata AI/rete parta.
 * Più: mass assignment (campi extra nel body ignorati), identità dal solo token
 * e controlli positivi (le richieste legittime di Alice continuano a funzionare).
 */
import { beforeEach, describe, expect, it } from "vitest";
import { newScenario, rowsOf, seedUser, snapshotOf, type Scenario, type SeededUser } from "./harness";

let s: Scenario;
let A: SeededUser;
let B: SeededUser;

beforeEach(async () => {
  s = await newScenario();
  A = seedUser(s, s.alice);
  B = seedUser(s, s.bob);
});

/** Forme ostili al posto di un id/chiave. Alice-id è quello vero di Alice (serve a provare gli array). */
function hostileValues(aliceId: string): [string, unknown][] {
  return [
    ["operatore $ne", { $ne: null }],
    ["operatore $gt", { $gt: "" }],
    ["operatore $in", { $in: [aliceId] }],
    ["oggetto con id vero", { id: aliceId }],
    ["array con id vero di Alice", [aliceId]],
    ["array vuoto", []],
    ["numero", 123],
    ["booleano", true],
    ["stringa-filtro PostgREST", "x,id.neq.0"],
    ["stringa-filtro con parentesi", "id.eq.1),user_id.neq.00000000-0000-0000-0000-000000000000"],
    ["id di Alice + coda", `${aliceId},${aliceId}`],
    ["jolly", "%"],
  ];
}

function isScalar(v: unknown): boolean {
  return v === null || ["string", "number", "boolean"].includes(typeof v);
}

/** Nessun filtro arrivato al "database" ha un valore non-scalare. */
function expectOnlyScalarFilters() {
  for (const f of s.db.filterLog) {
    const ok = f.op === "in" ? Array.isArray(f.val) && (f.val as unknown[]).every(isScalar) : isScalar(f.val);
    expect(ok, `filtro ${f.table}.${f.col} ${f.op} con valore non-scalare: ${JSON.stringify(f.val)}`).toBe(true);
    expect(JSON.stringify(f.val)).not.toContain("[object Object]");
  }
}

type Case = {
  name: string;
  fn: string;
  make: (bad: unknown) => Record<string, unknown>;
  /** Etichette ostili che per QUESTO campo sono in realtà valide (es. una lista di UUID dove ci si aspetta una lista). */
  skip?: string[];
};

const chatMessages = [{ role: "user", content: "ciao" }];

const idCases: Case[] = [
  { name: "get-lessons get / contextId", fn: "get-lessons", make: (bad) => ({ action: "get", contextId: bad }) },
  { name: "get-lessons getLesson / contextId", fn: "get-lessons", make: (bad) => ({ action: "getLesson", lessonIndex: 0, contextId: bad }) },
  { name: "get-lessons updateProgress / contextId", fn: "get-lessons", make: (bad) => ({ action: "updateProgress", lessonIndex: 0, contextId: bad }) },
  { name: "get-lessons markLessonComplete / contextId", fn: "get-lessons", make: (bad) => ({ action: "markLessonComplete", lessonIndex: 0, contextId: bad }) },
  { name: "generate-lessons / contextId", fn: "generate-lessons", make: (bad) => ({ action: "generateLesson", lessonIndex: 0, contextId: bad }) },
  { name: "generate-exercises / contextId", fn: "generate-exercises", make: (bad) => ({ contextId: bad }) },
  { name: "chat / topicContextId", fn: "chat", make: (bad) => ({ messages: chatMessages, topicContextId: bad }) },
  { name: "chat topicPrompt / topicContextId", fn: "chat", make: (bad) => ({ action: "topicPrompt", topicContextId: bad }) },
  { name: "interrogazione / contextId", fn: "interrogazione", make: (bad) => ({ action: "start", contextId: bad }) },
  { name: "study-tutor / contextId", fn: "study-tutor", make: (bad) => ({ contextId: bad }) },
  { name: "scientific-gym / contextId", fn: "scientific-gym", make: (bad) => ({ action: "start", contextId: bad }) },
  { name: "extract-lesson-figures / lessonId", fn: "extract-lesson-figures", make: (bad) => ({ lessonId: bad }) },
  { name: "extract-pdf / contextId", fn: "extract-pdf", make: (bad) => ({ action: "reprocess", contextId: bad }) },
  { name: "delete-context delete / contextId", fn: "delete-context", make: (bad) => ({ action: "delete", contextId: bad }) },
  { name: "delete-context removeFile / contextId", fn: "delete-context", make: (bad) => ({ action: "removeFile", contextId: bad, filePath: "x" }) },
  { name: "save-event delete / events[]", fn: "save-event", make: (bad) => ({ action: "delete", events: [bad] }) },
  {
    name: "save-event delete / events (non array)",
    fn: "save-event",
    make: (bad) => ({ action: "delete", events: bad }),
    skip: ["array con id vero di Alice", "array vuoto"],
  },
  { name: "save-event update / event.id", fn: "save-event", make: (bad) => ({ action: "update", event: { id: bad, version: 3, title: "x" } }) },
  { name: "user-data get / key", fn: "user-data", make: (bad) => ({ action: "get", key: bad }) },
  { name: "user-data save / key", fn: "user-data", make: (bad) => ({ action: "save", key: bad, value: "x" }) },
];

describe("payload-operatore al posto di id e chiavi: rifiuto 400 prima del DB", () => {
  for (const c of idCases) {
    describe(c.name, () => {
      // I casi in cui il campo è facoltativo accettano "" / null come "assente": non sono ostili.
      for (const [label, bad] of hostileValues("__ALICE__")) {
        if (c.skip?.includes(label)) continue;
        it(`Bob con ${label}`, async () => {
          const aliceBad = JSON.parse(JSON.stringify(bad).split("__ALICE__").join(A.contextId));
          const before = snapshotOf(s, s.alice);
          s.db.filterLog.length = 0;

          const res = await s.call(c.fn, { as: s.bob, body: c.make(aliceBad) });

          expect(res.status, `${c.fn}: ${res.text.slice(0, 160)}`).toBe(400);
          expect(res.text).not.toContain(A.secret);
          expect(res.text).not.toContain(A.contextId);
          expect(s.fetchCalls, "nessuna chiamata AI/rete su una richiesta rifiutata").toEqual([]);
          // Prima della guardia può esserci solo la lettura del rate limit: nessun filtro sui dati.
          const dataFilters = s.db.filterLog.filter((f) => f.col !== "user_id");
          expect(dataFilters, "nessun filtro sui dati prima della guardia").toEqual([]);
          expectOnlyScalarFilters();
          expect(snapshotOf(s, s.alice)).toBe(before);
        });
      }
    });
  }

  it("generate-exercises: lessonIds ostili (array con oggetti, operatori, id non UUID, troppi elementi)", async () => {
    const tooMany = Array.from({ length: 101 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
    const bads: unknown[] = [
      { $in: A.lessonIds },
      "x,id.neq.0",
      [{ $ne: null }],
      [A.lessonIds[0], { $gt: "" }],
      [A.lessonIds[0], "x"],
      [[A.lessonIds[0]]],
      tooMany,
      7,
    ];
    for (const bad of bads) {
      const before = snapshotOf(s, s.alice);
      const res = await s.call("generate-exercises", { as: s.bob, body: { contextId: B.contextId, lessonIds: bad } });
      expect(res.status, JSON.stringify(bad).slice(0, 80)).toBe(400);
      expect(res.text).not.toContain(A.secret);
      expect(s.fetchCalls).toEqual([]);
      expectOnlyScalarFilters();
      expect(snapshotOf(s, s.alice)).toBe(before);
    }
  });

  it("get-lessons / generate-lessons: lessonIndex non intero è rifiutato", async () => {
    for (const bad of ["1", 1.5, -1, 10001, null, [0], { $gt: 0 }, true]) {
      for (const fn of ["get-lessons", "generate-lessons"]) {
        const action = fn === "get-lessons" ? "getLesson" : "generateLesson";
        const res = await s.call(fn, { as: s.bob, body: { action, contextId: B.contextId, lessonIndex: bad } });
        expect(res.status, `${fn} ${JSON.stringify(bad)}`).toBe(400);
        expect(s.fetchCalls).toEqual([]);
      }
    }
    expectOnlyScalarFilters();
  });

  it("push-subscribe: endpoint e chiavi devono essere stringhe (endpoint https), niente oggetti", async () => {
    const goodKeys = { p256dh: "p", auth: "a" };
    const bads: Record<string, unknown>[] = [
      { subscription: { endpoint: { $ne: null }, keys: goodKeys } },
      { subscription: { endpoint: [A.pushEndpoint], keys: goodKeys } },
      { subscription: { endpoint: "http://insecure.example.test/x", keys: goodKeys } },
      { subscription: { endpoint: "not a url", keys: goodKeys } },
      { subscription: { endpoint: "https://e.example.test/x", keys: { p256dh: { $ne: null }, auth: "a" } } },
      { subscription: { endpoint: "https://e.example.test/x", keys: { p256dh: "p", auth: ["a"] } } },
    ];
    const before = snapshotOf(s, s.alice);
    for (const body of bads) {
      const res = await s.call("push-subscribe", { as: s.bob, body });
      expect(res.status, JSON.stringify(body).slice(0, 90)).toBe(400);
    }
    for (const bad of [{ $ne: null }, [A.pushEndpoint], 5, "http://x.example.test"]) {
      const res = await s.call("push-subscribe", { as: s.bob, method: "DELETE", body: { endpoint: bad } });
      expect(res.status, JSON.stringify(bad)).toBe(400);
    }
    expectOnlyScalarFilters();
    expect(snapshotOf(s, s.alice)).toBe(before);
  });

  it("upload-pdf: l'id del percorso a cui allegare deve essere un UUID (campo del form)", async () => {
    // Il form-data viene validato dopo il parsing del file: qui basta la guardia sul sorgente.
    const fs = await import("node:fs");
    const src = fs.readFileSync(new URL("../../../supabase/functions/upload-pdf/index.ts", import.meta.url), "utf8");
    expect(src).toContain("optionalUuid(rawAttachId)");
    expect(src).not.toMatch(/const attachId = \(formData\.get/);
  });
});

describe("user-data: chiave e valore", () => {
  it("chiavi con spazi, virgole, parentesi o apici sono rifiutate", async () => {
    for (const key of ["a b", "a,b", "a)b", "a'b", "a/b", "x".repeat(101), "", "k;DROP"]) {
      const res = await s.call("user-data", { as: s.bob, body: { action: "save", key, value: "x" } });
      expect(res.status, JSON.stringify(key)).toBe(400);
    }
    expect(rowsOf(s, "user_data", s.bob).map((r) => r.key)).toEqual(["settings"]);
  });

  it("un valore troppo grande è rifiutato (413) e non sovrascrive quello esistente", async () => {
    const big = "x".repeat(70 * 1024);
    const res = await s.call("user-data", { as: s.bob, body: { action: "save", key: "settings", value: big } });
    expect(res.status).toBe(413);
    expect(rowsOf(s, "user_data", s.bob)[0].value).toEqual({ secret: B.secret });
  });

  it("controllo positivo: chiavi valide e valori JSON strutturati funzionano", async () => {
    const value = { a: [1, 2, { b: "c" }], $nota: "chiavi con $ dentro il VALORE sono solo dati" };
    const save = await s.call("user-data", { as: s.bob, body: { action: "save", key: "uploaded_files", value } });
    expect(save.status).toBe(200);
    const read = await s.call("user-data", { as: s.bob, body: { action: "get", key: "uploaded_files" } });
    expect((read.json as { value: unknown }).value).toEqual(value);
  });
});

describe("user-profile save: tipi scalari e nessuna chiave extra", () => {
  const bobProfile = () => rowsOf(s, "user_profiles", s.bob)[0];

  it("subject_levels / subject_goals ostili sono rifiutati senza scrivere nulla", async () => {
    const before = JSON.stringify(bobProfile());
    const bads: Record<string, unknown>[] = [
      { subject_levels: [5] },
      { subject_levels: { $ne: 5 } },
      { subject_levels: { Fisica: { $gt: 1 } } },
      { subject_levels: { Fisica: "7" } },
      { subject_levels: { Fisica: 11 } },
      { subject_levels: JSON.parse('{"__proto__": 5}') },
      { subject_levels: Object.fromEntries(Array.from({ length: 41 }, (_, i) => [`m${i}`, 5])) },
      { subject_goals: [8] },
      { subject_goals: { Fisica: 5 } },
      { subject_goals: { $where: 8 } },
      { institute_type: { $ne: null } },
      { institute_type: ["liceo_classico"] },
      { institute_type: "liceo_inesistente" },
      { first_name: { $ne: null } },
      { nickname: ["x"] },
      { school: 42 },
      { avatar_url: { url: "x" } },
    ];
    for (const body of bads) {
      const res = await s.call("user-profile", { as: s.bob, body: { action: "save", ...body } });
      expect(res.status, JSON.stringify(body).slice(0, 90)).toBe(400);
    }
    expect(JSON.stringify(bobProfile())).toBe(before);
  });

  it("controllo positivo: un salvataggio valido (come quello del client) funziona", async () => {
    const res = await s.call("user-profile", {
      as: s.bob,
      body: {
        action: "save",
        institute_type: "liceo_classico",
        subject_levels: { Fisica: 7, Latino: 5 },
        subject_goals: { Fisica: 9 },
        first_name: "Bruno",
        last_name: "Bianchi",
        nickname: "bru",
        school: "Liceo X",
        avatar_url: null,
      },
    });
    expect(res.status).toBe(200);
    expect(bobProfile()).toMatchObject({
      institute_type: "liceo_classico",
      subject_levels: { Fisica: 7, Latino: 5 },
      first_name: "Bruno",
    });
  });

  it("mass assignment: user_id, id, is_beta_tester, generation_count nel body sono ignorati", async () => {
    const aliceBefore = snapshotOf(s, s.alice);
    const aliceProfileId = rowsOf(s, "user_profiles", s.alice)[0].id;
    const bobId = bobProfile().id;
    const res = await s.call("user-profile", {
      as: s.bob,
      body: {
        action: "save",
        first_name: "Mallory",
        user_id: s.alice.id,
        userId: s.alice.id,
        id: aliceProfileId,
        is_beta_tester: true,
        generation_count: -100,
        has_completed_onboarding: true,
        role: "admin",
      },
    });
    expect(res.status).toBe(200);
    const row = bobProfile();
    expect(row.id).toBe(bobId);
    expect(row.user_id).toBe(s.bob.id);
    expect(row.first_name).toBe("Mallory");
    for (const k of ["is_beta_tester", "generation_count", "has_completed_onboarding", "role"]) {
      expect(row, k).not.toHaveProperty(k);
    }
    expect(snapshotOf(s, s.alice)).toBe(aliceBefore);
  });
});

describe("save-event: mass assignment e riferimenti", () => {
  it("add: user_id/id/version/is_completed nel body non entrano nella riga; l'utente è sempre Bob", async () => {
    const aliceBefore = snapshotOf(s, s.alice);
    const res = await s.call("save-event", {
      as: s.bob,
      body: {
        action: "add",
        events: [{
          subject: "Fisica", title: "Mio", date: "2027-02-01", type: "study",
          user_id: s.alice.id, userId: s.alice.id, id: A.eventId, version: 99, is_completed: true,
          completed_at: "2020-01-01", locked: true,
        }],
      },
    });
    expect(res.status).toBe(200);
    const mine = rowsOf(s, "study_events", s.bob).find((r) => r.title === "Mio");
    expect(mine).toBeTruthy();
    expect(mine!.user_id).toBe(s.bob.id);
    expect(mine!.id).not.toBe(A.eventId);
    expect(mine!.version).not.toBe(99);
    expect(mine!.is_completed).not.toBe(true);
    expect(snapshotOf(s, s.alice)).toBe(aliceBefore);
  });

  it("add: un context_id di Alice è rifiutato (403) e non viene scritto nulla", async () => {
    const before = s.db.snapshot("study_events");
    const res = await s.call("save-event", {
      as: s.bob,
      body: { action: "add", events: [{ subject: "F", title: "T", date: "2027-02-01", type: "study", contextId: A.contextId }] },
    });
    expect(res.status).toBe(403);
    expect(s.db.snapshot("study_events")).toBe(before);
  });

  it("update con id UUID di Alice: nessun effetto (409), evento di Alice invariato", async () => {
    const aliceBefore = snapshotOf(s, s.alice);
    const res = await s.call("save-event", {
      as: s.bob,
      body: { action: "update", event: { id: A.eventId, version: 3, title: "PWNED", user_id: s.bob.id } },
    });
    expect(res.status).toBe(409);
    expect(snapshotOf(s, s.alice)).toBe(aliceBefore);
  });

  it("delete con id UUID di Alice insieme a un id proprio: cancella solo quello proprio", async () => {
    const aliceBefore = snapshotOf(s, s.alice);
    const res = await s.call("save-event", { as: s.bob, body: { action: "delete", events: [A.eventId, B.eventId] } });
    expect(res.status).toBe(200);
    expect(rowsOf(s, "study_events", s.bob)).toHaveLength(0);
    expect(snapshotOf(s, s.alice)).toBe(aliceBefore);
  });
});

describe("bypass di autenticazione: l'identità viene solo dal token verificato", () => {
  const targets: [string, Record<string, unknown>][] = [
    ["get-lessons", { action: "get", contextId: "__A__" }],
    ["save-event", { action: "list" }],
    ["save-event", { action: "delete", events: ["__AE__"] }],
    ["delete-context", { action: "delete", contextId: "__A__" }],
    ["user-data", { action: "get", key: "settings" }],
    ["user-profile", { action: "get" }],
    ["chat", { messages: [{ role: "user", content: "ciao" }], topicContextId: "__A__" }],
    ["generate-exercises", { contextId: "__A__" }],
    ["study-tutor", { contextId: "__A__" }],
    ["interrogazione", { action: "start", contextId: "__A__" }],
    ["scientific-gym", { action: "start", contextId: "__A__" }],
    ["extract-lesson-figures", { lessonId: "__AL__" }],
    ["extract-pdf", { action: "reprocess", contextId: "__A__" }],
    ["push-subscribe", { subscription: { endpoint: "https://e.example.test/x", keys: { p256dh: "p", auth: "a" } } }],
  ];
  const fill = (v: unknown): unknown =>
    JSON.parse(
      JSON.stringify(v)
        .split("__AL__").join(A.lessonIds[0])
        .split("__AE__").join(A.eventId)
        .split("__A__").join(A.contextId),
    );

  const sessions: [string, { as?: null; rawToken?: string; headers?: Record<string, string> }][] = [
    ["nessun Authorization", {}],
    ["solo la chiave anon", { rawToken: "anon-key-test" }],
    ["token spazzatura", { rawToken: "not.a.jwt" }],
    ["schema Basic al posto di Bearer", { headers: { Authorization: "Basic YWxpY2U6c2VjcmV0" } }],
    ["Bearer vuoto", { headers: { Authorization: "Bearer " } }],
  ];

  for (const [label, session] of sessions) {
    it(`${label}: nessun dato, nessun filtro sul DB, nessuna chiamata AI`, async () => {
      const before = snapshotOf(s, s.alice);
      for (const [fn, body] of targets) {
        s.db.filterLog.length = 0;
        const res = await s.call(fn, {
          ...session,
          body: { ...(fill(body) as Record<string, unknown>), userId: s.alice.id, user_id: s.alice.id, email: "alice@example.test" },
        });
        expect(res.status, `${fn}: ${res.text.slice(0, 120)}`).toBeGreaterThanOrEqual(400);
        expect(res.text, fn).not.toContain(A.secret);
        expect(res.text, fn).not.toContain(B.secret);
        expect(s.db.filterLog.filter((f) => f.table !== "rate_limits"), `${fn}: il DB non va interrogato senza sessione`).toEqual([]);
      }
      expect(s.fetchCalls).toEqual([]);
      expect(snapshotOf(s, s.alice)).toBe(before);
    });
  }

  it("con il token di Bob, userId/user_id/email di Alice nel body non cambiano l'identità", async () => {
    const aliceBefore = snapshotOf(s, s.alice);
    const identity = { userId: s.alice.id, user_id: s.alice.id, email: "alice@example.test", userEmail: "alice@example.test" };
    const read = await s.call("user-data", { as: s.bob, body: { action: "get", key: "settings", ...identity } });
    expect(read.text).toContain(B.secret);
    expect(read.text).not.toContain(A.secret);
    const list = await s.call("save-event", { as: s.bob, body: { action: "list", ...identity } });
    expect(list.text).toContain(B.secret);
    expect(list.text).not.toContain(A.secret);
    const lessons = await s.call("get-lessons", { as: s.bob, body: { action: "get", contextId: B.contextId, ...identity } });
    // L'elenco è leggero (niente testi): si riconosce dai suoi id.
    expect(lessons.text).toContain(B.lessonIds[0]);
    expect(lessons.text).not.toContain(A.lessonIds[0]);
    expect(lessons.text).not.toContain(A.secret);
    expect(snapshotOf(s, s.alice)).toBe(aliceBefore);
  });

  it("controllo positivo: Alice, con id validi propri, legge e scrive i suoi dati", async () => {
    const lessons = await s.call("get-lessons", { as: s.alice, body: { action: "get", contextId: A.contextId } });
    expect(lessons.status).toBe(200);
    expect(lessons.text).toContain(A.lessonIds[0]);
    const one = await s.call("get-lessons", { as: s.alice, body: { action: "getLesson", contextId: A.contextId, lessonIndex: 1 } });
    expect(one.status).toBe(200);
    expect(one.text).toContain(A.secret);
    const del = await s.call("save-event", { as: s.alice, body: { action: "delete", events: [A.eventId] } });
    expect(del.status).toBe(200);
    expect(rowsOf(s, "study_events", s.alice)).toHaveLength(0);
    const profile = await s.call("user-profile", { as: s.alice, body: { action: "get" } });
    expect(profile.status).toBe(200);
    expectOnlyScalarFilters();
  });
});
