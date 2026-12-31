/**
 * Igiene dei token di sessione (audit 2026-12-31): creazione/refresh/revoca li
 * gestisce Supabase Auth; qui si bloccano le regressioni che il codice
 * dell'app potrebbe introdurre: token negli URL, nei log, in cookie o in
 * storage scritto a mano, decodifica manuale del JWT nelle Edge Function,
 * trasporto non cifrato.
 * @vitest-environment node
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");
const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

function files(dir: string, skip: RegExp[] = []): string[] {
  const out: string[] = [];
  for (const name of fs.readdirSync(path.join(root, dir))) {
    const rel = `${dir}/${name}`;
    if (fs.statSync(path.join(root, rel)).isDirectory()) out.push(...files(rel, skip));
    else if (/\.(ts|tsx)$/.test(name) && !skip.some((r) => r.test(rel))) out.push(rel);
  }
  return out;
}

const appSources = files("src", [/^src\/test\//, /^src\/visual-preview\//, /^src\/integrations\//]);
const fnSources = files("supabase/functions", [/_test\.ts$/, /\.test\.ts$/]);

describe("token di sessione: mai negli URL", () => {
  it("nessun URL costruito con access_token / refresh_token / token in query o hash", () => {
    const bad = /[?&#](access_token|refresh_token|id_token|jwt|session_token)=|[?&]token=\$\{/;
    const hits = [...appSources, ...fnSources].filter((f) => bad.test(read(f)));
    expect(hits).toEqual([]);
  });

  it("il codice monouso del reset password viene tolto dall'indirizzo dopo lo scambio", () => {
    const src = read("src/pages/ChangePassword.tsx");
    expect(src).toMatch(/exchangeCodeForSession\(code\)[\s\S]*setSearchParams\(\{\}, \{ replace: true \}\)/);
  });

  it("la pagina di callback OAuth ripulisce l'hash con i token prima di navigare", () => {
    const src = read("src/pages/AuthCallback.tsx");
    expect(src).toMatch(/history\.replaceState\(\{\}, "", cleanPath\)/);
    expect(src).toMatch(/cleanPath = window\.location\.pathname \+ window\.location\.search/); // niente hash
  });
});

/** Argomenti di ogni `console.x(...)`, con parentesi bilanciate (anche su più righe). */
function consoleCalls(src: string): string[] {
  const out: string[] = [];
  const re = /console\.(?:log|info|warn|error|debug)\(/g;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    let depth = 1;
    let i = re.lastIndex;
    let quote: string | null = null;
    for (; i < src.length && depth > 0; i++) {
      const c = src[i];
      if (quote) {
        if (c === "\\") i++;
        else if (c === quote) quote = null;
      } else if (c === '"' || c === "'" || c === "`") quote = c;
      else if (c === "(") depth++;
      else if (c === ")") depth--;
    }
    out.push(src.slice(re.lastIndex, i - 1));
  }
  return out;
}

describe("token di sessione: mai nei log", () => {
  const SECRET = /\b(access_token|refresh_token|authToken|authHeader|Authorization|jwt|bearer)\b|\bsession\b|\btoken\b/i;

  it("nessuna console.* riceve come argomento un token, l'header Authorization o la sessione", () => {
    const hits: string[] = [];
    for (const f of [...appSources, ...fnSources]) {
      for (const args of consoleCalls(read(f))) {
        // Si guardano gli argomenti variabili/espressioni: il testo fisso tra virgolette non conta.
        const code = args
          .replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, "")
          .replace(/`([^`]*)`/g, (_t, body: string) => [...body.matchAll(/\$\{([^}]*)\}/g)].map((x) => x[1]).join(" "));
        if (SECRET.test(code)) hits.push(`${f}: ${args.slice(0, 90).replace(/\s+/g, " ")}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it("upload-pdf non stampa l'oggetto errore della verifica JWT (solo il codice diagnostico)", () => {
    expect(read("supabase/functions/upload-pdf/index.ts")).toContain('"JWT validation failed:", logErrorDiag(authError)');
  });
});

describe("token di sessione: né cookie né storage scritti a mano", () => {
  it("l'unico cookie dell'app è quello della sidebar, con SameSite e senza credenziali", () => {
    const withCookie = appSources.filter((f) => /document\.cookie\s*=/.test(read(f)));
    expect(withCookie).toEqual(["src/components/ui/sidebar.tsx"]);
    const line = read("src/components/ui/sidebar.tsx").split("\n").find((l) => l.includes("document.cookie")) ?? "";
    expect(line).toContain("SameSite=Lax");
    expect(line).toContain("Secure");
    expect(line).not.toMatch(/token|session|jwt/i);
  });

  it("il codice dell'app non scrive token in localStorage/sessionStorage (ci pensa supabase-js)", () => {
    const hits = appSources.filter((f) =>
      /(local|session)Storage\.setItem\(([^)]*)(token|jwt|access|refresh)([^)]*)\)/i.test(read(f)),
    );
    expect(hits).toEqual([]);
  });
});

describe("token di sessione: verificati dal server, mai decodificati a mano", () => {
  it("nessuna Edge Function legge il JWT con atob/split('.') o JSON.parse(atob(...))", () => {
    const hits = fnSources.filter((f) => f !== "supabase/functions/_shared/jwtVerify.ts" /* solo spezza in segmenti, poi verifica con jose */ && /atob\([^)]*token|token[^;\n]*split\(["']\.["']\)|JSON\.parse\(atob\(/i.test(read(f)));
    expect(hits).toEqual([]);
  });

  it("le funzioni che leggono l'Authorization dell'utente passano da validateAuth o da auth.getUser (sessione verificata)", () => {
    const manual: string[] = [];
    for (const f of fnSources) {
      if (f.includes("/_shared/")) continue;
      const src = read(f);
      if (!/headers\.get\(["']authorization["']\)/i.test(src)) continue;
      if (!/validateAuth\(|auth\.getUser\(|timingSafeEqualStrings\(|createClient\(/.test(src)) manual.push(f);
    }
    expect(manual).toEqual([]);
  });
});

describe("trasporto: solo HTTPS", () => {
  it("la CSP ammette solo https/wss verso il backend e la versione header aggiorna le richieste http", () => {
    const csp = read("vite-csp.ts");
    expect(csp).toContain("https://*.supabase.co");
    expect(csp).toContain("wss://*.supabase.co");
    expect(csp).not.toMatch(/connect-src[^\]]*"http:/);
    expect(csp).toContain("upgrade-insecure-requests");
    expect(read("public/_headers")).toContain("upgrade-insecure-requests");
  });

  it("le chiamate alle Edge Function usano l'URL del progetto (https) e mai la chiave in query string", () => {
    const edge = read("src/lib/edgeFetch.ts");
    expect(edge).toContain("${import.meta.env.VITE_SUPABASE_URL}/functions/v1/");
    expect(edge).toContain("Authorization: `Bearer ${authToken}`");
    expect(edge).not.toMatch(/[?&](apikey|access_token)=/);
  });
});
