import { describe, it, expect, afterEach, beforeEach } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { render, cleanup } from "@testing-library/react";
import { renderBold } from "@/components/demo/renderBold";
import { WikiCandidatePicker } from "@/components/upload/WikiCandidatePicker";
import { DEMO_STORAGE_KEY, parseDemoState, readDemoState } from "@/hooks/useDemoHandoff";
import { sanitizeStoredTask } from "@/contexts/FocusContext";
import { parseA11ySettings, readA11ySettings } from "@/contexts/AccessibilityContext";
import { CSP_DIRECTIVES } from "../../vite-csp";

afterEach(cleanup);
beforeEach(() => localStorage.clear());

const ROOT = path.resolve(__dirname, "../..");
const HOSTILE = [
  `<script>window.__pwned=1</script>`,
  `<img src=x onerror="window.__pwned=1">`,
  `**<b>x</b>**`,
  `**<img src=x onerror=window.__pwned=1>**`,
  `"><svg onload=window.__pwned=1>`,
  `**sbilanciato <script>1</script>`,
];

describe("renderBold: grassetto senza HTML", () => {
  it.each(HOSTILE)("%s resta testo", (p) => {
    const { container } = render(<p>{renderBold(p)}</p>);
    expect(container.querySelector("script, img, svg, b, iframe")).toBeNull();
    for (const el of Array.from(container.querySelectorAll("*"))) {
      for (const a of Array.from(el.attributes)) expect(a.name.startsWith("on")).toBe(false);
    }
    expect(container.textContent).toContain("<");
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined();
  });
  it("**x** diventa un solo <strong>, il resto è testo", () => {
    const { container } = render(<p>{renderBold("a **b** c **d**")}</p>);
    expect(container.querySelectorAll("strong")).toHaveLength(2);
    expect(container.textContent).toBe("a b c d");
  });
  it("input non stringa → niente", () => {
    expect(renderBold(undefined)).toEqual([]);
    expect(renderBold({ toString: () => "<b>" })).toEqual([]);
  });
});

describe("lo stato demo in localStorage è validato", () => {
  const good = {
    topic: "Roma", courseTitle: "Storia", completedAt: "2026-12-29T10:00:00Z", completedLessons: 3,
    hexagon: { log_score: 10, mem_score: 20, foc_score: 30, voc_score: 40, ans_score: 50, app_score: 60 },
  };
  it("stato valido → accettato", () => {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(good));
    expect(readDemoState()).toMatchObject({ topic: "Roma", completedLessons: 3 });
  });
  it.each([
    ["non è un oggetto", "ciao"], ["array", [1, 2]], ["null", null],
    ["hexagon mancante", { ...good, hexagon: undefined }],
    ["punteggio non numerico", { ...good, hexagon: { ...good.hexagon, log_score: "99" } }],
    ["punteggio infinito", { ...good, hexagon: { ...good.hexagon, mem_score: Number.POSITIVE_INFINITY } }],
    ["topic non stringa", { ...good, topic: { a: 1 } }],
    ["topic vuoto", { ...good, topic: "\u202E\u0000" }],
  ])("scarta: %s", (_n, value) => {
    expect(parseDemoState(value)).toBeNull();
  });
  it("limita punteggi e lunghezze, ignora campi extra e __proto__", () => {
    const state = parseDemoState({
      ...good, topic: "x".repeat(900), extra: "<script>", completedLessons: 1e9,
      hexagon: { ...good.hexagon, log_score: 500, mem_score: -5 },
    })!;
    expect(state.topic).toHaveLength(200);
    expect(state.hexagon.log_score).toBe(100);
    expect(state.hexagon.mem_score).toBe(0);
    expect(state.completedLessons).toBe(1000);
    expect("extra" in state).toBe(false);
    const polluted = JSON.parse(`{"__proto__":{"polluted":true},"topic":"a","completedAt":"x","hexagon":${JSON.stringify(good.hexagon)}}`);
    expect(parseDemoState(polluted)).not.toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
  it("JSON rotto o enorme → null", () => {
    localStorage.setItem(DEMO_STORAGE_KEY, "{non json");
    expect(readDemoState()).toBeNull();
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify({ ...good, topic: "x".repeat(30000) }));
    expect(readDemoState()).toBeNull();
  });
});

describe("task del Focus in localStorage: solo campi noti e limitati", () => {
  it("scarta campi extra, tipi sbagliati e valori fuori scala", () => {
    const hostile = {
      label: "<img src=x onerror=1>" + "x".repeat(500), subject: { a: 1 }, eventId: "e1", __proto__: { polluted: 1 },
      estimatedDuration: Number.POSITIVE_INFINITY, durationMinutes: 25, sourceType: "<script>", lessonFrom: "1", lessonTo: 4,
      isBreak: "yes", extra: "<script>alert(1)</script>",
    } as never;
    const out = sanitizeStoredTask(hostile);
    expect(out.label.length).toBe(200);
    expect(out.subject).toBeUndefined();
    expect(out.eventId).toBe("e1");
    expect(out.estimatedDuration).toBeUndefined();
    expect(out.durationMinutes).toBe(25);
    expect(out.sourceType).toBeUndefined();
    expect(out.lessonFrom).toBeUndefined();
    expect(out.lessonTo).toBe(4);
    expect(out.isBreak).toBeUndefined();
    expect("extra" in out).toBe(false);
  });
});

describe("WikiCandidatePicker: miniature dalla risposta API", () => {
  const base = { title: "Roma", description: "Capitale" };
  it.each(["javascript:window.__pwned=1", "https://evil.test/t.png?d=segreto", "data:text/html;base64,AAAA", "http://upload.wikimedia.org/a.png"])(
    "thumb ostile %s → nessun <img>", (thumb) => {
      const { container } = render(
        <WikiCandidatePicker candidates={[{ ...base, thumb }]} pickingTitle={null} disabled={false} onPick={() => {}} onManualAI={() => {}} />,
      );
      expect(container.querySelector("img")).toBeNull();
    },
  );
  it("thumb Wikimedia https → mostrata senza referrer", () => {
    const { container } = render(
      <WikiCandidatePicker candidates={[{ ...base, thumb: "https://upload.wikimedia.org/a.png" }]} pickingTitle={null} disabled={false} onPick={() => {}} onManualAI={() => {}} />,
    );
    const img = container.querySelector("img")!;
    expect(img.getAttribute("src")).toBe("https://upload.wikimedia.org/a.png");
    expect(img.getAttribute("referrerpolicy")).toBe("no-referrer");
  });
});

function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) { if (!["test", "visual-preview"].includes(n)) walk(p, out); }
    else if (/\.(tsx?|jsx?)$/.test(n)) out.push(p);
  }
  return out;
}
const files = walk(path.join(ROOT, "src"));
const read = (f: string) => readFileSync(f, "utf8");
const rel = (f: string) => path.relative(ROOT, f);

describe("impostazioni di accessibilità in localStorage: valori ammessi, mai nel nome di classe grezzi", () => {
  it.each(["x y", "<img src=x onerror=1>", "lg\"; }", "", 5, null, { a: 1 }])("textScale ostile %j → default", (v) => {
    expect(parseA11ySettings({ textScale: v }).textScale).toBe("normal");
    localStorage.setItem("erga-a11y", JSON.stringify({ textScale: v, highContrast: "yes" }));
    const s = readA11ySettings();
    expect(s.textScale).toBe("normal");
    expect(s.highContrast).toBe(false);
    expect(() => document.documentElement.classList.add(`text-scale-${s.textScale}`)).not.toThrow();
  });
  it("valori validi e JSON non oggetto", () => {
    expect(parseA11ySettings({ textScale: "xl", highContrast: true, extra: "<b>" })).toEqual({ textScale: "xl", highContrast: true, reduceMotion: false, ttsEnabled: true });
    for (const v of [null, [], "str", 3]) expect(parseA11ySettings(v).textScale).toBe("normal");
  });
});

describe("guardie sul sorgente: sink del DOM", () => {
  it("nessun sink HTML grezzo nel client", () => {
    const re = /\.(innerHTML|outerHTML)\s*[+]?=|insertAdjacentHTML|document\.write(ln)?\(|createContextualFragment|new DOMParser|\.srcdoc\s*=|\bsrcDoc=|\bsrcdoc=/;
    expect(files.filter((f) => re.test(read(f))).map(rel)).toEqual([]);
  });
  it("dangerouslySetInnerHTML solo in ui/chart.tsx", () => {
    expect(files.filter((f) => read(f).includes("dangerouslySetInnerHTML")).map(rel)).toEqual(["src/components/ui/chart.tsx"]);
  });
  it("ogni listener 'message' controlla l'origine", () => {
    const listeners = files.filter((f) => /addEventListener\(\s*['"]message['"]/.test(read(f)));
    expect(listeners.map(rel)).toEqual(["src/integrations/supabase/previewAuthStorage.ts"]);
    const s = read(listeners[0]);
    expect(s).toMatch(/editorOrigins\.includes\(e\.origin\)/);
    expect(s).toMatch(/readBrokerReply\(e\.data, requestId\)/);
  });
  it("nessuna postMessage con targetOrigin '*' e nessun onmessage fuori dal Worker", () => {
    for (const f of files) {
      const s = read(f);
      expect(/postMessage\([^)]*,\s*['"]\*['"]\s*\)/.test(s), rel(f)).toBe(false);
    }
    const onm = files.filter((f) => /\bwindow\.onmessage\b|\bonmessage\s*=/.test(read(f)) && !f.endsWith("CodeRunnerWidget.tsx"));
    expect(onm.map(rel)).toEqual([]);
  });
  it("script inseriti dinamicamente: solo paddle.ts, host fisso", () => {
    const hits = files.filter((f) => /createElement\(\s*["']script["']/.test(read(f)));
    expect(hits.map(rel)).toEqual(["src/lib/paddle.ts"]);
    expect(read(hits[0])).toContain('script.src = "https://cdn.paddle.com/');
  });
  it("paddle: finché la CSP non lo ammette, il checkout è spento (PAYMENTS_ENABLED=false)", () => {
    const allowsPaddle = Object.values(CSP_DIRECTIVES).some((v) => v.some((x) => x.includes("paddle.com")));
    const enabled = /PAYMENTS_ENABLED\s*=\s*true/.test(read(path.join(ROOT, "src/lib/paymentsAvailability.ts")));
    expect(!enabled || allowsPaddle, "riattivando i pagamenti aggiungere cdn.paddle.com alla CSP (vite-csp.ts + public/_headers)").toBe(true);
  });
  it("eval / new Function solo nel widget del codice", () => {
    const hits = files.filter((f) => /\beval\(|new Function\(|importScripts\(/.test(read(f)) && !f.endsWith("CodeRunnerWidget.tsx"));
    expect(hits.map(rel)).toEqual([]);
  });
  it("ogni JSON.parse su storage passa da una validazione dichiarata", () => {
    const need = [
      ["src/hooks/useDemoHandoff.ts", /parseDemoState\(JSON\.parse/],
      ["src/contexts/FocusContext.tsx", /sanitizeStoredTask\(/],
    ] as const;
    for (const [f, re] of need) expect(re.test(read(path.join(ROOT, f))), f).toBe(true);
    expect(read(path.join(ROOT, "src/hooks/useDemoHandoff.ts"))).not.toMatch(/JSON\.parse\(raw\) as DemoState/);
  });
  it("<img src> da dati: WikiCandidatePicker usa safeImageSrc", () => {
    expect(read(path.join(ROOT, "src/components/upload/WikiCandidatePicker.tsx"))).toContain("safeImageSrc(c.thumb)");
  });
});
