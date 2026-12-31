/**
 * Token ostili contro gli HANDLER REALI (politica in _shared/jwtVerify.ts,
 * usata da validateAuth). Il rifiuto per un token firmato/dichiarato in modo
 * sbagliato è definitivo: stessa risposta di "nessun token", nessuna richiesta
 * a GoTrue, nessuna chiamata in uscita. La libreria vera con chiavi vere è
 * provata in src/test/jwtVerify.test.ts.
 */
import { describe, expect, it } from "vitest";
import { newScenario } from "./harness";
import { tokenFor } from "./fakeDb";

const CTX = crypto.randomUUID();
const body = { action: "get", contextId: CTX };

describe("validateAuth: token ostili → come nessun token", () => {
  const hostile: [string, (u: { id: string; email: string }) => string][] = [
    ["alg none", (u) => tokenFor(u, { header: { alg: "none" }, sig: "" }).replace(/\.$/, ".x")],
    ["alg ES384", (u) => tokenFor(u, { header: { alg: "ES384" } })],
    ["alg RS256", (u) => tokenFor(u, { header: { alg: "RS256" } })],
    ["firma non valida", (u) => tokenFor(u, { sig: "forged" })],
    ["firma mancante", (u) => tokenFor(u, { sig: "" })],
    ["scaduto", (u) => tokenFor(u, { claims: { exp: Math.floor(Date.now() / 1000) - 3600 } })],
    ["exp assente", (u) => tokenFor(u, { claims: { exp: undefined } })],
    ["issuer di un altro progetto", (u) => tokenFor(u, { claims: { iss: "https://other.supabase.co/auth/v1" } })],
    ["audience anon", (u) => tokenFor(u, { claims: { aud: "anon" } })],
    ["ruolo anon", (u) => tokenFor(u, { claims: { role: "anon" } })],
    ["ruolo service_role", (u) => tokenFor(u, { claims: { role: "service_role" } })],
    ["sub non UUID", (u) => tokenFor(u, { claims: { sub: "admin" } })],
    ["sub di un oggetto", (u) => tokenFor(u, { claims: { sub: { id: u.id } } })],
    ["session_id assente", (u) => tokenFor(u, { sessionId: null })],
    ["header con jku", (u) => tokenFor(u, { header: { jku: "https://evil.example/jwks.json" } })],
    ["header con jwk", (u) => tokenFor(u, { header: { jwk: { kty: "EC" } } })],
    ["header senza kid", (u) => tokenFor(u, { header: { kid: undefined } })],
    ["nbf nel futuro", (u) => tokenFor(u, { claims: { nbf: Math.floor(Date.now() / 1000) + 3600 } })],
  ];

  it.each(hostile)("%s", async (_name, make) => {
    const s = await newScenario();
    const none = await s.call("get-lessons", { body });
    const res = await s.call("get-lessons", { rawToken: make(s.alice), body });
    expect(res.status).toBe(401);
    expect(res.status).toBe(none.status);
    expect(res.json).toEqual(none.json);
    expect(s.db.getUserCalls).toBe(0); // rifiuto locale e definitivo: GoTrue non viene nemmeno interpellato
    expect(s.fetchCalls).toEqual([]);
  });

  it("token valido: accettato (controllo positivo)", async () => {
    const s = await newScenario();
    expect((await s.call("get-lessons", { as: s.alice, body })).status).not.toBe(401);
  });

  it("token HS256 legacy: lo decide GoTrue — firma giusta passa, firma falsa no", async () => {
    const s = await newScenario();
    const legacy = (sig: string) => tokenFor(s.alice, { header: { alg: "HS256", kid: undefined }, sig });
    expect((await s.call("get-lessons", { rawToken: legacy("legacy-valid"), body })).status).not.toBe(401);
    const forged = await s.call("get-lessons", { rawToken: legacy("forged"), body });
    expect(forged.status).toBe(401);
    expect(s.db.getUserCalls).toBe(2);
  });

  it("un token valido di Alice non dà accesso come Bob, anche cambiando email/sub nel payload senza rifirmare", async () => {
    const s = await newScenario();
    const token = tokenFor(s.alice).split(".");
    const forgedPayload = tokenFor(s.bob).split(".")[1];
    const tampered = [token[0], forgedPayload, "forged"].join(".");
    expect((await s.call("get-lessons", { rawToken: tampered, body })).status).toBe(401);
  });
});
