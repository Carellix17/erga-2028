import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { render, screen, waitFor, fireEvent, cleanup, act } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useSearchParams } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { displayText, errorMessage, safeCanonicalPath } from "@/lib/safeText";

const { signUp, getSession, oauth } = vi.hoisted(() => ({
  signUp: vi.fn(),
  getSession: vi.fn(),
  oauth: { getAuthorizationDetails: vi.fn(), approveAuthorization: vi.fn(), denyAuthorization: vi.fn() },
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { signUp, getSession, oauth, signInWithOAuth: vi.fn(), onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })) },
    functions: { invoke: vi.fn().mockResolvedValue({ data: { breached: false }, error: null }) },
  },
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ isAuthenticated: false, isLoading: false }) }));

import NotFound from "@/pages/NotFound";
import Registrati from "@/pages/Registrati";
import OAuthConsent from "@/pages/OAuthConsent";
import { Toaster } from "@/components/ui/toaster";
import { toast } from "@/hooks/use-toast";
import { useAppTab } from "@/hooks/useAppTab";

const ROOT = path.resolve(__dirname, "../..");

/** Stringhe che, se riflesse come HTML, sarebbero eseguibili o cambierebbero la pagina. */
const PAYLOADS = [
  `<script>window.__pwned=1</script>`,
  `"><img src=x onerror="window.__pwned=1">`,
  `</title><script>window.__pwned=1</script>`,
  `javascript:window.__pwned=1`,
  `'><svg onload=window.__pwned=1>`,
  `%3Cscript%3Ewindow.__pwned=1%3C/script%3E`,
  `{{7*7}} \${7*7} <%= 7*7 %>`,
  `<1>x</1><iframe src="javascript:1"></iframe>`,
];

function assertInert(root: ParentNode = document) {
  expect(root.querySelector("script:not([type='application/ld+json']), iframe, object, embed, svg[onload]")).toBeNull();
  for (const el of Array.from(root.querySelectorAll("*"))) {
    for (const a of Array.from(el.attributes)) {
      expect(a.name.toLowerCase().startsWith("on"), `${el.tagName}[${a.name}]`).toBe(false);
      if (["href", "src", "action"].includes(a.name)) expect(a.value.replace(/\s/g, "")).not.toMatch(/^javascript:/i);
    }
  }
  expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined();
}

beforeEach(() => {
  signUp.mockReset().mockResolvedValue({ error: null });
  getSession.mockReset().mockResolvedValue({ data: { session: { access_token: "t" } } });
  Object.values(oauth).forEach((f) => f.mockReset());
});
afterEach(cleanup);

describe("helper di output", () => {
  it("displayText: tronca e toglie caratteri di controllo/bidi, non tocca il markup (lo escapa React)", () => {
    expect(displayText("a\u202Eb\u0000c\u200bd", 50)).toBe("abcd");
    expect(displayText("x".repeat(500), 10)).toHaveLength(10);
    expect(displayText({ toString: () => "<b>" }, 10)).toBe("");
    expect(displayText("<b>ciao</b>", 50)).toBe("<b>ciao</b>");
  });
  it("errorMessage: fallback se non c'è un messaggio utile", () => {
    expect(errorMessage(new Error("boom"), "fb")).toBe("boom");
    expect(errorMessage(new Error(""), "fb")).toBe("fb");
    expect(errorMessage({ message: "x" }, "fb")).toBe("fb");
    expect(errorMessage(new Error("y".repeat(900)), "fb", 100)).toHaveLength(100);
  });
  it.each(PAYLOADS)("safeCanonicalPath neutralizza %s", (p) => {
    expect(safeCanonicalPath(`/${p}`)).toBe("/");
    expect(safeCanonicalPath(p)).toBe("/");
  });
  it("safeCanonicalPath conserva i path normali e rifiuta //, .. e path lunghi", () => {
    expect(safeCanonicalPath("/app/impostazioni")).toBe("/app/impostazioni");
    for (const bad of ["//evil.test", "/a/../b", "/" + "a".repeat(250), "/a b", "/a?x=1", "/a#x", null]) expect(safeCanonicalPath(bad)).toBe("/");
  });
});

describe("NotFound: il path richiesto è riflesso solo come attributo sicuro", () => {
  it.each(PAYLOADS)("path ostile %s", async (p) => {
    const url = `/${encodeURIComponent(p)}?q=${encodeURIComponent(p)}#${encodeURIComponent(p)}`;
    render(
      <HelmetProvider>
        <MemoryRouter initialEntries={[url]}>
          <Routes><Route path="*" element={<NotFound />} /></Routes>
        </MemoryRouter>
      </HelmetProvider>,
    );
    await waitFor(() => expect(document.head.querySelector('link[rel="canonical"]')).not.toBeNull());
    const canonical = document.head.querySelector('link[rel="canonical"]')!.getAttribute("href")!;
    expect(canonical).toBe("https://erga-learning.app/");
    expect(document.head.querySelector('meta[property="og:url"]')!.getAttribute("content")).toBe("https://erga-learning.app/");
    expect(document.head.innerHTML).not.toContain("onerror");
    expect(document.body.innerHTML).not.toContain(p);
    assertInert();
  });
});

describe("Registrati: l'email digitata resta testo", () => {
  it.each(PAYLOADS)("email ostile %s", async (p) => {
    const { container } = render(
      <HelmetProvider>
        <MemoryRouter initialEntries={[`/registrati?next=${encodeURIComponent(p)}`]}><Registrati /></MemoryRouter>
      </HelmetProvider>,
    );
    const [email, pw, confirm] = Array.from(container.querySelectorAll("input"));
    fireEvent.change(email, { target: { value: p } });
    fireEvent.change(pw, { target: { value: "Password-lunga-1!" } });
    fireEvent.change(confirm, { target: { value: "Password-lunga-1!" } });
    await act(async () => { fireEvent.submit(container.querySelector("form")!); });
    await waitFor(() => expect(signUp).toHaveBeenCalled());
    await waitFor(() => expect(container.querySelector("strong")).not.toBeNull());
    assertInert(container);
    // Un solo <strong> (quello del template), mai tag generati dall'input.
    expect(container.querySelectorAll("strong")).toHaveLength(1);
    expect(container.querySelector("strong")!.textContent).toBe(displayText(p.trim(), 254));
  });

  it("l'errore del server compare come testo nel toast, non come markup", async () => {
    signUp.mockResolvedValue({ error: { message: `<img src=x onerror=window.__pwned=1> ${"x".repeat(600)}` } });
    const { container } = render(
      <HelmetProvider><MemoryRouter><Registrati /><Toaster /></MemoryRouter></HelmetProvider>,
    );
    const [email, pw, confirm] = Array.from(container.querySelectorAll("input"));
    fireEvent.change(email, { target: { value: "a@b.it" } });
    fireEvent.change(pw, { target: { value: "Password-lunga-1!" } });
    fireEvent.change(confirm, { target: { value: "Password-lunga-1!" } });
    await act(async () => { fireEvent.submit(container.querySelector("form")!); });
    await waitFor(() => expect(document.body.textContent).toContain("<img src=x"));
    expect(document.body.querySelector("img[src='x']")).toBeNull();
    assertInert();
  });
});

describe("OAuthConsent: nome del client, errori e redirect", () => {
  function mount(search = "?authorization_id=abc") {
    return render(
      <HelmetProvider><MemoryRouter initialEntries={[`/consent${search}`]}><OAuthConsent /></MemoryRouter></HelmetProvider>,
    );
  }
  it.each(PAYLOADS)("client.name ostile %s", async (p) => {
    oauth.getAuthorizationDetails.mockResolvedValue({ data: { client: { name: p + "\u202E" + "z".repeat(200) } }, error: null });
    const { container } = mount();
    await waitFor(() => expect(container.querySelector("h1")?.textContent).toContain("Collega"));
    const h1 = container.querySelector("h1")!;
    expect(h1.children).toHaveLength(0); // niente elementi figli: tutto testo
    expect(h1.textContent!.length).toBeLessThan(120);
    expect(h1.textContent).not.toMatch(/[\u202E]/);
    assertInert(container);
  });
  it.each(PAYLOADS)("messaggio d'errore ostile %s", async (p) => {
    oauth.getAuthorizationDetails.mockResolvedValue({ data: null, error: { message: p } });
    const { container } = mount();
    await waitFor(() => expect(container.textContent).toContain("Autorizzazione non disponibile"));
    expect(container.querySelector("p")!.children).toHaveLength(0);
    assertInert(container);
  });
  it("errore lungo con bidi/controlli: troncato e ripulito", async () => {
    oauth.getAuthorizationDetails.mockResolvedValue({ data: null, error: { message: "\u202E<script>alert(1)</script>\u0000" + "x".repeat(2000) } });
    const { container } = mount();
    await waitFor(() => expect(container.textContent).toContain("Autorizzazione non disponibile"));
    const text = container.querySelector("p")!.textContent!;
    expect(text.length).toBeLessThanOrEqual(300);
    // eslint-disable-next-line no-control-regex
    expect(text).not.toMatch(/[\u202E\u0000]/);
    assertInert(container);
  });
  it("authorization_id ostile arriva all'API come stringa, mai nel DOM", async () => {
    oauth.getAuthorizationDetails.mockResolvedValue({ data: null, error: { message: "no" } });
    const p = PAYLOADS[1];
    const { container } = mount(`?authorization_id=${encodeURIComponent(p)}`);
    await waitFor(() => expect(oauth.getAuthorizationDetails).toHaveBeenCalledWith(p));
    expect(container.innerHTML).not.toContain("onerror");
  });
  it("un redirect javascript: del server non viene seguito", async () => {
    const hrefSet = vi.fn();
    const original = window.location;
    Object.defineProperty(window, "location", { configurable: true, value: { ...original, pathname: "/consent", search: "", set href(v: string) { hrefSet(v); } } });
    oauth.getAuthorizationDetails.mockResolvedValue({ data: { redirect_url: "javascript:window.__pwned=1" }, error: null });
    mount();
    await waitFor(() => expect(oauth.getAuthorizationDetails).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 20));
    expect(hrefSet).not.toHaveBeenCalled();
    Object.defineProperty(window, "location", { configurable: true, value: original });
  });
});

describe("toast: titolo e descrizione ostili restano testo", () => {
  it.each(PAYLOADS)("%s", async (p) => {
    render(<Toaster />);
    act(() => { toast({ title: p, description: p }); });
    await waitFor(() => expect(document.body.textContent).toContain(p));
    expect(document.body.querySelector("img[src='x'], iframe")).toBeNull();
    assertInert();
  });
});

describe("parametri URL che guidano la UI (allowlist)", () => {
  function Probe() {
    const { activeTab } = useAppTab();
    const [sp] = useSearchParams();
    return <p data-testid="tab">{activeTab}|{sp.get("tab") === null ? "-" : "set"}</p>;
  }
  it.each(PAYLOADS)("tab ostile %s → home", async (p) => {
    render(<MemoryRouter initialEntries={[`/app?tab=${encodeURIComponent(p)}`]}><Probe /></MemoryRouter>);
    expect(screen.getByTestId("tab").textContent).toMatch(/^home\|/);
    assertInert();
  });
});

describe("guardie sul sorgente: nessun dato di richiesta verso HTML grezzo", () => {
  function walk(dir: string, out: string[] = []) {
    for (const n of readdirSync(dir)) {
      const p = path.join(dir, n);
      if (statSync(p).isDirectory()) { if (!["test", "visual-preview"].includes(n)) walk(p, out); }
      else if (/\.(tsx?|jsx?)$/.test(n)) out.push(p);
    }
    return out;
  }
  const files = walk(path.join(ROOT, "src"));
  const read = (f: string) => readFileSync(f, "utf8");

  it("location.search/hash/href e searchParams non si avvicinano a innerHTML/document.write/dangerouslySetInnerHTML", () => {
    const sinkRe = /dangerouslySetInnerHTML|\.innerHTML|document\.write|insertAdjacentHTML/;
    const srcRe = /location\.(search|hash|href)|searchParams|useSearchParams|URLSearchParams|document\.referrer|location\.state/;
    const both = files.filter((f) => sinkRe.test(read(f)) && srcRe.test(read(f))).map((f) => path.relative(ROOT, f));
    expect(both).toEqual([]);
  });
  it("nessun window.open / location.assign / location.replace con valori non validati", () => {
    const offenders = files.filter((f) => /window\.open\(|location\.(assign|replace)\(/.test(read(f)) && !/safeLinkHref\(/.test(read(f))).map((f) => path.relative(ROOT, f));
    expect(offenders).toEqual([]);
  });
  it("ogni assegnazione a location.href da dati passa da un validatore", () => {
    for (const f of files) {
      for (const line of read(f).split("\n")) {
        const m = line.match(/window\.location\.href\s*=\s*(.+);/);
        if (!m) continue;
        const rhs = m[1];
        const ok = /^["'`]\/login\?next=/.test(rhs) || /^(immediate|target)$/.test(rhs.trim()) || /^\/\//.test(rhs);
        expect(ok, `${path.relative(ROOT, f)}: ${line.trim()}`).toBe(true);
      }
    }
  });
  it("<Trans> con valori di form usa escapeValue:true + shouldUnescape", () => {
    const f = read(path.join(ROOT, "src/pages/Registrati.tsx"));
    expect(f).toContain("escapeValue: true");
    expect(f).toContain("shouldUnescape");
  });
  it("nessun .message grezzo verso toast/setError (anche (e as Error)?.message)", () => {
    const offenders = files
      .filter((f) => /(description:|setError\(|setErrorMsg\()[^\n]*\.message\b/.test(read(f).split("\n").filter((l) => !/errorMessage\(|displayText\(/.test(l)).join("\n")))
      .map((f) => path.relative(ROOT, f));
    expect(offenders).toEqual([]);
  });
  it("i messaggi d'errore nei toast non sono più grezzi (error.message diretto in description)", () => {
    const offenders = files.filter((f) => /description:\s*(error|err|e)\.message\s*[,}]/.test(read(f))).map((f) => path.relative(ROOT, f));
    expect(offenders).toEqual([]);
  });
});
