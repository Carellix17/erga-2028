// @vitest-environment node
/**
 * Richieste cross-site (CSRF) verso le Edge Function.
 *
 * Premessa verificata dai test sul sorgente: l'app NON autentica con cookie.
 * La sessione Supabase sta in localStorage e ogni chiamata porta un Bearer JWT
 * scelto dal codice JavaScript dell'app: un sito terzo non può allegarlo, quindi
 * il CSRF classico non esiste. Restano comunque tre regole a costo zero, qui
 * provate con gli HANDLER REALI e con una sessione valida di Alice:
 *   1. GET/HEAD non cambiano mai stato (405 prima dell'handler);
 *   2. Origin non in allowlist (anche "null" o somiglianti) → 403 prima dell'handler;
 *   3. nessun cookie di autenticazione, e il cookie dell'interfaccia è SameSite=Lax.
 */
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { newScenario, seedUser, snapshotOf, type Scenario, type SeededUser } from "./harness";

const ROOT = path.resolve(__dirname, "../../..");
const FUNCTIONS_DIR = path.join(ROOT, "supabase/functions");

let s: Scenario;
let A: SeededUser;

beforeEach(async () => {
  s = await newScenario();
  A = seedUser(s, s.alice);
});

const HOSTILE_ORIGINS = [
  "https://evil.example",
  "null",
  "https://erga-learning.app.evil.example",
  "https://evilerga-learning.app",
  "https://erga-learning.app@evil.example",
  "http://erga-learning.app.evil.example:8080",
  "file://",
  "javascript:alert(1)",
];

// Azioni che cambiano stato, eseguite con la sessione VALIDA di Alice (il caso peggiore:
// se un sito terzo potesse far partire la richiesta, l'autenticazione non la fermerebbe).
const STATE_CHANGING: [string, Record<string, unknown>][] = [
  ["delete-context", { action: "delete", contextId: "" }],
  ["save-event", { action: "delete", ids: [""] }],
  ["user-data", { action: "set", key: "settings", value: { pwned: true } }],
  ["user-profile", { action: "update", first_name: "PWNED" }],
  ["push-subscribe", { subscription: { endpoint: "https://push.example.test/attacker", keys: { p256dh: "p", auth: "a" } } }],
];

function withIds(body: Record<string, unknown>): Record<string, unknown> {
  const copy = JSON.parse(JSON.stringify(body));
  if ("contextId" in copy) copy.contextId = A.contextId;
  if (Array.isArray(copy.ids)) copy.ids = [A.eventId];
  return copy;
}

describe("Origin non autorizzata: la richiesta non arriva all'handler", () => {
  for (const [fn, body] of STATE_CHANGING) {
    for (const origin of HOSTILE_ORIGINS) {
      it(`${fn} da ${origin}: 403, nessun effetto, nessuna chiamata in uscita`, async () => {
        const before = snapshotOf(s, s.alice);
        const res = await s.call(fn, { as: s.alice, body: withIds(body), headers: { Origin: origin } });
        expect(res.status).toBe(403);
        expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
        expect(res.text).not.toContain(A.secret);
        expect(snapshotOf(s, s.alice)).toBe(before);
        expect(s.fetchCalls).toEqual([]);
      });
    }
  }

  it("la risposta al preflight di un'origine ostile non concede nulla", async () => {
    const res = await s.call("delete-context", { method: "OPTIONS", headers: { Origin: "https://evil.example" } });
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });
});

describe("GET/HEAD non cambiano mai stato", () => {
  for (const [fn, body] of STATE_CHANGING) {
    for (const method of ["GET", "HEAD"]) {
      it(`${fn} via ${method} con sessione valida: 405 e stato di Alice invariato`, async () => {
        const before = snapshotOf(s, s.alice);
        const res = await s.call(fn, { as: s.alice, method, body: withIds(body) });
        expect(res.status).toBe(405);
        expect(res.headers.get("Allow")).toContain("POST");
        expect(snapshotOf(s, s.alice)).toBe(before);
        expect(s.fetchCalls).toEqual([]);
      });
    }
  }
});

describe("percorsi legittimi invariati", () => {
  it.each(["https://erga-learning.app", "https://www.erga-learning.app", "https://erga-demo.lovable.app", "https://id-preview--x.lovable.app", "http://localhost:8080", "capacitor://localhost"])(
    "origine %s: l'handler gira e l'origine è riecheggiata",
    async (origin) => {
      const res = await s.call("user-data", { as: s.alice, body: { action: "get", key: "settings" }, headers: { Origin: origin } });
      expect(res.status).toBe(200);
      expect(res.headers.get("Access-Control-Allow-Origin")).toBe(origin);
    },
  );

  it("senza Origin (server-to-server, curl) l'handler gira", async () => {
    const res = await s.call("user-data", { as: s.alice, body: { action: "get", key: "settings" } });
    expect(res.status).toBe(200);
  });

  it("una cancellazione propria da origine ammessa funziona ancora", async () => {
    const res = await s.call("delete-context", {
      as: s.alice,
      body: { action: "delete", contextId: A.contextId },
      headers: { Origin: "https://erga-learning.app" },
    });
    expect(res.status).toBe(200);
  });
});

describe("guardie sul sorgente", () => {
  const read = (p: string) => readFileSync(p, "utf8");
  const functionFiles = readdirSync(FUNCTIONS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name !== "_shared")
    .map((d) => path.join(FUNCTIONS_DIR, d.name, "index.ts"));

  // Funzioni che non passano da withCors, con il motivo per cui il rischio non si applica.
  const OUTSIDE_WITH_CORS: Record<string, string> = {
    "auth-email-hook": "firma del hook Supabase; POST obbligatorio (405 altrimenti); /preview protetta da chiave",
    "handle-email-events": "webhook firmato Resend, solo POST",
    "mcp": "server MCP con token OAuth Bearer, nessun cookie",
    "preview-transactional-email": "chiave condivisa, nessuna scrittura",
    "push-dispatch": "chiamata server-to-server con segreto",
    "send-welcome-email": "JWT Bearer, solo POST",
  };

  it("ogni Edge Function usa withCors oppure è nell'elenco motivato", () => {
    const outside = functionFiles
      .filter((f) => !/withCors\(/.test(read(f)))
      .map((f) => path.basename(path.dirname(f)))
      .sort();
    expect(outside).toEqual(Object.keys(OUTSIDE_WITH_CORS).sort());
  });

  it("nessuna Edge Function legge o imposta cookie", () => {
    const offenders = functionFiles.concat(readdirSync(path.join(FUNCTIONS_DIR, "_shared")).filter((n) => n.endsWith(".ts")).map((n) => path.join(FUNCTIONS_DIR, "_shared", n)))
      .filter((f) => /set-cookie|[^a-z]cookie[s]?\b/i.test(read(f).replace(/\/\/.*$/gm, "")))
      .map((f) => path.relative(ROOT, f));
    expect(offenders).toEqual([]);
  });

  it("nel client l'unico cookie è quello della sidebar, SameSite=Lax, e non porta credenziali", () => {
    const files: string[] = [];
    const walk = (d: string) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) { if (e.name !== "test") walk(p); }
        else if (/\.(ts|tsx)$/.test(e.name)) files.push(p);
      }
    };
    walk(path.join(ROOT, "src"));
    const withCookie = files.filter((f) => /document\.cookie/.test(read(f))).map((f) => path.relative(ROOT, f));
    expect(withCookie).toEqual(["src/components/ui/sidebar.tsx"]);
    expect(read(path.join(ROOT, "src/components/ui/sidebar.tsx"))).toMatch(/SameSite=Lax/);
    // La sessione non è in un cookie: storage del client Supabase = localStorage/broker, mai cookie.
    expect(read(path.join(ROOT, "src/integrations/supabase/client.ts"))).not.toMatch(/cookie/i);
  });

  it("ogni chiamata del client alle funzioni usa POST (o DELETE), mai GET", () => {
    const files: string[] = [];
    const walk = (d: string) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) { if (e.name !== "test") walk(p); }
        else if (/\.(ts|tsx)$/.test(e.name)) files.push(p);
      }
    };
    walk(path.join(ROOT, "src"));
    const offenders = files.filter((f) => /method:\s*["']GET["']/.test(read(f)) && /functions\/v1/.test(read(f))).map((f) => path.relative(ROOT, f));
    expect(offenders).toEqual([]);
  });
});
