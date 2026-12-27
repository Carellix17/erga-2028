/**
 * @vitest-environment node
 *
 * Collaudo (PGlite) della migrazione 20261227120000_lock_remaining_privilege_fields.
 * Un utente normale (`authenticated`) non può scrivere abbonamenti, esiti del
 * controllo età né il flag is_demo, per sé o per un altro account. Il
 * service_role (webhook, Edge Function, operatore) resta l'unico workflow
 * autorizzato.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const migrationSql = fs.readFileSync(
  path.join(root, "supabase/migrations/20261227120000_lock_remaining_privilege_fields.sql"),
  "utf8",
);

const migration2Sql = fs.readFileSync(
  path.join(root, "supabase/migrations/20261227130000_study_contexts_revoke_ddl_privileges.sql"),
  "utf8",
);

const migration3Sql = fs.readFileSync(
  path.join(root, "supabase/migrations/20261227140000_study_contexts_revoke_cover_update.sql"),
  "utf8",
);

const ALICE = "00000000-0000-0000-0000-00000000000a";
const BOB = "00000000-0000-0000-0000-00000000000b";

// Stato live PRIMA della migrazione: privilegi di default di Supabase.
const setupSql = `
CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif((nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'), '')::uuid $$;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN NOINHERIT; END IF;
END $$;
ALTER ROLE service_role BYPASSRLS;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;

CREATE TABLE public.subscriptions (user_id text NOT NULL, status text NOT NULL, current_period_end timestamptz);
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own" ON public.subscriptions FOR SELECT TO authenticated USING (user_id = auth.uid()::text);
-- Come sul live, anche se le policy di scrittura sono per service_role, il grant c'è.

CREATE TABLE public.user_age_checks (user_id uuid PRIMARY KEY, is_14_plus boolean NOT NULL);
ALTER TABLE public.user_age_checks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own" ON public.user_age_checks FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.demo_rate_limits (ip_hash text PRIMARY KEY, request_count int NOT NULL DEFAULT 0);
ALTER TABLE public.demo_rate_limits ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.study_contexts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL, file_name text, cover_image_url text,
  is_demo boolean NOT NULL DEFAULT false
);
ALTER TABLE public.study_contexts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "ins" ON public.study_contexts FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid()::text);
CREATE POLICY "upd" ON public.study_contexts FOR UPDATE TO authenticated USING (user_id = auth.uid()::text);
CREATE POLICY "sel" ON public.study_contexts FOR SELECT TO authenticated USING (user_id = auth.uid()::text);
`;

let db: PGlite;

async function as<T>(role: "anon" | "authenticated" | "service_role", sub: string | null, fn: () => Promise<T>): Promise<T> {
  await db.query("SELECT set_config('request.jwt.claims', $1, false)", [JSON.stringify(sub ? { role, sub } : { role })]);
  await db.exec(`SET ROLE ${role}`);
  try {
    return await fn();
  } finally {
    await db.exec("RESET ROLE");
    await db.query("SELECT set_config('request.jwt.claims', '', false)");
  }
}
const rows = async <T extends Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
const denied = /permission denied/i;

describe("migrazione: gli ultimi campi di privilegio sono solo del server", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(setupSql);
    await db.exec(migrationSql);
    await db.exec(migrationSql); // idempotente
    await db.exec(migration2Sql);
    await db.exec(migration2Sql);
    await db.exec(migration3Sql);
    await db.exec(migration3Sql);
  }, 30_000);
  afterAll(async () => { await db.close(); });
  beforeEach(async () => {
    await db.exec("RESET ROLE");
    await db.exec("DELETE FROM public.subscriptions; DELETE FROM public.user_age_checks; DELETE FROM public.study_contexts");
  });

  describe("subscriptions (stato Pro)", () => {
    it("un utente non si crea un abbonamento attivo, né per sé né per un altro", async () => {
      for (const target of [ALICE, BOB]) {
        await expect(as("authenticated", ALICE, () =>
          db.query("INSERT INTO public.subscriptions (user_id, status) VALUES ($1, 'active')", [target]))).rejects.toThrow(denied);
      }
      expect(await rows("SELECT 1 FROM public.subscriptions")).toHaveLength(0);
    });

    it("non modifica né cancella abbonamenti esistenti", async () => {
      await db.query("INSERT INTO public.subscriptions (user_id, status) VALUES ($1, 'canceled')", [ALICE]);
      await expect(as("authenticated", ALICE, () =>
        db.query("UPDATE public.subscriptions SET status = 'active' WHERE user_id = $1", [ALICE]))).rejects.toThrow(denied);
      await expect(as("authenticated", ALICE, () =>
        db.query("DELETE FROM public.subscriptions WHERE user_id = $1", [ALICE]))).rejects.toThrow(denied);
      await expect(as("authenticated", ALICE, () => db.query("TRUNCATE public.subscriptions"))).rejects.toThrow(denied);
      expect((await rows<{ status: string }>("SELECT status FROM public.subscriptions"))[0].status).toBe("canceled");
    });

    it("legge il proprio abbonamento ma non quello di Bob; anon non vede righe", async () => {
      await db.query("INSERT INTO public.subscriptions (user_id, status) VALUES ($1,'active'),($2,'active')", [ALICE, BOB]);
      const mine = await as("authenticated", ALICE, () => db.query("SELECT user_id FROM public.subscriptions"));
      expect(mine.rows).toEqual([{ user_id: ALICE }]);
      const anon = await as("anon", null, () => db.query("SELECT 1 FROM public.subscriptions"));
      expect(anon.rows).toHaveLength(0); // (il REVOKE per anon è della migrazione precedente: qui ferma la RLS)
    });

    it("il service_role (webhook pagamenti) può ancora scrivere", async () => {
      await as("service_role", null, () => db.query("INSERT INTO public.subscriptions (user_id, status) VALUES ($1,'active')", [ALICE]));
      expect(await rows("SELECT 1 FROM public.subscriptions")).toHaveLength(1);
    });
  });

  describe("user_age_checks e demo_rate_limits", () => {
    it("authenticated non scrive esiti del controllo età (per sé o per Bob)", async () => {
      for (const target of [ALICE, BOB]) {
        await expect(as("authenticated", ALICE, () =>
          db.query("INSERT INTO public.user_age_checks (user_id, is_14_plus) VALUES ($1, true)", [target]))).rejects.toThrow(denied);
      }
    });
    it("authenticated non tocca i contatori della demo", async () => {
      await expect(as("authenticated", ALICE, () =>
        db.query("INSERT INTO public.demo_rate_limits (ip_hash) VALUES ('x')"))).rejects.toThrow(denied);
      await expect(as("authenticated", ALICE, () => db.query("SELECT 1 FROM public.demo_rate_limits"))).rejects.toThrow(denied);
    });
    it("il service_role scrive entrambe", async () => {
      await as("service_role", null, async () => {
        await db.query("INSERT INTO public.user_age_checks (user_id, is_14_plus) VALUES ($1, true)", [ALICE]);
        await db.query("INSERT INTO public.demo_rate_limits (ip_hash) VALUES ('x')");
      });
    });
  });

  describe("study_contexts.is_demo", () => {
    it("un utente non crea un contesto proprio e non lo marca demo", async () => {
      await expect(as("authenticated", ALICE, () =>
        db.query("INSERT INTO public.study_contexts (user_id, is_demo) VALUES ($1, true)", [ALICE]))).rejects.toThrow(denied);
      await expect(as("authenticated", ALICE, () =>
        db.query("INSERT INTO public.study_contexts (user_id) VALUES ($1)", [ALICE]))).rejects.toThrow(denied);
    });

    it("non porta a demo un contesto esistente (proprio o di Bob)", async () => {
      await db.query("INSERT INTO public.study_contexts (user_id, file_name) VALUES ($1,'a'),($2,'b')", [ALICE, BOB]);
      await expect(as("authenticated", ALICE, () =>
        db.query("UPDATE public.study_contexts SET is_demo = true WHERE user_id = $1", [ALICE]))).rejects.toThrow(denied);
      await expect(as("authenticated", ALICE, () =>
        db.query("UPDATE public.study_contexts SET user_id = $1 WHERE user_id = $2", [ALICE, BOB]))).rejects.toThrow(denied);
      const bob = await as("authenticated", ALICE, () =>
        db.query("UPDATE public.study_contexts SET file_name = 'hack' WHERE user_id = $1", [BOB]));
      expect(bob.affectedRows).toBe(0);
      expect(await rows("SELECT 1 FROM public.study_contexts WHERE is_demo")).toHaveLength(0);
    });

    it("anche se un grant tornasse, il trigger riporta is_demo al valore del server", async () => {
      await db.exec("GRANT INSERT, UPDATE ON public.study_contexts TO authenticated");
      try {
        await as("authenticated", ALICE, () =>
          db.query("INSERT INTO public.study_contexts (user_id, is_demo) VALUES ($1, true)", [ALICE]));
        expect(await rows("SELECT 1 FROM public.study_contexts WHERE is_demo")).toHaveLength(0);
        await as("authenticated", ALICE, () =>
          db.query("UPDATE public.study_contexts SET is_demo = true WHERE user_id = $1", [ALICE]));
        expect(await rows("SELECT 1 FROM public.study_contexts WHERE is_demo")).toHaveLength(0);
      } finally {
        await db.exec("REVOKE INSERT, UPDATE ON public.study_contexts FROM authenticated");
        await db.exec("GRANT UPDATE (file_name) ON public.study_contexts TO authenticated");
      }
    });

    it("l'utente legittimo rinomina il corso; la copertina la scrive solo il server", async () => {
      await db.query("INSERT INTO public.study_contexts (user_id, file_name) VALUES ($1,'a')", [ALICE]);
      await expect(as("authenticated", ALICE, () =>
        db.query("UPDATE public.study_contexts SET cover_image_url = 'https://x/y.jpg' WHERE user_id = $1", [ALICE]))).rejects.toThrow(denied);
      await as("authenticated", ALICE, () =>
        db.query("UPDATE public.study_contexts SET file_name = 'Storia' WHERE user_id = $1", [ALICE]));
      const [c] = await rows<{ file_name: string; is_demo: boolean }>("SELECT file_name, is_demo FROM public.study_contexts");
      expect(c).toEqual({ file_name: "Storia", is_demo: false });
    });

    it("il service_role (Edge Function / operatore) crea e marca demo", async () => {
      await as("service_role", null, () =>
        db.query("INSERT INTO public.study_contexts (user_id, is_demo) VALUES ($1, true)", [ALICE]));
      expect(await rows("SELECT 1 FROM public.study_contexts WHERE is_demo")).toHaveLength(1);
    });
  });

  it("authenticated non ha TRUNCATE, TRIGGER, REFERENCES su study_contexts", async () => {
    for (const priv of ["TRUNCATE", "TRIGGER", "REFERENCES"]) {
      const [r] = await rows<{ ok: boolean }>(`SELECT has_table_privilege('authenticated','public.study_contexts','${priv}') ok`);
      expect(r.ok, priv).toBe(false);
    }
    await expect(as("authenticated", ALICE, () => db.query("TRUNCATE public.study_contexts"))).rejects.toThrow(denied);
    const [d] = await rows<{ ok: boolean }>("SELECT has_table_privilege('authenticated','public.study_contexts','DELETE') ok");
    expect(d.ok).toBe(true); // il DELETE dei propri corsi resta
  });

  it("la funzione trigger non è eseguibile dai client", async () => {
    const [r] = await rows<{ a: boolean; b: boolean }>(
      "SELECT has_function_privilege('authenticated','public.prevent_privileged_context_flags()','EXECUTE') a, has_function_privilege('anon','public.prevent_privileged_context_flags()','EXECUTE') b");
    expect(r).toEqual({ a: false, b: false });
  });
});
