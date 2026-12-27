// @vitest-environment node
/**
 * Superficie privilegiata — default-deny.
 *
 * Non esiste un ruolo "admin" nell'app: le funzioni privilegiate sono gli
 * endpoint a segreto condiviso (push-dispatch, anteprime email, webhook) e le
 * azioni interne. Qui si dimostra che un utente normale (anche con un JWT
 * valido) non può chiamarle direttamente e che una funzione nuova non può
 * nascere senza dichiarare come si autentica.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { createPushDispatchHandler, type DispatchDependencies } from "../../../supabase/functions/push-dispatch/dispatch";
import { timingSafeEqualStrings } from "../../../supabase/functions/_shared/secretCompare";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const fnDir = path.join(root, "supabase/functions");

const SECRET = "s".repeat(48);

function dispatchHandler(secret: string | undefined) {
  const claimDuePushes = vi.fn(async () => []);
  const deps = {
    getSecret: () => secret,
    claimDuePushes,
    updateSkipReason: vi.fn(),
    loadUserPolicy: vi.fn(),
    isFocusSessionOwned: vi.fn(),
    listSentToday: vi.fn(),
    sendPushToUser: vi.fn(),
  } as unknown as DispatchDependencies;
  return { handler: createPushDispatchHandler(deps), claimDuePushes };
}

const post = (headers: Record<string, string> = {}) =>
  new Request("https://x.test/functions/v1/push-dispatch", { method: "POST", headers });

describe("push-dispatch: solo chi conosce il segreto del cron", () => {
  it.each([
    ["nessun header", {}],
    ["JWT di un utente normale come Bearer", { Authorization: "Bearer eyJ.utente.valido" }],
    ["chiave anonima", { apikey: "anon-key-test", Authorization: "Bearer anon-key-test" }],
    ["segreto sbagliato", { "x-dispatch-secret": "x".repeat(48) }],
    ["segreto troncato", { "x-dispatch-secret": SECRET.slice(0, 47) }],
    ["segreto vuoto", { "x-dispatch-secret": "" }],
  ])("%s → 401 e nessun push reclamato", async (_label, headers) => {
    const { handler, claimDuePushes } = dispatchHandler(SECRET);
    const res = await handler(post(headers));
    expect(res.status).toBe(401);
    expect(claimDuePushes).not.toHaveBeenCalled();
  });

  it.each([undefined, "", "corto"])("segreto non configurato/debole (%j) → 503, mai accesso", async (configured) => {
    const { handler, claimDuePushes } = dispatchHandler(configured);
    // Anche presentando lo stesso valore (vuoto o debole) non si entra.
    const res = await handler(post({ "x-dispatch-secret": configured ?? "" }));
    expect(res.status).toBe(503);
    expect(claimDuePushes).not.toHaveBeenCalled();
  });

  it("il metodo GET è rifiutato prima di qualsiasi controllo", async () => {
    const { handler, claimDuePushes } = dispatchHandler(SECRET);
    const res = await handler(new Request("https://x.test", { method: "GET", headers: { "x-dispatch-secret": SECRET } }));
    expect(res.status).toBe(405);
    expect(claimDuePushes).not.toHaveBeenCalled();
  });

  it("con il segreto giusto (il cron) l'invio parte", async () => {
    const { handler, claimDuePushes } = dispatchHandler(SECRET);
    const res = await handler(post({ "x-dispatch-secret": SECRET }));
    expect(res.status).toBe(200);
    expect(claimDuePushes).toHaveBeenCalledTimes(1);
  });
});

describe("timingSafeEqualStrings", () => {
  it("accetta solo l'uguaglianza esatta", async () => {
    expect(await timingSafeEqualStrings("abc", "abc")).toBe(true);
    expect(await timingSafeEqualStrings("abc", "abd")).toBe(false);
    expect(await timingSafeEqualStrings("abc", "abcd")).toBe(false);
    expect(await timingSafeEqualStrings("Bearer k", "bearer k")).toBe(false);
  });

  it("un segreto atteso vuoto o mancante non corrisponde a nulla (default-deny)", async () => {
    expect(await timingSafeEqualStrings("", "")).toBe(false);
    expect(await timingSafeEqualStrings(undefined, "")).toBe(false);
    expect(await timingSafeEqualStrings(null, null)).toBe(false);
    expect(await timingSafeEqualStrings("abc", null)).toBe(false);
    expect(await timingSafeEqualStrings("abc", undefined)).toBe(false);
  });
});

/**
 * Matrice default-deny. Ogni Edge Function o chiama `validateAuth` (sessione
 * utente verificata) o è elencata qui con il suo meccanismo. Una funzione
 * nuova non in elenco fa fallire il test: bisogna decidere e dichiarare.
 */
const NON_SESSION_FUNCTIONS: Record<string, { verifyJwt: boolean; mechanism: string; marker: RegExp }> = {
  "auth-email-hook": { verifyJwt: false, mechanism: "firma webhook Supabase Auth + EMAIL_PREVIEW_KEY (anteprima)", marker: /Webhook\(|timingSafeEqualStrings/ },
  "check-password-breach": { verifyJwt: false, mechanism: "pubblica per il signup, rate limit per IP", marker: /checkRateLimit/ },
  "generate-lessons-demo": { verifyJwt: true, mechanism: "pubblica (chiave anon), rate limit per IP fail-closed", marker: /check_and_increment_demo_usage/ },
  "handle-email-events": { verifyJwt: false, mechanism: "firma webhook Resend", marker: /Webhook\(/ },
  "mcp": { verifyJwt: true, mechanism: "token OAuth dell'utente (auth.getUser sul token)", marker: /getUser\(/ },
  "preview-transactional-email": { verifyJwt: false, mechanism: "EMAIL_PREVIEW_KEY a tempo costante", marker: /timingSafeEqualStrings/ },
  "push-dispatch": { verifyJwt: false, mechanism: "PUSH_DISPATCH_SECRET a tempo costante", marker: /createPushDispatchHandler/ },
  "send-welcome-email": { verifyJwt: true, mechanism: "JWT utente verificato con auth.getUser", marker: /auth\.getUser\(/ },
  "upload-pdf": { verifyJwt: true, mechanism: "JWT utente verificato con auth.getUser", marker: /auth\.getUser\(/ },
};

const functionDirs = fs
  .readdirSync(fnDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && d.name !== "_shared" && fs.existsSync(path.join(fnDir, d.name, "index.ts")))
  .map((d) => d.name);

const configToml = fs.readFileSync(path.join(root, "supabase/config.toml"), "utf8");

function configuredVerifyJwt(name: string): boolean {
  const m = configToml.match(new RegExp(`\\[functions\\.${name}\\]\\s*\\n\\s*verify_jwt\\s*=\\s*(true|false)`));
  return m ? m[1] === "true" : true; // il default della CLI è true
}

describe("matrice default-deny delle Edge Function", () => {
  it.each(functionDirs)("%s: sessione verificata oppure meccanismo dichiarato", (name) => {
    const src = fs.readFileSync(path.join(fnDir, name, "index.ts"), "utf8");
    const declared = NON_SESSION_FUNCTIONS[name];
    if (declared) {
      expect(src, `${name}: ${declared.mechanism}`).toMatch(declared.marker);
      return;
    }
    expect(src, `${name} deve chiamare validateAuth oppure essere dichiarata in NON_SESSION_FUNCTIONS`).toMatch(/validateAuth\(/);
    // L'identità viene dalla sessione: mai da campi del body.
    expect(src).not.toMatch(/const\s*\{[^}]*\buser_?[iI]d\b[^}]*\}\s*=\s*(await\s+req\.json\(\)|body)/);
  });

  it("l'elenco dichiarato non contiene funzioni inesistenti", () => {
    for (const name of Object.keys(NON_SESSION_FUNCTIONS)) expect(functionDirs).toContain(name);
  });

  it.each(Object.entries(NON_SESSION_FUNCTIONS))("%s: verify_jwt in config.toml coincide con il meccanismo dichiarato", (name, d) => {
    if (name === "mcp") return; // il gateway MCP fa la propria OAuth, non è in config.toml
    expect(configuredVerifyJwt(name), name).toBe(d.verifyJwt);
  });

  it("nessuna funzione a sessione utente disattiva verify_jwt", () => {
    const sessionFns = functionDirs.filter((n) => !NON_SESSION_FUNCTIONS[n]);
    for (const name of sessionFns) expect(configuredVerifyJwt(name), `${name} deve avere verify_jwt=true`).toBe(true);
  });

  it("ogni funzione che salta il JWT ha un segreto o una firma verificata nel codice", () => {
    const noJwt = functionDirs.filter((n) => !configuredVerifyJwt(n));
    expect(noJwt.sort()).toEqual(
      ["auth-email-hook", "check-password-breach", "handle-email-events", "preview-transactional-email", "push-dispatch"],
    );
  });

  it("le chiavi di anteprima e il webhook non usano confronti con === su segreti", () => {
    for (const name of ["preview-transactional-email", "auth-email-hook"]) {
      const src = fs.readFileSync(path.join(fnDir, name, "index.ts"), "utf8");
      expect(src, name).not.toMatch(/(!==|===)\s*apiKey|apiKey\s*(!==|===)|authHeader\s*(!==|===)\s*`Bearer/);
    }
  });

  it("generate-lessons-demo non lascia passare quando il controllo del limite fallisce", () => {
    const src = fs.readFileSync(path.join(fnDir, "generate-lessons-demo/index.ts"), "utf8");
    expect(src).not.toMatch(/fail-open/i);
    expect(src).toMatch(/"unavailable"/);
    expect(src).toMatch(/503/);
  });
});
