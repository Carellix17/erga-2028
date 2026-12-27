/**
 * @vitest-environment node
 *
 * Collaudo (PGlite) della migrazione 20261227090000_server_side_privilege_enforcement.
 * Dimostra che un utente normale (ruolo `authenticated`) non può, parlando
 * direttamente col database come fa PostgREST, promuoversi a Pro, scrivere le
 * impostazioni Pro del piano o eseguire funzioni privilegiate, e che `anon`
 * non ha alcun privilegio sulle tabelle. Il service_role resta onnipotente.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migrationSql = fs.readFileSync(
  path.join(root, "supabase/migrations/20261227090000_server_side_privilege_enforcement.sql"),
  "utf8",
);

const ALICE = "00000000-0000-0000-0000-00000000000a";
const BOB = "00000000-0000-0000-0000-00000000000b";

// Stato del database live PRIMA della migrazione (verificato con query sul
// catalogo): privilegi di default di Supabase, nessun trigger BEFORE INSERT.
const setupSql = `
CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'), '')::uuid $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN NOINHERIT; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN NOINHERIT; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN NOINHERIT; END IF;
END $$;
ALTER ROLE service_role BYPASSRLS; -- come su Supabase
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;

CREATE TABLE public.user_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL UNIQUE,
  institute_type text NOT NULL DEFAULT 'liceo_scientifico',
  subject_levels jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  first_name text DEFAULT '', last_name text DEFAULT '', nickname text DEFAULT '',
  age integer, school text DEFAULT '', avatar_url text DEFAULT '',
  is_beta_tester boolean NOT NULL DEFAULT false,
  generation_count integer NOT NULL DEFAULT 0,
  subject_goals jsonb NOT NULL DEFAULT '{}',
  has_completed_onboarding boolean NOT NULL DEFAULT false,
  last_studio_context_id uuid
);
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own select" ON public.user_profiles FOR SELECT TO authenticated USING (user_id = auth.uid()::text);
CREATE POLICY "own insert" ON public.user_profiles FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid()::text);
CREATE POLICY "own update" ON public.user_profiles FOR UPDATE TO authenticated USING (user_id = auth.uid()::text) WITH CHECK (user_id = auth.uid()::text);
CREATE POLICY "own delete" ON public.user_profiles FOR DELETE TO authenticated USING (user_id = auth.uid()::text);

-- Trigger UPDATE già presente sul database live.
CREATE OR REPLACE FUNCTION public.prevent_privileged_profile_updates() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF current_setting('request.jwt.claims', true) IS NOT NULL
     AND (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role') = 'service_role' THEN
    RETURN NEW;
  END IF;
  NEW.generation_count := OLD.generation_count;
  NEW.is_beta_tester := OLD.is_beta_tester;
  RETURN NEW;
END; $$;
CREATE TRIGGER prevent_privileged_profile_updates_trg BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_privileged_profile_updates();

CREATE TABLE public.subscriptions (
  user_id text NOT NULL, status text NOT NULL, current_period_end timestamptz
);
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.planner_settings (
  user_id text PRIMARY KEY,
  lessons_per_block integer NOT NULL DEFAULT 3,
  short_break_min integer NOT NULL DEFAULT 5,
  medium_break_min integer NOT NULL DEFAULT 10,
  long_break_min integer NOT NULL DEFAULT 20,
  daily_limit_school_min integer NOT NULL DEFAULT 180
);
ALTER TABLE public.planner_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own" ON public.planner_settings FOR ALL TO authenticated
  USING (user_id = auth.uid()::text) WITH CHECK (user_id = auth.uid()::text);

CREATE OR REPLACE FUNCTION public.user_is_pro(_user_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_profiles WHERE user_id = _user_id AND is_beta_tester = true)
  OR EXISTS (SELECT 1 FROM public.subscriptions WHERE user_id = _user_id AND status = 'active'
             AND (current_period_end IS NULL OR current_period_end > now()));
$$;
REVOKE EXECUTE ON FUNCTION public.user_is_pro(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.user_is_pro(text) TO service_role;

-- Funzione trigger SECURITY DEFINER come sul live: eseguibile da tutti (default).
CREATE OR REPLACE FUNCTION public.enforce_free_course_limit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$ BEGIN RETURN NEW; END; $$;
GRANT EXECUTE ON FUNCTION public.enforce_free_course_limit() TO anon, authenticated;
`;

let db: PGlite;

/** Esegue `fn` come farebbe PostgREST: ruolo del JWT + claims della sessione. */
async function as<T>(role: "anon" | "authenticated" | "service_role", sub: string | null, fn: () => Promise<T>): Promise<T> {
  const claims = JSON.stringify(sub ? { role, sub } : { role });
  await db.query("SELECT set_config('request.jwt.claims', $1, false)", [claims]);
  await db.exec(`SET ROLE ${role}`);
  try {
    return await fn();
  } finally {
    await db.exec("RESET ROLE");
    await db.query("SELECT set_config('request.jwt.claims', '', false)");
  }
}

async function rows<T extends Record<string, unknown>>(sql: string, params: unknown[] = []) {
  return (await db.query<T>(sql, params)).rows;
}

const canExecute = async (role: string, fn: string) =>
  (await rows<{ ok: boolean }>(`SELECT has_function_privilege('${role}', '${fn}', 'EXECUTE') AS ok`))[0].ok;

describe("migrazione: i privilegi li decide il server", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(setupSql);
    await db.exec(migrationSql);
    // Idempotente: rieseguirla non deve rompere nulla.
    await db.exec(migrationSql);
  }, 30_000);

  afterAll(async () => {
    await db.close();
  });

  beforeEach(async () => {
    await db.exec("RESET ROLE");
    await db.exec("DELETE FROM public.planner_settings; DELETE FROM public.subscriptions; DELETE FROM public.user_profiles");
  });

  describe("auto-promozione a Pro da PostgREST", () => {
    it("INSERT del proprio profilo con is_beta_tester/generation_count è rifiutato dai grant di colonna", async () => {
      await expect(
        as("authenticated", ALICE, () =>
          db.query("INSERT INTO public.user_profiles (user_id, is_beta_tester) VALUES ($1, true)", [ALICE])),
      ).rejects.toThrow(/permission denied/i);
      await expect(
        as("authenticated", ALICE, () =>
          db.query("INSERT INTO public.user_profiles (user_id, generation_count) VALUES ($1, 99)", [ALICE])),
      ).rejects.toThrow(/permission denied/i);
      expect(await rows("SELECT 1 FROM public.user_profiles")).toHaveLength(0);
    });

    it("DELETE + INSERT del proprio profilo non permette di diventare Pro", async () => {
      await as("authenticated", ALICE, async () => {
        await db.query("INSERT INTO public.user_profiles (user_id, first_name) VALUES ($1, 'Alice')", [ALICE]);
        await db.query("DELETE FROM public.user_profiles WHERE user_id = $1", [ALICE]);
      });
      await expect(
        as("authenticated", ALICE, () =>
          db.query("INSERT INTO public.user_profiles (user_id, is_beta_tester) VALUES ($1, true)", [ALICE])),
      ).rejects.toThrow(/permission denied/i);
      expect(await rows("SELECT 1 FROM public.user_profiles WHERE is_beta_tester")).toHaveLength(0);
    });

    it("UPDATE delle colonne privilegiate è rifiutato", async () => {
      await db.query("INSERT INTO public.user_profiles (user_id) VALUES ($1)", [ALICE]);
      await expect(
        as("authenticated", ALICE, () =>
          db.query("UPDATE public.user_profiles SET is_beta_tester = true WHERE user_id = $1", [ALICE])),
      ).rejects.toThrow(/permission denied/i);
      await expect(
        as("authenticated", ALICE, () =>
          db.query("UPDATE public.user_profiles SET generation_count = 0 WHERE user_id = $1", [ALICE])),
      ).rejects.toThrow(/permission denied/i);
    });

    it("anche se un grant di colonna ricomparisse, i trigger forzano i valori (doppia cintura)", async () => {
      await db.exec("GRANT INSERT (is_beta_tester, generation_count), UPDATE (is_beta_tester, generation_count) ON public.user_profiles TO authenticated");
      try {
        await as("authenticated", ALICE, () =>
          db.query("INSERT INTO public.user_profiles (user_id, is_beta_tester, generation_count) VALUES ($1, true, 50)", [ALICE]));
        let [p] = await rows<{ is_beta_tester: boolean; generation_count: number }>(
          "SELECT is_beta_tester, generation_count FROM public.user_profiles WHERE user_id = $1", [ALICE]);
        expect(p).toEqual({ is_beta_tester: false, generation_count: 0 });

        await as("authenticated", ALICE, () =>
          db.query("UPDATE public.user_profiles SET is_beta_tester = true, generation_count = 7 WHERE user_id = $1", [ALICE]));
        [p] = await rows("SELECT is_beta_tester, generation_count FROM public.user_profiles WHERE user_id = $1", [ALICE]);
        expect(p).toEqual({ is_beta_tester: false, generation_count: 0 });
      } finally {
        await db.exec("REVOKE INSERT (is_beta_tester, generation_count), UPDATE (is_beta_tester, generation_count) ON public.user_profiles FROM authenticated");
      }
    });

    it("l'utente legittimo continua a creare e aggiornare il proprio profilo", async () => {
      await as("authenticated", ALICE, async () => {
        await db.query("INSERT INTO public.user_profiles (user_id, first_name, institute_type) VALUES ($1, 'Alice', 'liceo_classico')", [ALICE]);
        await db.query("UPDATE public.user_profiles SET nickname = 'Ali', has_completed_onboarding = true WHERE user_id = $1", [ALICE]);
      });
      const [p] = await rows<{ nickname: string; is_beta_tester: boolean }>(
        "SELECT nickname, is_beta_tester FROM public.user_profiles WHERE user_id = $1", [ALICE]);
      expect(p).toEqual({ nickname: "Ali", is_beta_tester: false });
    });

    it("Bob non modifica né legge il profilo di Alice", async () => {
      await db.query("INSERT INTO public.user_profiles (user_id, first_name) VALUES ($1, 'Alice')", [ALICE]);
      await as("authenticated", BOB, async () => {
        const upd = await db.query("UPDATE public.user_profiles SET first_name = 'x' WHERE user_id = $1", [ALICE]);
        expect(upd.affectedRows).toBe(0);
        expect((await db.query("SELECT 1 FROM public.user_profiles WHERE user_id = $1", [ALICE])).rows).toHaveLength(0);
      });
    });

    it("il service_role continua a poter assegnare Pro e contatori", async () => {
      await as("service_role", null, () =>
        db.query("INSERT INTO public.user_profiles (user_id, is_beta_tester, generation_count) VALUES ($1, true, 3)", [ALICE]));
      const [p] = await rows<{ is_beta_tester: boolean; generation_count: number }>(
        "SELECT is_beta_tester, generation_count FROM public.user_profiles WHERE user_id = $1", [ALICE]);
      expect(p).toEqual({ is_beta_tester: true, generation_count: 3 });
      await as("service_role", null, () =>
        db.query("UPDATE public.user_profiles SET generation_count = 4 WHERE user_id = $1", [ALICE]));
      expect((await rows<{ generation_count: number }>("SELECT generation_count FROM public.user_profiles"))[0].generation_count).toBe(4);
    });
  });

  describe("impostazioni Pro del piano", () => {
    const pro = `UPDATE public.planner_settings SET lessons_per_block = 6, short_break_min = 15, medium_break_min = 20, long_break_min = 40 WHERE user_id = $1`;

    it("un utente Free non scrive i campi Pro né in INSERT né in UPDATE", async () => {
      await as("authenticated", ALICE, () =>
        db.query("INSERT INTO public.planner_settings (user_id, lessons_per_block, long_break_min) VALUES ($1, 6, 40)", [ALICE]));
      let [s] = await rows<Record<string, number>>("SELECT * FROM public.planner_settings WHERE user_id = $1", [ALICE]);
      expect([s.lessons_per_block, s.long_break_min]).toEqual([3, 20]);

      await as("authenticated", ALICE, () => db.query(pro, [ALICE]));
      [s] = await rows("SELECT * FROM public.planner_settings WHERE user_id = $1", [ALICE]);
      expect([s.lessons_per_block, s.short_break_min, s.medium_break_min, s.long_break_min]).toEqual([3, 5, 10, 20]);
    });

    it("un utente Free continua a salvare i campi non Pro", async () => {
      await as("authenticated", ALICE, async () => {
        await db.query("INSERT INTO public.planner_settings (user_id) VALUES ($1)", [ALICE]);
        await db.query("UPDATE public.planner_settings SET daily_limit_school_min = 240 WHERE user_id = $1", [ALICE]);
      });
      const [s] = await rows<Record<string, number>>("SELECT daily_limit_school_min FROM public.planner_settings WHERE user_id = $1", [ALICE]);
      expect(s.daily_limit_school_min).toBe(240);
    });

    it("un utente Pro (abbonamento attivo) salva i campi Pro", async () => {
      await db.query("INSERT INTO public.subscriptions (user_id, status) VALUES ($1, 'active')", [ALICE]);
      await as("authenticated", ALICE, async () => {
        await db.query("INSERT INTO public.planner_settings (user_id) VALUES ($1)", [ALICE]);
        await db.query(pro, [ALICE]);
      });
      const [s] = await rows<Record<string, number>>("SELECT * FROM public.planner_settings WHERE user_id = $1", [ALICE]);
      expect([s.lessons_per_block, s.short_break_min, s.medium_break_min, s.long_break_min]).toEqual([6, 15, 20, 40]);
    });
  });

  describe("funzioni privilegiate", () => {
    it.each([
      "public.user_is_pro(text)",
      "public.enforce_free_course_limit()",
      "public.prevent_privileged_profile_inserts()",
      "public.enforce_planner_pro_columns()",
    ])("%s non è eseguibile da anon né da authenticated", async (fn) => {
      expect(await canExecute("anon", fn)).toBe(false);
      expect(await canExecute("authenticated", fn)).toBe(false);
    });

    it("authenticated non può chiamare user_is_pro come RPC", async () => {
      await expect(
        as("authenticated", BOB, () => db.query("SELECT public.user_is_pro($1)", [ALICE])),
      ).rejects.toThrow(/permission denied/i);
    });

    it("il service_role può ancora chiamare user_is_pro", async () => {
      await as("service_role", null, async () => {
        expect((await db.query<{ p: boolean }>("SELECT public.user_is_pro($1) AS p", [ALICE])).rows[0].p).toBe(false);
      });
    });
  });

  describe("anon: default-deny", () => {
    it("non ha alcun privilegio su nessuna tabella di public", async () => {
      const leaks = await rows<{ t: string }>(`
        SELECT c.relname AS t FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r'
          AND (has_table_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,DELETE')
               OR has_table_privilege('anon', c.oid, 'SELECT') OR has_table_privilege('anon', c.oid, 'INSERT')
               OR has_table_privilege('anon', c.oid, 'UPDATE') OR has_table_privilege('anon', c.oid, 'DELETE'))`);
      expect(leaks).toEqual([]);
    });

    it("una tabella creata dopo la migrazione non è accessibile ad anon", async () => {
      await db.exec("CREATE TABLE public.nuova_tabella (id int)");
      expect((await rows<{ ok: boolean }>("SELECT has_table_privilege('anon','public.nuova_tabella','SELECT') AS ok"))[0].ok).toBe(false);
      expect((await rows<{ ok: boolean }>("SELECT has_table_privilege('authenticated','public.nuova_tabella','SELECT') AS ok"))[0].ok).toBe(true);
    });

    it("anon non legge né scrive profili", async () => {
      await db.query("INSERT INTO public.user_profiles (user_id) VALUES ($1)", [ALICE]);
      await expect(as("anon", null, () => db.query("SELECT * FROM public.user_profiles"))).rejects.toThrow(/permission denied/i);
      await expect(
        as("anon", null, () => db.query("INSERT INTO public.user_profiles (user_id, is_beta_tester) VALUES ('x', true)")),
      ).rejects.toThrow(/permission denied/i);
    });
  });
});
