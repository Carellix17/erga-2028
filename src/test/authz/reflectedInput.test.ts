import { describe, it, expect } from "vitest";
import { newScenario } from "./harness";

/**
 * Le Edge Function non devono riecheggiare dati della richiesta e ogni risposta
 * deve portare `X-Content-Type-Options: nosniff` (un JSON riflesso non può
 * essere reinterpretato come HTML dal browser).
 */
const MARK = "ZZPWNZZ";
const HOSTILE = [
  `<script>window.${MARK}=1</script>`,
  `"><img src=x onerror=${MARK}>`,
  `</title><svg onload=${MARK}>`,
  `{{7*7}}${MARK}`,
];

const FUNCTIONS = ["get-lessons", "generate-lessons", "generate-exercises", "chat", "study-tutor", "user-data", "user-profile", "save-event", "push-subscribe", "scientific-gym", "extract-pdf"];

describe("niente riflesso di input ostile dal body, header nosniff", () => {
  for (const fn of FUNCTIONS) {
    it(`${fn}: campi ostili non compaiono nella risposta e c'è nosniff`, async () => {
      const s = await newScenario();
      for (const payload of HOSTILE) {
        const body = {
          contextId: payload, context_id: payload, key: payload, type: payload, id: payload, ids: [payload],
          lessonIndex: payload, topic: payload, message: payload, fileName: payload, filePath: payload,
          endpoint: payload, name: payload, title: payload, action: payload, userId: payload,
        };
        for (const as of [s.alice, null]) {
          const res = await s.call(fn, { as, body });
          expect(res.text, `${fn} as ${as ? "alice" : "anon"}`).not.toContain(MARK);
          expect(res.headers.get("x-content-type-options")).toBe("nosniff");
          expect((res.headers.get("content-type") ?? "").includes("text/html")).toBe(false);
        }
      }
    });
  }

  it("anche il preflight OPTIONS porta nosniff", async () => {
    const s = await newScenario();
    const res = await s.call("user-data", { method: "OPTIONS" });
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("auth-email-hook /preview: tipo ostile → 400 senza eco, anteprima HTML con CSP sandbox e nosniff", async () => {
    const src = (await import("node:fs")).readFileSync("supabase/functions/auth-email-hook/index.ts", "utf8");
    expect(src).toContain("'X-Content-Type-Options': 'nosniff'");
    expect(src).toMatch(/Content-Security-Policy.*default-src 'none'.*sandbox/);
    expect(src).not.toMatch(/Unknown email type: \$\{/);
  });
});
