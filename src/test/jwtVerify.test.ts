/**
 * @vitest-environment node
 *
 * Verifica dei JWT con la libreria REALE (jose) e chiavi vere: politica di
 * supabase/functions/_shared/jwtVerify.ts. Solo ES256 con la chiave del
 * progetto, issuer/audience/scadenza/claims obbligatori; il resto è rifiutato.
 * (Gli altri test sostituiscono jose con uno stub: qui no.)
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

// L'alias di vitest manda "https://esm.sh/jose@5.9.6" allo stub: in questo file si usa la libreria vera.
vi.mock("./authz/stubs/jose", () => import("jose"));

import fs from "node:fs";
import path from "node:path";
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, importJWK, type JWK } from "jose";
import { createHmac } from "node:crypto";
import { verifyAccessToken, expectedIssuer, MAX_TOKEN_LENGTH, ALLOWED_JWT_ALGORITHMS, EXPECTED_AUDIENCE, CLOCK_TOLERANCE_SECONDS } from "../../supabase/functions/_shared/jwtVerify";

const URL_ = "https://abcd1234.supabase.co";
const ISS = expectedIssuer(URL_);
const SUB = "11111111-1111-4111-8111-111111111111";
const SID = "22222222-2222-4222-8222-222222222222";
const NOW = 1_800_000_000_000; // ms, fissato: i test non dipendono dall'orologio
const nowSec = Math.floor(NOW / 1000);

let trusted: { priv: CryptoKey; jwks: ReturnType<typeof createLocalJWKSet> };
let attacker: { priv: CryptoKey; pubJwk: JWK };
let rsa: { priv: CryptoKey };

const b64u = (v: unknown) => Buffer.from(typeof v === "string" ? v : JSON.stringify(v)).toString("base64url");

type Claims = Record<string, unknown>;
const goodClaims = (): Claims => ({ iss: ISS, aud: "authenticated", role: "authenticated", sub: SUB, session_id: SID, email: "a@example.test", iat: nowSec, exp: nowSec + 3600 });

async function sign(claims: Claims, opts: { key?: CryptoKey; alg?: string; kid?: string | null; header?: Record<string, unknown> } = {}) {
  const jwt = new SignJWT(claims as never);
  const header: Record<string, unknown> = { alg: opts.alg ?? "ES256", typ: "JWT", ...(opts.header ?? {}) };
  if (opts.kid !== null) header.kid = opts.kid ?? "trusted-kid";
  return jwt.setProtectedHeader(header as never).sign(opts.key ?? trusted.priv);
}
const verify = (token: unknown) => verifyAccessToken(token, trusted.jwks, URL_, NOW);

beforeAll(async () => {
  const t = await generateKeyPair("ES256", { extractable: true });
  const tPub = { ...(await exportJWK(t.publicKey)), kid: "trusted-kid", alg: "ES256", use: "sig" };
  trusted = { priv: t.privateKey, jwks: createLocalJWKSet({ keys: [tPub] }) };
  const a = await generateKeyPair("ES256", { extractable: true });
  attacker = { priv: a.privateKey, pubJwk: await exportJWK(a.publicKey) };
  rsa = { priv: (await generateKeyPair("RS256", { modulusLength: 2048 })).privateKey };
});

describe("token valido", () => {
  it("firmato con la chiave del progetto, claims corretti → valid", async () => {
    const r = await verify(await sign(goodClaims()));
    expect(r.status).toBe("valid");
    if (r.status === "valid") expect(r.payload.sub).toBe(SUB);
  });
  it("aud come array che contiene 'authenticated' → valid", async () => {
    expect((await verify(await sign({ ...goodClaims(), aud: ["authenticated"] }))).status).toBe("valid");
  });
});

describe("token senza firma o con algoritmo inatteso → rifiutati senza fallback", () => {
  it("alg: none (token non firmato)", async () => {
    const t = `${b64u({ alg: "none", typ: "JWT", kid: "trusted-kid" })}.${b64u(goodClaims())}.`;
    expect(await verify(t)).toMatchObject({ status: "invalid" });
    const t2 = `${b64u({ alg: "none", typ: "JWT", kid: "trusted-kid" })}.${b64u(goodClaims())}.x`;
    expect(await verify(t2)).toMatchObject({ status: "invalid" });
  });
  it.each(["None", "NONE", "nOnE", "", "ES384", "RS256", "PS256", "EdDSA", "HS384", "HS512"])("alg %j", async (alg) => {
    const t = `${b64u({ alg, typ: "JWT", kid: "trusted-kid" })}.${b64u(goodClaims())}.${b64u("sig")}`;
    expect((await verify(t)).status).toBe("invalid");
  });
  it("header senza alg o con alg non stringa", async () => {
    for (const alg of [undefined, 256, null, ["ES256"]]) {
      const t = `${b64u({ alg, kid: "trusted-kid" })}.${b64u(goodClaims())}.${b64u("sig")}`;
      expect((await verify(t)).status).toBe("invalid");
    }
  });
  it("RS256 firmato con una chiave RSA qualsiasi", async () => {
    expect((await verify(await sign(goodClaims(), { key: rsa.priv, alg: "RS256" }))).status).toBe("invalid");
  });
  it("HS256 (legacy): mai valido in locale — lo decide GoTrue", async () => {
    const h = b64u({ alg: "HS256", typ: "JWT" });
    const body = `${h}.${b64u(goodClaims())}`;
    const sig = createHmac("sha256", "any-secret").update(body).digest("base64url");
    expect((await verify(`${body}.${sig}`)).status).toBe("unverifiable");
  });
  it("confusione di algoritmo: HS256 'firmato' con la chiave PUBBLICA come segreto non diventa valido", async () => {
    const pub = JSON.stringify({ kty: "EC", crv: "P-256", note: "public key material as hmac secret" });
    const body = `${b64u({ alg: "HS256", typ: "JWT", kid: "trusted-kid" })}.${b64u(goodClaims())}`;
    const sig = createHmac("sha256", pub).update(body).digest("base64url");
    expect((await verify(`${body}.${sig}`)).status).not.toBe("valid");
  });
});

describe("chiavi non fidate → invalid", () => {
  it("ES256 firmato da una chiave dell'attaccante con il kid della chiave fidata", async () => {
    expect((await verify(await sign(goodClaims(), { key: attacker.priv }))).status).toBe("invalid");
  });
  it("firma alterata (ultimo carattere) e payload sostituito con la firma di un altro token", async () => {
    const good = await sign(goodClaims());
    const bad = good.slice(0, -2) + (good.endsWith("AA") ? "BB" : "AA");
    expect((await verify(bad)).status).toBe("invalid");
    const other = await sign({ ...goodClaims(), sub: "33333333-3333-4333-8333-333333333333" });
    const spliced = `${good.split(".")[0]}.${other.split(".")[1]}.${good.split(".")[2]}`;
    expect((await verify(spliced)).status).toBe("invalid");
  });
  it("header che porta la PROPRIA chiave (jwk, jku, x5u, x5c): rifiutato anche se la firma è dell'attaccante", async () => {
    for (const extra of [{ jwk: attacker.pubJwk }, { jku: "https://evil.example/jwks.json" }, { x5u: "https://evil.example/c.pem" }, { x5c: ["AAAA"] }]) {
      expect((await verify(await sign(goodClaims(), { key: attacker.priv, header: extra }))).status).toBe("invalid");
    }
  });
  it("…e anche con la firma GIUSTA: quelle intestazioni non sono ammesse (rifiuto per intestazione, non per firma)", async () => {
    for (const extra of [{ jku: "https://evil.example/jwks.json" }, { x5u: "https://evil.example/c.pem" }, { x5c: ["AAAA"] }]) {
      expect(await verify(await sign(goodClaims(), { header: extra }))).toMatchObject({ status: "invalid", reason: "key_injection_header" });
    }
  });
  it("la politica è esattamente quella dichiarata", () => {
    expect([...ALLOWED_JWT_ALGORITHMS]).toEqual(["ES256"]);
    expect(EXPECTED_AUDIENCE).toBe("authenticated");
    expect(CLOCK_TOLERANCE_SECONDS).toBeLessThanOrEqual(5);
    expect(ISS).toBe("https://abcd1234.supabase.co/auth/v1");
    expect(expectedIssuer(`${URL_}/`)).toBe(ISS);
  });
  it("header senza kid, con kid vuoto o enorme", async () => {
    expect((await verify(await sign(goodClaims(), { kid: null }))).status).toBe("invalid");
    expect((await verify(await sign(goodClaims(), { kid: "" }))).status).toBe("invalid");
    expect((await verify(await sign(goodClaims(), { kid: "k".repeat(500) }))).status).toBe("invalid");
  });
  it("kid sconosciuto: non decidibile in locale (rotazione) → unverifiable, mai valid", async () => {
    expect((await verify(await sign(goodClaims(), { key: attacker.priv, kid: "unknown-kid" }))).status).toBe("unverifiable");
  });
  it("typ diverso da JWT e header crit", async () => {
    expect((await verify(await sign(goodClaims(), { header: { typ: "at+jwt" } }))).status).toBe("invalid");
    const crit = `${b64u({ alg: "ES256", typ: "JWT", kid: "trusted-kid", crit: ["exp"], exp: true })}.${b64u(goodClaims())}.${b64u("sig")}`;
    expect((await verify(crit)).status).toBe("invalid");
  });
});

describe("claims: scadenza, issuer, audience, ruolo, identità", () => {
  const bad: [string, Claims | ((c: Claims) => Claims)][] = [
    ["scaduto", { exp: nowSec - 3600 }],
    ["scaduto da un secondo oltre la tolleranza", { exp: nowSec - 6 }],
    ["exp assente", (c) => { delete c.exp; return c; }],
    ["exp non numerico", { exp: "9999999999" }],
    ["nbf nel futuro", { nbf: nowSec + 3600 }],
    ["issuer di un altro progetto", { iss: "https://other.supabase.co/auth/v1" }],
    ["issuer senza /auth/v1", { iss: URL_ }],
    ["issuer assente", (c) => { delete c.iss; return c; }],
    ["audience sbagliata", { aud: "anon" }],
    ["audience assente", (c) => { delete c.aud; return c; }],
    ["audience array senza authenticated", { aud: ["anon", "service_role"] }],
    ["ruolo anon", { role: "anon" }],
    ["ruolo service_role", { role: "service_role" }],
    ["ruolo assente", (c) => { delete c.role; return c; }],
    ["ruolo non stringa", { role: ["authenticated"] }],
    ["sub assente", (c) => { delete c.sub; return c; }],
    ["sub non UUID", { sub: "admin" }],
    ["sub con SQL", { sub: "1' OR '1'='1" }],
    ["sub numerico", { sub: 1 }],
    ["sub oggetto", { sub: { id: SUB } }],
    ["session_id assente", (c) => { delete c.session_id; return c; }],
    ["session_id non UUID", { session_id: "x; drop table" }],
    ["session_id numerico", { session_id: 7 }],
    ["email non stringa", { email: { a: 1 } }],
  ];
  it.each(bad)("%s → invalid", async (_name, mod) => {
    const claims = typeof mod === "function" ? mod(goodClaims()) : { ...goodClaims(), ...mod };
    const r = await verify(await sign(claims));
    expect(r.status).toBe("invalid");
  });
  it("entro la tolleranza di 5 secondi dalla scadenza è ancora valido", async () => {
    expect((await verify(await sign({ ...goodClaims(), exp: nowSec - 3 }))).status).toBe("valid");
  });
});

describe("forma del token", () => {
  it.each([
    ["stringa vuota", ""],
    ["null", null],
    ["undefined", undefined],
    ["numero", 123],
    ["oggetto", { a: 1 }],
    ["array", ["a.b.c"]],
    ["un segmento", "abc"],
    ["due segmenti", "abc.def"],
    ["quattro segmenti", "a.b.c.d"],
    ["caratteri non base64url", "a b.c@d.e/f"],
    ["segmenti vuoti", ".."],
    ["header non JSON", `${b64u("not json")}.${b64u(goodClaims())}.sig`],
    ["payload non JSON", `${b64u({ alg: "ES256", kid: "trusted-kid" })}.${b64u("not json")}.sig`],
    ["payload array", `${b64u({ alg: "ES256", kid: "trusted-kid" })}.${b64u([1, 2])}.sig`],
    ["payload stringa", `${b64u({ alg: "ES256", kid: "trusted-kid" })}.${b64u('"x"')}.sig`],
    ["anon key legacy-like senza sub", `${b64u({ alg: "HS256", typ: "JWT" })}.${b64u({ role: "anon", iss: "supabase" })}.sig`],
  ])("%s", async (_n, token) => {
    const r = await verify(token);
    expect(r.status).not.toBe("valid");
  });
  it("token enorme: rifiutato senza elaborarlo", async () => {
    const huge = "a".repeat(MAX_TOKEN_LENGTH + 1);
    expect(await verify(`${huge}.b.c`)).toMatchObject({ status: "invalid", reason: "malformed" });
  });
  it("chiavi non disponibili (JWKS irraggiungibile): unverifiable, non un rifiuto né un'accettazione", async () => {
    const t = await sign(goodClaims());
    const down = async () => { throw new TypeError("fetch failed"); };
    expect((await verifyAccessToken(t, down, URL_, NOW)).status).toBe("unverifiable");
  });
});

describe("la chiave pubblica da sola non basta", () => {
  it("importJWK della chiave pubblica non permette di firmare token accettati", async () => {
    const pub = await importJWK(attacker.pubJwk, "ES256");
    await expect(new SignJWT(goodClaims() as never).setProtectedHeader({ alg: "ES256", kid: "trusted-kid" }).sign(pub)).rejects.toThrow();
  });
});

describe("guardie sul sorgente: un solo punto di verifica locale", () => {
  const root = path.resolve(__dirname, "../..");
  const walk = (dir: string): string[] =>
    fs.readdirSync(path.join(root, dir)).flatMap((n) => {
      const rel = `${dir}/${n}`;
      return fs.statSync(path.join(root, rel)).isDirectory() ? walk(rel) : /\.(ts|tsx)$/.test(n) ? [rel] : [];
    });
  const sources = [...walk("supabase/functions"), ...walk("src")].filter((f) => !/^src\/test\/|_test\.ts$|\.test\.tsx?$/.test(f));

  it("jwtVerify() della libreria si chiama solo da _shared/jwtVerify.ts", () => {
    const hits = sources.filter((f) => /\bjwtVerify\(/.test(fs.readFileSync(path.join(root, f), "utf8")) && f !== "supabase/functions/_shared/jwtVerify.ts" && !f.startsWith("src/lib/mcp/"));
    expect(hits).toEqual([]);
  });
  it("nessuna decodifica senza verifica (decodeJwt, jwt-decode, atob sul token) e nessuna opzione che spenga i controlli", () => {
    const bad = /\bdecodeJwt\(|jwt-decode|ignoreExpiration|clockTolerance:\s*(?:[6-9]|\d{2,})|algorithms:\s*\[[^\]]*(?:none|HS)/i;
    const hits = sources.filter((f) => !f.startsWith("src/lib/mcp/") && bad.test(fs.readFileSync(path.join(root, f), "utf8").replace(/\/\/.*$/gm, "")));
    expect(hits).toEqual([]);
  });
  it("validateAuth usa verifyAccessToken e rifiuta in modo definitivo gli esiti 'invalid'", () => {
    const auth = fs.readFileSync(path.join(root, "supabase/functions/_shared/auth.ts"), "utf8");
    expect(auth).toContain("verifyAccessToken(token, getJwks(), supabaseUrl)");
    expect(auth).toMatch(/verdict\.status === "invalid"[\s\S]*throw new Error\("Missing authentication"\)/);
  });
  it("il server MCP fissa issuer, audience, algoritmo ES256 e tolleranza ≤ 5 s (sorgente e bundle distribuito)", () => {
    for (const f of ["src/lib/mcp/index.ts", "supabase/functions/mcp/index.ts"]) {
      const src = fs.readFileSync(path.join(root, f), "utf8");
      expect(src, f).toMatch(/issuer: `https:\/\/\$\{projectRef\}\.supabase\.co\/auth\/v1`/);
      expect(src, f).toContain('acceptedAudiences: "authenticated"');
      expect(src, f).toContain('algorithms: ["ES256"]');
      expect(src, f).toMatch(/clockToleranceSeconds: 5\b/);
    }
  });
});
