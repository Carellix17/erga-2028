import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { dehydrate, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FullscreenLessonGate } from "@/components/studio/FullscreenLesson";
import { fetchLessonFull, retryLessonQuery } from "@/hooks/useLessons";
import { shouldPersistLessonQuery } from "@/lib/lessonQueryPersistence";
import { EdgeFetchError } from "@/lib/edgeFetch";
import i18n from "@/i18n";

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ currentUser: "student-1" }) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: vi.fn(async () => ({ data: { session: { access_token: "test-token" } } })) } },
}));

const denied = "Not authorized";
const clients: QueryClient[] = [];

function openLesson(order = 5) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: 2, throwOnError: true, retryDelay: 0 } } });
  clients.push(client);
  const onClose = vi.fn();
  render(<QueryClientProvider client={client}><FullscreenLessonGate
    meta={{ id: "lesson-6", title: "Legami chimici", lesson_order: order, is_generated: true }}
    contextId="course-1" lessonNumber={order + 1} totalLessons={10}
    onClose={onClose} onComplete={vi.fn()} isLastLesson={false}
  /></QueryClientProvider>);
  return { onClose };
}

beforeEach(async () => { await i18n.changeLanguage("it"); });
afterEach(() => { cleanup(); clients.splice(0).forEach(client => client.clear()); vi.restoreAllMocks(); });

describe("lesson access", () => {
  it("opens a lesson with lesson_order >= 5 normally for a Free user (no plan limit)", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      const body = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ lesson: { id: `lesson-${body.lessonIndex}`, lesson_order: body.lessonIndex, title: "Legami chimici", is_generated: true, concept: "c", explanation: "e", example: null, exercises: [] } }), { status: 200 });
    });
    for (const index of [4, 5, 9]) {
      expect(await fetchLessonFull("student-1", "course-1", index)).toMatchObject({ lesson_order: index });
    }
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("shows only the opening state (no lock, no plan link) while a lesson with lesson_order >= 5 loads", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockImplementation(() => new Promise<Response>(() => {}));
    openLesson(5);
    await screen.findByText("Apro la lezione…");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(JSON.parse(String(fetch.mock.calls[0][1]?.body))).toMatchObject({ action: "getLesson", lessonIndex: 5 });
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByText(/Pro|Free/)).not.toBeInTheDocument();
  });

  it("does not repeat client access errors (4xx) but retries a network blip once", () => {
    expect(retryLessonQuery(0, new EdgeFetchError(denied, 402))).toBe(false);
    expect(retryLessonQuery(0, new EdgeFetchError("Not authorized", 403))).toBe(false);
    expect(retryLessonQuery(0, new EdgeFetchError("Not found", 404))).toBe(false);
    expect(retryLessonQuery(0, new Error("offline"))).toBe(true);
    expect(retryLessonQuery(1, new Error("offline"))).toBe(false);
  });

  it("never serializes an in-flight or failed lesson request", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    clients.push(client);
    const savedKey = ["lessons", "student-1", "list", "course-1"];
    const pendingKey = ["lessons", "student-1", "one", "course-1", 5];
    client.setQueryData(savedKey, { lessons: [], currentIndex: 0 });
    client.setQueryData(["unrelated"], "not persisted");
    let reject: ((error: Error) => void) | undefined;
    const request = client.fetchQuery({ queryKey: pendingKey, queryFn: () => new Promise((_resolve, fail) => { reject = fail; }) }).catch(() => undefined);
    const before = dehydrate(client, { shouldDehydrateQuery: shouldPersistLessonQuery });
    expect(before.queries.map(query => query.queryKey)).toEqual([savedKey]);
    if (!reject) throw new Error("Request did not start");
    reject(new EdgeFetchError(denied, 402));
    await request;
    const after = dehydrate(client, { shouldDehydrateQuery: shouldPersistLessonQuery });
    expect(after.queries.map(query => query.queryKey)).toEqual([savedKey]);
    expect(client.getQueryState(pendingKey)?.status).toBe("error");
  });

  it("keeps a manual retry available for other loading failures", async () => {
    const fetch = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ error: "Unavailable" }), { status: 404 }));
    const { onClose } = openLesson(0);
    fireEvent.click(await screen.findByRole("button", { name: "Riprova" }));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole("button", { name: "Torna al percorso" }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});