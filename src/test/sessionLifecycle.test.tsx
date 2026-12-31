import fs from "node:fs";
import path from "node:path";
import { act, render, waitFor } from "@testing-library/react";
import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const authMocks = vi.hoisted(() => {
  const callbacks: Array<(event: string, session: unknown) => void> = [];
  return {
    callbacks,
    getSession: vi.fn(),
    invoke: vi.fn(),
    onAuthStateChange: vi.fn((callback: (event: string, session: unknown) => void) => {
      callbacks.push(callback);
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    }),
  };
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getSession: authMocks.getSession, onAuthStateChange: authMocks.onAuthStateChange },
    functions: { invoke: authMocks.invoke },
  },
}));

import { AuthProvider } from "@/contexts/AuthContext";
import { completeOAuthSignIn } from "@/lib/auth";
import {
  QUERY_CACHE_STORAGE_KEY,
  purgeUserScopedState,
  registerSessionPurger,
  retireExistingSession,
} from "@/lib/sessionLifecycle";

const session = (userId: string) =>
  ({
    access_token: `access-${userId}`,
    refresh_token: `refresh-${userId}`,
    user: { id: userId, email: `${userId}@example.test`, created_at: "2020-01-01T00:00:00Z", user_metadata: {} },
  }) as unknown as Session;

/** Client finto che registra l'ordine delle chiamate di autenticazione. */
function fakeClient(existing: Session | null, opts: { signOutFails?: boolean; getSessionFails?: boolean } = {}) {
  const calls: string[] = [];
  const signOut = vi.fn(async (o?: { scope?: string }) => {
    calls.push(`signOut:${o?.scope ?? "global"}`);
    if (opts.signOutFails) throw new Error("rete assente");
    existing = null;
    return { error: null };
  });
  const getSession = vi.fn(async () => {
    calls.push("getSession");
    if (opts.getSessionFails) throw new Error("storage rotto");
    return { data: { session: existing }, error: null };
  });
  const setSession = vi.fn(async () => {
    calls.push("setSession");
    return { data: {}, error: null };
  });
  const client = { auth: { getSession, signOut, setSession } } as unknown as SupabaseClient;
  return { client, calls, signOut, setSession };
}

describe("retireExistingSession: l'accesso non eredita la sessione di prima", () => {
  it("con una sessione già aperta la chiude SUL SERVER (solo quella) e ripulisce", async () => {
    const purge = vi.fn();
    const off = registerSessionPurger(purge);
    const { client, signOut } = fakeClient(session("alice"));
    expect(await retireExistingSession(client)).toBe(true);
    expect(signOut).toHaveBeenCalledTimes(1);
    expect(signOut).toHaveBeenCalledWith({ scope: "local" }); // non "global": gli altri dispositivi restano
    expect(purge).toHaveBeenCalledTimes(1);
    off();
  });

  it("senza sessione non chiama signOut e non svuota nulla", async () => {
    const purge = vi.fn();
    const off = registerSessionPurger(purge);
    const { client, signOut } = fakeClient(null);
    expect(await retireExistingSession(client)).toBe(false);
    expect(signOut).not.toHaveBeenCalled();
    expect(purge).not.toHaveBeenCalled();
    off();
  });

  it("non lancia mai: storage rotto o rete assente non bloccano l'accesso", async () => {
    await expect(retireExistingSession(fakeClient(null, { getSessionFails: true }).client)).resolves.toBe(false);
    await expect(retireExistingSession(fakeClient(session("alice"), { signOutFails: true }).client)).resolves.toBe(false);
    // client senza i metodi (mock di test): stesso comportamento
    await expect(retireExistingSession({ auth: {} } as unknown as SupabaseClient)).resolves.toBe(false);
  });

  it("un purger che fallisce non ferma gli altri", async () => {
    const after = vi.fn();
    const offA = registerSessionPurger(() => { throw new Error("boom"); });
    const offB = registerSessionPurger(after);
    await purgeUserScopedState();
    expect(after).toHaveBeenCalled();
    offA(); offB();
  });
});

describe("completeOAuthSignIn: la sessione precedente viene chiusa PRIMA di scriverne una nuova", () => {
  it("ordine: getSession → signOut(local) → setSession", async () => {
    const { client, calls, setSession } = fakeClient(session("alice"));
    await completeOAuthSignIn({ tokens: { access_token: "a-bob", refresh_token: "r-bob" } }, client);
    expect(calls).toEqual(["getSession", "signOut:local", "setSession"]);
    expect(setSession).toHaveBeenCalledWith({ access_token: "a-bob", refresh_token: "r-bob" });
  });

  it("senza sessione precedente scrive solo la nuova", async () => {
    const { client, calls } = fakeClient(null);
    await completeOAuthSignIn({ tokens: { access_token: "a", refresh_token: "r" } }, client);
    expect(calls).toEqual(["getSession", "setSession"]);
  });
});

describe("AuthProvider: uscita e cambio account svuotano i dati dell'utente precedente", () => {
  let purge: ReturnType<typeof vi.fn>;
  let off: () => void;
  beforeEach(() => {
    authMocks.callbacks.length = 0;
    authMocks.getSession.mockResolvedValue({ data: { session: null } });
    purge = vi.fn();
    off = registerSessionPurger(purge);
  });
  afterEach(() => off());

  async function mount() {
    render(<AuthProvider><div /></AuthProvider>);
    await waitFor(() => expect(authMocks.callbacks.length).toBe(1));
    const emit = (event: string, s: Session | null) => act(async () => authMocks.callbacks[0](event, s));
    return emit;
  }

  it("SIGNED_OUT svuota", async () => {
    const emit = await mount();
    await emit("INITIAL_SESSION", session("alice"));
    expect(purge).not.toHaveBeenCalled();
    await emit("SIGNED_OUT", null);
    await waitFor(() => expect(purge).toHaveBeenCalledTimes(1));
  });

  it("un altro utente nello stesso browser (es. altra scheda) svuota", async () => {
    const emit = await mount();
    await emit("INITIAL_SESSION", session("alice"));
    await emit("SIGNED_IN", session("bob"));
    await waitFor(() => expect(purge).toHaveBeenCalledTimes(1));
  });

  it("stesso utente (rinnovo token, nuova scheda) NON svuota la dispensa", async () => {
    const emit = await mount();
    await emit("INITIAL_SESSION", session("alice"));
    await emit("TOKEN_REFRESHED", session("alice"));
    await emit("SIGNED_IN", session("alice"));
    expect(purge).not.toHaveBeenCalled();
  });

  it("primo accesso dopo un'uscita (nessun utente precedente) non svuota di nuovo", async () => {
    const emit = await mount();
    await emit("SIGNED_OUT", null);
    await waitFor(() => expect(purge).toHaveBeenCalledTimes(1));
    await emit("SIGNED_IN", session("bob"));
    expect(purge).toHaveBeenCalledTimes(1);
  });
});

describe("guardie sul sorgente", () => {
  const root = path.resolve(__dirname, "../..");
  const read = (p: string) => fs.readFileSync(path.join(root, p), "utf8");

  it("ogni punto che apre una sessione chiude prima quella vecchia", () => {
    const entries: [string, RegExp][] = [
      ["src/pages/Login.tsx", /auth\.signInWithPassword\(/],
      ["src/pages/Login.tsx", /auth\.signInWithOAuth\(/],
      ["src/pages/Registrati.tsx", /auth\.signUp\(/],
      ["src/pages/Registrati.tsx", /auth\.signInWithOAuth\(/],
      ["src/components/demo/DemoFlow.tsx", /auth\.signUp\(/],
      ["src/components/demo/DemoFlow.tsx", /auth\.signInWithPassword\(/],
      ["src/components/demo/DemoFlow.tsx", /auth\.signInWithOAuth\(/],
      ["src/lib/auth.ts", /auth\.setSession\(/],
    ];
    for (const [file, call] of entries) {
      const lines = read(file).split("\n");
      const at = lines.findIndex((l) => call.test(l));
      expect(at, `${file}: ${call}`).toBeGreaterThan(-1);
      const before = lines.slice(Math.max(0, at - 6), at).join("\n");
      expect(before, `${file}: ${call} senza retireExistingSession subito prima`).toContain("retireExistingSession(");
    }
  });

  it("nessun altro file apre sessioni a mano (setSession/signInWith*) fuori dai punti coperti", () => {
    const covered = new Set(["src/pages/Login.tsx", "src/pages/Registrati.tsx", "src/components/demo/DemoFlow.tsx", "src/lib/auth.ts"]);
    const skip = [/^src\/test\//, /^src\/visual-preview\//, /^src\/integrations\//];
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const name of fs.readdirSync(path.join(root, dir))) {
        const rel = `${dir}/${name}`;
        const stat = fs.statSync(path.join(root, rel));
        if (stat.isDirectory()) walk(rel);
        else if (/\.(ts|tsx)$/.test(name) && !skip.some((r) => r.test(rel)) && !covered.has(rel)) {
          if (/auth\.(setSession|signInWithPassword|signInWithOAuth|signInWithOtp|signInWithIdToken|verifyOtp)\(/.test(read(rel))) hits.push(rel);
        }
      }
    };
    walk("src");
    expect(hits, "nuovo punto di accesso: aggiungere retireExistingSession e questo test").toEqual([]);
  });

  it("la cache persistita usa la chiave condivisa e il purger la rimuove", () => {
    const app = read("src/App.tsx");
    expect(app).toContain("key: QUERY_CACHE_STORAGE_KEY");
    expect(app).toMatch(/registerSessionPurger\(\(\) => \{[\s\S]*queryClient\.clear\(\)[\s\S]*removeItem\(QUERY_CACHE_STORAGE_KEY\)/);
    expect(QUERY_CACHE_STORAGE_KEY).toBe("erga-query-dispensa-v1");
  });

  it("il logout lascia a signOut() il compito di chiudere TUTTE le sessioni (scope globale)", () => {
    const ctx = read("src/contexts/AuthContext.tsx");
    expect(ctx).toMatch(/await supabase\.auth\.signOut\(\);/);
  });
});
