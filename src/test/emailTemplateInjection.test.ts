// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import * as React from "react";
import { beforeAll, describe, expect, it } from "vitest";
import { renderAsync } from "./authz/stubs/reactEmail";
import { mailtoHref, pickOwn, safeTemplateText, sanitizeTemplateData } from "../../supabase/functions/_shared/emailSafe.ts";

// I template sono codice Deno (import `npm:`): si caricano via glob, risolti dagli alias di vitest.
const loaders = import.meta.glob("../../supabase/functions/_shared/**/*.tsx");
async function load<T>(suffix: string): Promise<T> {
  const key = Object.keys(loaders).find((k) => k.endsWith(suffix));
  if (!key) throw new Error(`template mancante: ${suffix}`);
  return (await loaders[key]()) as T;
}
type Comp = React.ComponentType<Record<string, unknown>>;
let welcome: { component: Comp };
let SignupEmail: Comp;
let EmailChangeEmail: Comp;
beforeAll(async () => {
  welcome = (await load<{ template: { component: Comp } }>("transactional-email-templates/welcome.tsx")).template;
  SignupEmail = (await load<{ SignupEmail: Comp }>("email-templates/signup.tsx")).SignupEmail;
  EmailChangeEmail = (await load<{ EmailChangeEmail: Comp }>("email-templates/email-change.tsx")).EmailChangeEmail;
});

/** Sintassi di template/espressione di motori diversi, più markup attivo. */
const HOSTILE = [
  "{{7*7}}",
  "${7*7}",
  "<%= 7*7 %>",
  "#{7*7}",
  "{% raw %}{{ 7*7 }}{% endraw %}",
  "{{constructor.constructor('return process')()}}",
  "<script>alert(1)</script>",
  '"><img src=x onerror=alert(1)>',
];

const render = (el: React.ReactElement) => renderAsync(el);

describe("template lato server: la sintassi dell'utente resta testo", () => {
  it.each(HOSTILE)("welcome: il nome %s non viene valutato né interpretato come HTML", async (payload) => {
    const html = await render(React.createElement(welcome.component, { name: payload }));
    expect(html).not.toContain("<script");
    expect(html).not.toMatch(/<img[^>]*onerror/i);
    expect(html).not.toMatch(/Ciao 49/);
    // Il testo compare, ma solo nella forma escapata (o letterale se non ha caratteri HTML).
    const escaped = payload.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
    expect(html).toContain(escaped.slice(0, 120));
  });

  it("i delimitatori restano letterali: {{7*7}} non diventa 49", async () => {
    const html = await render(React.createElement(welcome.component, { name: "{{7*7}} ${7*7} <%= 7*7 %>" }));
    expect(html).toContain("Ciao {{7*7}} ${7*7} &lt;%= 7*7 %&gt;,");
    expect(html).not.toContain("49");
  });

  it.each(HOSTILE)("signup / email-change: l'indirizzo %s resta testo e non rompe l'href", async (payload) => {
    const signup = await render(
      React.createElement(SignupEmail, { siteName: "Erga", siteUrl: "https://erga.test", recipient: payload, confirmationUrl: "https://erga.test/c" }),
    );
    const change = await render(
      React.createElement(EmailChangeEmail, { siteName: "Erga", oldEmail: payload, email: payload, newEmail: payload, confirmationUrl: "https://erga.test/c" }),
    );
    for (const html of [signup, change]) {
      expect(html).not.toContain("<script");
      expect(html).not.toMatch(/<img[^>]*onerror/i);
      expect(html).not.toContain(">49<");
      for (const href of html.match(/href="mailto:[^"]*"/g) ?? []) {
        expect(href).not.toMatch(/[<>' ]/);
      }
    }
  });
});

describe("emailSafe", () => {
  it("sanitizeTemplateData tiene solo primitivi con chiave propria", () => {
    const polluted = JSON.parse('{"name":"Ada","__proto__":{"x":1},"obj":{"a":1},"arr":[1],"n":2,"b":true}');
    const out = sanitizeTemplateData(polluted);
    expect(out).toEqual({ name: "Ada", n: 2, b: true });
    expect(Object.getPrototypeOf(out)).toBe(Object.prototype);
    expect(sanitizeTemplateData(null)).toEqual({});
    expect(sanitizeTemplateData(["a"])).toEqual({});
    expect(sanitizeTemplateData({ f: () => 1, s: Symbol("x") })).toEqual({});
  });

  it("safeTemplateText accetta solo stringhe, senza controlli e con limite", () => {
    expect(safeTemplateText({ toString: () => "x" })).toBeUndefined();
    expect(safeTemplateText(["a"])).toBeUndefined();
    expect(safeTemplateText("  Ada\u0000\n  ")).toBe("Ada");
    expect(safeTemplateText("x".repeat(500), 10)).toHaveLength(10);
    expect(safeTemplateText("   ")).toBeUndefined();
  });

  it("pickOwn non risolve chiavi ereditate come template", () => {
    const map = { welcome: 1 };
    expect(pickOwn(map, "welcome")).toBe(1);
    for (const key of ["constructor", "__proto__", "toString", "hasOwnProperty", 5, null, { a: 1 }]) {
      expect(pickOwn(map, key)).toBeUndefined();
    }
  });

  it("mailtoHref codifica ciò che cambierebbe il link", () => {
    expect(mailtoHref("a@b.it")).toBe("mailto:a@b.it");
    const href = mailtoHref('a@b.it?cc=x@y.z&body="><script>');
    expect(href.slice("mailto:".length)).not.toMatch(/[?&"<> ]/);
    expect(href.startsWith("mailto:a@b.it%3F")).toBe(true);
    expect(mailtoHref({})).toBe("mailto:");
  });
});

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(full);
  }
  return out;
}

describe("guardie sul sorgente delle Edge Function", () => {
  const root = path.resolve(__dirname, "../../supabase/functions");
  const files = walk(root).map((f) => ({ f: path.relative(root, f), src: readFileSync(f, "utf8") }));

  it("nessun helper di valutazione né motore di template a stringhe", () => {
    const banned = [
      /\beval\s*\(/,
      /new\s+Function\s*\(/,
      /dangerouslySetInnerHTML/,
      /\b(handlebars|mustache|nunjucks|ejs|pug|lodash\.template|_\.template|eta)\b['"/]/i,
      /\.replace\(\s*\/\\?\{\\?\{/,
      /\bvm\.(runIn|Script)/,
    ];
    const hits = files.flatMap(({ f, src }) => banned.filter((re) => re.test(src)).map((re) => `${f}: ${re}`));
    expect(hits).toEqual([]);
  });

  it("renderAsync riceve solo elementi creati da componenti registrati, mai testo dell'utente", () => {
    for (const { f, src } of files.filter(({ src }) => src.includes("renderAsync("))) {
      const calls = src.match(/renderAsync\(\s*([^)]*)/g) ?? [];
      for (const call of calls) expect(call, f).toMatch(/renderAsync\(\s*(React\.createElement|element)/);
    }
  });

  it("i template si scelgono solo con lookup su chiavi proprie", () => {
    const sendEmail = files.find((x) => x.f.endsWith("transactional-email-templates/send-email.ts"))!.src;
    const hook = files.find((x) => x.f === "auth-email-hook/index.ts")!.src;
    expect(sendEmail).toContain("pickOwn(TEMPLATES, templateName)");
    expect(sendEmail).toContain("sanitizeTemplateData(options.templateData)");
    expect(hook).toContain("pickOwn(EMAIL_TEMPLATES, type)");
    expect(hook).not.toMatch(/Unknown email type: \$\{/);
  });
});
