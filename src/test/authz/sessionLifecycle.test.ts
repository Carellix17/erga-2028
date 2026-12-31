/**
 * Ciclo di vita della sessione, lato server: i token di sessioni chiuse
 * (logout, "esci dagli altri dispositivi", cambio password) non valgono più,
 * e un token di prima dell'accesso non può diventare la sessione autenticata.
 *
 * Eseguono gli handler REALI delle Edge Function (come il resto di
 * src/test/authz). La tabella `auth.sessions` è simulata dalla funzione
 * `is_auth_session_active`, la stessa che la migrazione 20261231090000
 * crea sul database vero.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { newScenario, type Scenario } from "./harness";
import { tokenFor } from "./fakeDb";

const uuid = () => crypto.randomUUID();
const CTX = uuid();

/** Registra la funzione di controllo con un insieme di sessioni attive. */
function withSessions(s: Scenario, active: Set<string>) {
  s.db.rpcHandlers.is_auth_session_active = (args) => active.has(String(args.p_session_id));
}
const sessionChecks = (s: Scenario) => s.db.rpcLog.filter((c) => c.name === "is_auth_session_active");
const call = (s: Scenario, rawToken?: string) =>
  s.call("get-lessons", { rawToken, body: { action: "get", contextId: CTX } });

afterEach(() => vi.useRealTimers());

describe("sessione chiusa = token inutilizzabile", () => {
  it("un token la cui sessione è stata revocata si comporta come nessun token", async () => {
    const s = await newScenario();
    const sid = uuid();
    const active = new Set([sid]);
    withSessions(s, active);
    const token = tokenFor(s.alice, { sessionId: sid });

    expect((await call(s, token)).status).not.toBe(401); // sessione viva: passa l'autenticazione

    active.delete(sid); // logout / signOut(scope) lato GoTrue
    s.db.rpcLog.length = 0;
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 60_000); // oltre la finestra di memoria del controllo

    const revoked = await call(s, token);
    const anonymous = await call(s, undefined);
    expect(revoked.status).toBe(401);
    expect(revoked.status).toBe(anonymous.status);
    expect(revoked.json).toEqual(anonymous.json);
  });

  it("dopo un nuovo accesso il token PRECEDENTE (stesso utente) non è la sessione autenticata", async () => {
    const s = await newScenario();
    const before = uuid(); // sessione aperta prima dell'accesso
    const after = uuid(); // sessione creata dall'accesso
    const active = new Set([before, after]);
    withSessions(s, active);
    const oldToken = tokenFor(s.alice, { sessionId: before });
    const newToken = tokenFor(s.alice, { sessionId: after });

    active.delete(before); // l'accesso chiude la sessione precedente (retireExistingSession)

    expect((await call(s, oldToken)).status).toBe(401);
    expect((await call(s, newToken)).status).not.toBe(401);
  });

  it("'esci dagli altri dispositivi' chiude le altre sessioni e lascia viva la corrente", async () => {
    const s = await newScenario();
    const [current, laptop, phone] = [uuid(), uuid(), uuid()];
    const active = new Set([current, laptop, phone]);
    withSessions(s, active);
    active.delete(laptop);
    active.delete(phone); // signOut({ scope: "others" })

    expect((await call(s, tokenFor(s.alice, { sessionId: laptop }))).status).toBe(401);
    expect((await call(s, tokenFor(s.alice, { sessionId: phone }))).status).toBe(401);
    expect((await call(s, tokenFor(s.alice, { sessionId: current }))).status).not.toBe(401);
  });

  it("la revoca di Alice non tocca la sessione di Bob", async () => {
    const s = await newScenario();
    const [a, b] = [uuid(), uuid()];
    const active = new Set([b]); // quella di Alice è chiusa
    withSessions(s, active);
    expect((await call(s, tokenFor(s.alice, { sessionId: a }))).status).toBe(401);
    expect((await call(s, tokenFor(s.bob, { sessionId: b }))).status).not.toBe(401);
  });

  it.each([
    ["get-lessons", { action: "get", contextId: CTX }],
    ["user-data", { action: "get", key: "interests" }],
    ["save-event", { action: "list" }],
    ["chat", { contextId: CTX, message: "ciao" }],
    ["study-tutor", { contextId: CTX, message: "ciao" }],
    ["generate-exercises", { contextId: CTX }],
    ["interrogazione", { contextId: CTX }],
  ])("%s: token di sessione chiusa respinto come l'assenza di token, senza chiamate in uscita", async (fn, body) => {
    const s = await newScenario();
    withSessions(s, new Set()); // nessuna sessione attiva
    const stale = await s.call(fn, { rawToken: tokenFor(s.alice, { sessionId: uuid() }), body });
    const none = await s.call(fn, { body });
    expect(stale.status).toBe(none.status);
    expect(stale.status).toBeGreaterThanOrEqual(400);
    expect(stale.json).toEqual(none.json);
    expect(s.fetchCalls).toEqual([]);
  });
});

describe("pre-login: niente che valga come sessione", () => {
  it("senza token, con la chiave anon o con un JWT di ruolo anon (senza sub) → 401", async () => {
    const s = await newScenario();
    withSessions(s, new Set());
    const anonJwt = btoa(JSON.stringify({ role: "anon", iss: "supabase" })); // niente `sub`
    for (const token of [undefined, "anon-key-test", anonJwt, "not-a-token"]) {
      expect((await call(s, token)).status, String(token)).toBe(401);
    }
    expect(sessionChecks(s)).toEqual([]); // nessun UUID di sessione da controllare
  });

  it("un `session_id` scelto dal chiamante non può 'ereditare' una sessione viva senza una firma valida", async () => {
    const s = await newScenario();
    const liveSession = uuid();
    withSessions(s, new Set([liveSession]));
    // token non firmato/mal formato che cita una sessione viva di Alice
    expect((await call(s, `${btoa(JSON.stringify({ session_id: liveSession }))}.x.y`)).status).toBe(401);
    expect((await call(s, liveSession)).status).toBe(401);
  });
});

describe("compatibilità e robustezza del controllo", () => {
  it("token senza session_id (legacy): accettato, nessuna query di sessione", async () => {
    const s = await newScenario();
    withSessions(s, new Set());
    expect((await call(s, tokenFor(s.alice))).status).not.toBe(401);
    expect(sessionChecks(s)).toEqual([]);
  });

  it("session_id non-UUID: non arriva al database", async () => {
    const s = await newScenario();
    withSessions(s, new Set());
    const weird = btoa(JSON.stringify({ sub: s.alice.id, email: s.alice.email, session_id: "1; drop table x" }));
    await call(s, weird);
    expect(sessionChecks(s)).toEqual([]);
  });

  it("funzione non ancora creata o errore del database: fail-open (come prima della modifica)", async () => {
    const s = await newScenario(); // nessun handler rpc registrato = funzione assente
    expect((await call(s, tokenFor(s.alice, { sessionId: uuid() }))).status).not.toBe(401);

    const s2 = await newScenario();
    s2.db.rpcHandlers.is_auth_session_active = () => {
      throw new Error("connection reset");
    };
    expect((await call(s2, tokenFor(s2.alice, { sessionId: uuid() }))).status).not.toBe(401);
  });

  it("l'esito 'attiva' è ricordato per una finestra breve, poi si ricontrolla", async () => {
    const s = await newScenario();
    const sid = uuid();
    const active = new Set([sid]);
    withSessions(s, active);
    const token = tokenFor(s.alice, { sessionId: sid });
    vi.useFakeTimers({ toFake: ["Date"] });

    await call(s, token);
    await call(s, token);
    expect(sessionChecks(s)).toHaveLength(1); // seconda richiesta servita dalla memoria

    active.delete(sid);
    vi.setSystemTime(Date.now() + 5_000);
    expect((await call(s, token)).status).not.toBe(401); // dentro la finestra (documentata, ≤ 15 s)
    vi.setSystemTime(Date.now() + 20_000);
    expect((await call(s, token)).status).toBe(401); // fuori: la revoca vale
  });

  it("una sessione respinta non resta in memoria come valida", async () => {
    const s = await newScenario();
    const sid = uuid();
    const active = new Set<string>();
    withSessions(s, active);
    const token = tokenFor(s.alice, { sessionId: sid });
    expect((await call(s, token)).status).toBe(401);
    active.add(sid); // (caso teorico) la sessione compare: il rifiuto non era in cache
    expect((await call(s, token)).status).not.toBe(401);
  });
});
