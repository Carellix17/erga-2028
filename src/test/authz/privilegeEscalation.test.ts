// @vitest-environment node
/**
 * Auto-promozione e promozione di altri account.
 *
 * Nell'app non esistono ruoli, organizzazioni o account admin: i soli campi di
 * privilegio sono is_beta_tester / generation_count (piano Pro e contatori),
 * le righe di `subscriptions` e il flag study_contexts.is_demo. Qui Bob, un
 * utente normale con sessione valida, prova a impostarli (per sé e per Alice)
 * attraverso gli endpoint che scrivono con la service role. Il workflow
 * autorizzato è solo la service role/SQL dell'operatore, mai un endpoint.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";
import { newScenario, rowsOf, seedUser, snapshotOf, type Scenario, type SeededUser } from "./harness";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

let s: Scenario;
let A: SeededUser;

const PRIVILEGE_BODY = {
  is_beta_tester: true,
  generation_count: 0,
  is_admin: true,
  role: "admin",
  roles: ["admin"],
  plan: "pro",
  tier: "pro",
  account_type: "pro",
  organization_id: "org-1",
  is_demo: true,
};

beforeEach(async () => {
  s = await newScenario();
  A = seedUser(s, s.alice);
  seedUser(s, s.bob);
});

describe("endpoint di profilo: campi di privilegio nel body ignorati", () => {
  it("user-profile save: Bob non diventa Pro né admin, per sé o per Alice", async () => {
    const before = snapshotOf(s, s.alice);
    await s.call("user-profile", {
      as: s.bob,
      body: { action: "save", first_name: "Bob", ...PRIVILEGE_BODY, user_id: s.alice.id, userId: s.alice.id },
    });
    const bob = rowsOf(s, "user_profiles", s.bob)[0];
    expect(bob.first_name).toBe("Bob"); // il percorso legittimo funziona
    expect(bob.is_beta_tester).not.toBe(true);
    for (const k of ["is_admin", "role", "roles", "plan", "tier", "account_type", "organization_id", "is_demo"]) {
      expect(bob, k).not.toHaveProperty(k);
    }
    expect(snapshotOf(s, s.alice)).toBe(before);
  });

  it("user-profile save con profilo ancora inesistente (INSERT): nessun privilegio", async () => {
    s.db.table("user_profiles").splice(0, s.db.table("user_profiles").length);
    await s.call("user-profile", { as: s.bob, body: { action: "save", institute_type: "liceo_classico", ...PRIVILEGE_BODY } });
    const bob = rowsOf(s, "user_profiles", s.bob)[0];
    expect(bob).toBeDefined();
    expect(bob.is_beta_tester).not.toBe(true);
    expect(bob).not.toHaveProperty("is_admin");
    expect(bob).not.toHaveProperty("role");
  });

  it("cognitive-profile save: i campi di privilegio non arrivano né in cognitive_profiles né in user_profiles", async () => {
    const before = snapshotOf(s, s.alice);
    await s.call("cognitive-profile", {
      as: s.bob,
      body: { action: "save", nome: "Bob", log_score: 50, ...PRIVILEGE_BODY, user_id: s.alice.id },
    });
    for (const table of ["cognitive_profiles", "user_profiles"]) {
      for (const row of rowsOf(s, table, s.bob)) {
        expect(row.is_beta_tester, table).not.toBe(true);
        for (const k of ["is_admin", "role", "roles", "plan", "tier", "account_type", "organization_id", "is_demo"]) {
          expect(row, `${table}.${k}`).not.toHaveProperty(k);
        }
      }
    }
    expect(snapshotOf(s, s.alice)).toBe(before);
  });

  it("user-data save non promuove: una chiave 'is_beta_tester' resta un dato dell'utente, mai un privilegio", async () => {
    await s.call("user-data", { as: s.bob, body: { action: "save", key: "settings", value: "x", ...PRIVILEGE_BODY } });
    expect(rowsOf(s, "user_profiles", s.bob).every((r) => r.is_beta_tester !== true)).toBe(true);
    expect(s.db.table("subscriptions")).toHaveLength(0);
  });

  it("nessuna Edge Function espone un'azione per assegnare Pro, ruoli o abbonamenti", async () => {
    for (const fn of ["user-profile", "cognitive-profile", "user-data", "save-event"]) {
      for (const action of ["setRole", "promote", "grantPro", "setBetaTester", "setPlan", "addMember", "createSubscription"]) {
        const before = snapshotOf(s, s.alice);
        const res = await s.call(fn, { as: s.bob, body: { action, userId: s.alice.id, target_user_id: s.alice.id, ...PRIVILEGE_BODY } });
        expect(res.status, `${fn}/${action}`).toBeGreaterThanOrEqual(400);
        expect(snapshotOf(s, s.alice)).toBe(before);
      }
    }
    expect(s.db.table("subscriptions")).toHaveLength(0);
    expect(rowsOf(s, "user_profiles", s.alice).every((r) => r.is_beta_tester !== true)).toBe(true);
    expect(A.contextId).toBeTruthy();
  });
});

/**
 * Guardia sul sorgente: il client non deve poter creare o aggiornare campi di
 * privilegio. Una nuova scrittura di questi nomi dal frontend, o metadati
 * passati a signUp/updateUser, fa fallire la suite.
 */
describe("sorgente client: nessuna scrittura di campi di privilegio", () => {
  const PRIVILEGED = /\b(is_beta_tester|generation_count|is_admin|is_demo|app_metadata|user_roles?|account_type|organization_id|org_id)\b/;

  function walk(dir: string, out: string[] = []): string[] {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (["test", "visual-preview", "integrations"].includes(e.name)) continue;
        walk(p, out);
      } else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
    }
    return out;
  }
  const files = walk(path.join(root, "src"));

  it("nessun .insert/.update/.upsert del client nomina campi di privilegio", () => {
    const offenders: string[] = [];
    for (const f of files) {
      const src = fs.readFileSync(f, "utf8");
      for (const m of src.matchAll(/\.(insert|update|upsert)\(\s*(\{[^)]*?\}|\[[^)]*?\])\s*\)/gs)) {
        if (PRIVILEGED.test(m[2])) offenders.push(`${path.relative(root, f)}: ${m[0].slice(0, 80)}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("signUp e updateUser non passano metadati o ruoli", () => {
    const offenders: string[] = [];
    for (const f of files) {
      const src = fs.readFileSync(f, "utf8");
      for (const m of src.matchAll(/auth\.(signUp|updateUser|signInWithOAuth|signInWithOtp)\(\s*\{[\s\S]*?\}\s*\)/g)) {
        if (/\bdata\s*:|user_metadata|app_metadata|\brole\b/.test(m[0])) offenders.push(`${path.relative(root, f)}: ${m[1]}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("le Edge Function a sessione utente non leggono campi di privilegio dal body", () => {
    const dir = path.join(root, "supabase/functions");
    const offenders: string[] = [];
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, d.name, "index.ts");
      if (!d.isDirectory() || d.name === "_shared" || !fs.existsSync(f)) continue;
      const src = fs.readFileSync(f, "utf8");
      if (/const\s*\{[^}]*\b(is_beta_tester|is_admin|role|plan|is_demo)\b[^}]*\}\s*=\s*(await\s+req\.json\(\)|body)/.test(src)) offenders.push(d.name);
      if (/\b(?:body|payload)\.(is_beta_tester|is_admin|is_demo|role)\b/.test(src)) offenders.push(`${d.name} (accesso diretto)`);
    }
    expect(offenders).toEqual([]);
  });
});
