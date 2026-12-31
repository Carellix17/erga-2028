/**
 * @vitest-environment node
 *
 * Collaudo (PGlite) della migrazione 20261231090000_is_auth_session_active:
 * la funzione vede auth.sessions, rispetta not_after e la possono chiamare
 * solo le Edge Function (service_role).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migration = fs.readFileSync(path.join(root, "supabase/migrations/20261231090000_is_auth_session_active.sql"), "utf8");

const LIVE = "11111111-1111-1111-1111-111111111111";
const GONE = "22222222-2222-2222-2222-222222222222";
const EXPIRED = "33333333-3333-3333-3333-333333333333";

const setup = `
DO $$ BEGIN
  CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
CREATE SCHEMA auth;
CREATE TABLE auth.sessions (id uuid PRIMARY KEY, user_id uuid, not_after timestamptz);
INSERT INTO auth.sessions VALUES ('${LIVE}', gen_random_uuid(), NULL),
                                 ('${EXPIRED}', gen_random_uuid(), now() - interval '1 minute');
`;

let db: PGlite;
const active = async (id: string) =>
  (await db.query<{ ok: boolean }>("SELECT public.is_auth_session_active($1::uuid) AS ok", [id])).rows[0].ok;

describe("migrazione: is_auth_session_active", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(setup);
    await db.exec(migration);
    await db.exec(migration); // idempotente
  }, 30_000);
  afterAll(async () => { await db.close(); });

  it("service_role: viva = true; chiusa o oltre not_after = false", async () => {
    await db.exec("SET ROLE service_role");
    try {
      expect(await active(LIVE)).toBe(true);
      expect(await active(GONE)).toBe(false);
      expect(await active(EXPIRED)).toBe(false);
    } finally { await db.exec("RESET ROLE"); }
  });

  it("una sessione cancellata (logout) smette subito di essere attiva", async () => {
    await db.exec("SET ROLE service_role");
    try {
      expect(await active(LIVE)).toBe(true);
    } finally { await db.exec("RESET ROLE"); }
    await db.exec(`DELETE FROM auth.sessions WHERE id = '${LIVE}'`);
    await db.exec("SET ROLE service_role");
    try {
      expect(await active(LIVE)).toBe(false);
    } finally { await db.exec("RESET ROLE"); }
  });

  it.each(["anon", "authenticated"])("%s non può chiamarla (non deve fare da oracolo di sessioni)", async (role) => {
    await db.exec(`SET ROLE ${role}`);
    try {
      await expect(active(GONE)).rejects.toThrow(/permission denied/i);
    } finally { await db.exec("RESET ROLE"); }
  });

  it("è SECURITY DEFINER con search_path fisso", async () => {
    const r = await db.query<{ prosecdef: boolean; proconfig: string[] | null }>(
      "SELECT prosecdef, proconfig FROM pg_proc WHERE proname = 'is_auth_session_active'",
    );
    expect(r.rows[0].prosecdef).toBe(true);
    expect(r.rows[0].proconfig?.some((c) => c.startsWith("search_path="))).toBe(true);
  });
});
