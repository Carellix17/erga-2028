// @vitest-environment node
/**
 * Tool MCP esposti dall'app: leggono con il token dell'utente (quindi con RLS),
 * ma non devono dipendere SOLO dall'RLS. Il database finto non emula l'RLS,
 * perciò questi test provano il filtro esplicito sul proprietario.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeDb, installDb, currentDb, tokenFor, type FakeUser } from "./fakeDb";

vi.mock("@supabase/supabase-js", () => ({
  createClient: (_url: string, _key: string, options?: { global?: { headers?: Record<string, string> } }) =>
    currentDb().client({ authHeader: options?.global?.headers?.Authorization }),
}));

import getLesson from "../../lib/mcp/tools/get-lesson";
import getStudyContext from "../../lib/mcp/tools/get-study-context";
import listLessons from "../../lib/mcp/tools/list-lessons";
import listStudyContexts from "../../lib/mcp/tools/list-study-contexts";

type Handler = (input: Record<string, unknown>, ctx: unknown) => Promise<{ isError?: boolean; content: { text: string }[] }>;
const run = (tool: unknown, input: Record<string, unknown>, ctx: unknown) =>
  (tool as { handler: Handler }).handler(input, ctx);

const ctxFor = (user: FakeUser | null) => ({
  isAuthenticated: () => !!user,
  getToken: () => (user ? tokenFor(user) : "token-falso"),
});

let db: FakeDb;
let alice: FakeUser;
let bob: FakeUser;
let aliceCtxId: string;
let aliceLessonId: string;
let bobCtxId: string;

beforeEach(() => {
  process.env.SUPABASE_URL = "https://project.supabase.test";
  process.env.SUPABASE_PUBLISHABLE_KEY = "anon-key-test";
  db = new FakeDb();
  installDb(db);
  alice = db.registerUser({ id: crypto.randomUUID(), email: "alice@example.test" });
  bob = db.registerUser({ id: crypto.randomUUID(), email: "bob@example.test" });
  const [a] = db.seed("study_contexts", [{ user_id: alice.id, file_name: "Alice", content: "SECRET-ALICE-CONTENT", processing_status: "completed" }]);
  const [b] = db.seed("study_contexts", [{ user_id: bob.id, file_name: "Bob", content: "SECRET-BOB-CONTENT", processing_status: "completed" }]);
  // Un percorso demo pubblico di un terzo: l'RLS lo rende leggibile a tutti, ma non è "dell'utente".
  db.seed("study_contexts", [{ user_id: "admin-demo", file_name: "Demo", content: "DEMO", is_demo: true, processing_status: "completed" }]);
  const [l] = db.seed("mini_lessons", [{ user_id: alice.id, context_id: a.id, title: "L", concept: "SECRET-ALICE-CONCEPT", lesson_order: 0 }]);
  aliceCtxId = a.id as string;
  aliceLessonId = l.id as string;
  bobCtxId = b.id as string;
});

describe("tool MCP: l'identità è il token", () => {
  it("get_study_context: Bob non legge il contenuto di Alice", async () => {
    const res = await run(getStudyContext, { id: aliceCtxId, maxChars: 5000 }, ctxFor(bob));
    expect(res.isError).toBe(true);
    expect(JSON.stringify(res)).not.toContain("SECRET-ALICE");
  });

  it("get_lesson: Bob non legge una lezione di Alice", async () => {
    const res = await run(getLesson, { id: aliceLessonId }, ctxFor(bob));
    expect(res.isError).toBe(true);
    expect(JSON.stringify(res)).not.toContain("SECRET-ALICE");
  });

  it("list_lessons: Bob non elenca le lezioni di un percorso di Alice", async () => {
    const res = await run(listLessons, { contextId: aliceCtxId }, ctxFor(bob));
    expect(JSON.parse(res.content[0].text)).toEqual([]);
  });

  it("list_study_contexts: solo i percorsi del chiamante (nemmeno i demo di terzi)", async () => {
    const res = await run(listStudyContexts, { limit: 50 }, ctxFor(bob));
    const ids = (JSON.parse(res.content[0].text) as { id: string }[]).map((c) => c.id);
    expect(ids).toEqual([bobCtxId]);
  });

  it("un token non valido non ottiene nulla, anche se il contesto lo dichiara autenticato", async () => {
    const forged = { isAuthenticated: () => true, getToken: () => "token-falso" };
    for (const [tool, input] of [
      [getStudyContext, { id: aliceCtxId, maxChars: 5000 }],
      [getLesson, { id: aliceLessonId }],
      [listLessons, { contextId: aliceCtxId }],
      [listStudyContexts, { limit: 5 }],
    ] as const) {
      const res = await run(tool, input as Record<string, unknown>, forged);
      expect(res.isError, JSON.stringify(input)).toBe(true);
    }
  });

  it("senza autenticazione ogni tool rifiuta", async () => {
    const res = await run(listStudyContexts, { limit: 5 }, ctxFor(null));
    expect(res.isError).toBe(true);
  });

  it("l'utente legittimo continua a leggere i propri dati", async () => {
    const ctx = await run(getStudyContext, { id: aliceCtxId, maxChars: 5000 }, ctxFor(alice));
    expect(ctx.isError).toBeFalsy();
    expect(ctx.content[0].text).toContain("SECRET-ALICE-CONTENT");
    const lesson = await run(getLesson, { id: aliceLessonId }, ctxFor(alice));
    expect(lesson.content[0].text).toContain("SECRET-ALICE-CONCEPT");
    const lessons = await run(listLessons, { contextId: aliceCtxId }, ctxFor(alice));
    expect(JSON.parse(lessons.content[0].text)).toHaveLength(1);
    const list = await run(listStudyContexts, { limit: 50 }, ctxFor(alice));
    expect((JSON.parse(list.content[0].text) as unknown[]).length).toBe(1);
  });
});
