/**
 * @vitest-environment node
 *
 * Collaudo (PGlite) della migrazione 20261228090000_least_privilege_grants:
 * anon/authenticated non hanno TRUNCATE/REFERENCES/TRIGGER, né sulle tabelle
 * esistenti né su quelle create dopo, e le SECURITY DEFINER hanno search_path.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migration = fs.readFileSync(path.join(root, "supabase/migrations/20261228090000_least_privilege_grants.sql"), "utf8");

const setup = `
DO $$ BEGIN
  CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
CREATE TABLE public.notes (id int PRIMARY KEY, user_id text);
GRANT ALL ON public.notes TO anon, authenticated, service_role;
CREATE FUNCTION public.definer_no_path() RETURNS int LANGUAGE sql SECURITY DEFINER AS $f$ SELECT 1 $f$;
CREATE FUNCTION public.definer_with_path() RETURNS int LANGUAGE sql SECURITY DEFINER SET search_path = pg_temp AS $f$ SELECT 1 $f$;
`;

let db: PGlite;
const priv = async (role: string, table: string, p: string) =>
  (await db.query<{ ok: boolean }>("SELECT has_table_privilege($1, $2, $3) AS ok", [role, table, p])).rows[0].ok;

describe("migrazione: privilegi minimi", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(setup);
    await db.exec(migration);
    await db.exec(migration); // idempotente
  }, 30_000);
  afterAll(async () => { await db.close(); });

  it("tabelle esistenti: niente TRUNCATE/REFERENCES/TRIGGER per anon e authenticated", async () => {
    for (const role of ["anon", "authenticated"]) {
      for (const p of ["TRUNCATE", "REFERENCES", "TRIGGER"]) expect(await priv(role, "public.notes", p), `${role} ${p}`).toBe(false);
    }
    expect(await priv("authenticated", "public.notes", "SELECT")).toBe(true); // il resto resta alla RLS
    expect(await priv("service_role", "public.notes", "TRUNCATE")).toBe(true);
  });

  it("tabelle create dopo la migrazione non ereditano i privilegi", async () => {
    await db.exec("CREATE TABLE public.later (id int)");
    for (const p of ["TRUNCATE", "REFERENCES", "TRIGGER"]) expect(await priv("authenticated", "public.later", p)).toBe(false);
  });

  it("authenticated non può svuotare una tabella", async () => {
    await db.exec("INSERT INTO public.notes VALUES (1,'a')");
    await db.exec("SET ROLE authenticated");
    try {
      await expect(db.exec("TRUNCATE public.notes")).rejects.toThrow(/permission denied/i);
    } finally { await db.exec("RESET ROLE"); }
    expect((await db.query("SELECT 1 FROM public.notes")).rows).toHaveLength(1);
  });

  it("le SECURITY DEFINER senza search_path ne ricevono uno", async () => {
    const r = await db.query<{ proname: string; proconfig: string[] | null }>(
      "SELECT proname, proconfig FROM pg_proc WHERE proname IN ('definer_no_path','definer_with_path') ORDER BY 1");
    const byName = Object.fromEntries(r.rows.map((x) => [x.proname, x.proconfig]));
    expect(byName.definer_no_path).toContain("search_path=public");
    expect(byName.definer_with_path).toContain("search_path=pg_temp"); // non sovrascritta
  });
});
