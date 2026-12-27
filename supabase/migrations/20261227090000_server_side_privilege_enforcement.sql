-- Autorizzazione lato server: nessun privilegio (Pro, contatori) si guadagna
-- scrivendo direttamente su PostgREST. Default-deny per anon.
--
-- Contesto: sul database live le migrazioni di hardening di user_profiles
-- (20260801213709) non risultavano applicate: authenticated poteva scrivere
-- is_beta_tester/generation_count e non esisteva il trigger BEFORE INSERT.
-- Con DELETE + INSERT del proprio profilo ci si poteva promuovere a Pro.
-- Questa migrazione è idempotente.

-- ── 1. user_profiles: solo le colonne non privilegiate sono scrivibili ──────
REVOKE INSERT, UPDATE ON public.user_profiles FROM PUBLIC, anon, authenticated;

GRANT INSERT (id, user_id, institute_type, subject_levels, subject_goals,
              first_name, last_name, nickname, age, school, avatar_url,
              has_completed_onboarding, last_studio_context_id,
              created_at, updated_at)
  ON public.user_profiles TO authenticated;

GRANT UPDATE (institute_type, subject_levels, subject_goals,
              first_name, last_name, nickname, age, school, avatar_url,
              has_completed_onboarding, last_studio_context_id, updated_at)
  ON public.user_profiles TO authenticated;

GRANT ALL ON public.user_profiles TO service_role;

-- ── 2. Trigger BEFORE INSERT (cintura + bretelle, come già per l'UPDATE) ────
CREATE OR REPLACE FUNCTION public.prevent_privileged_profile_inserts()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF current_setting('request.jwt.claims', true) IS NOT NULL
     AND current_setting('request.jwt.claims', true) <> ''
     AND (current_setting('request.jwt.claims', true)::jsonb ->> 'role') = 'service_role' THEN
    RETURN NEW;
  END IF;
  NEW.generation_count := 0;
  NEW.is_beta_tester := false;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_privileged_profile_inserts_trg ON public.user_profiles;
CREATE TRIGGER prevent_privileged_profile_inserts_trg
  BEFORE INSERT ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_privileged_profile_inserts();

REVOKE EXECUTE ON FUNCTION public.prevent_privileged_profile_inserts() FROM PUBLIC, anon, authenticated;

-- ── 3. planner_settings: i campi Pro li decide il server, non il client ─────
-- Lato client usePlannerSettings li blocca per i Free, ma la tabella è
-- scrivibile direttamente: qui il vincolo diventa reale.
CREATE OR REPLACE FUNCTION public.enforce_planner_pro_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF current_setting('request.jwt.claims', true) IS NOT NULL
     AND current_setting('request.jwt.claims', true) <> ''
     AND (current_setting('request.jwt.claims', true)::jsonb ->> 'role') = 'service_role' THEN
    RETURN NEW;
  END IF;

  IF public.user_is_pro(NEW.user_id) THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    NEW.lessons_per_block := OLD.lessons_per_block;
    NEW.short_break_min   := OLD.short_break_min;
    NEW.medium_break_min  := OLD.medium_break_min;
    NEW.long_break_min    := OLD.long_break_min;
  ELSE
    NEW.lessons_per_block := 3;
    NEW.short_break_min   := 5;
    NEW.medium_break_min  := 10;
    NEW.long_break_min    := 20;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_planner_pro_columns_trg ON public.planner_settings;
CREATE TRIGGER enforce_planner_pro_columns_trg
  BEFORE INSERT OR UPDATE ON public.planner_settings
  FOR EACH ROW EXECUTE FUNCTION public.enforce_planner_pro_columns();

REVOKE EXECUTE ON FUNCTION public.enforce_planner_pro_columns() FROM PUBLIC, anon, authenticated;

-- ── 4. Default-deny per anon ────────────────────────────────────────────────
-- L'app non legge né scrive mai tabelle come anon: ogni accesso è di un utente
-- autenticato (RLS) o della service role. I privilegi di default di Supabase
-- lasciavano RLS come unica barriera.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon;

-- ── 5. Funzione trigger SECURITY DEFINER non chiamabile dai client ──────────
REVOKE EXECUTE ON FUNCTION public.enforce_free_course_limit() FROM PUBLIC, anon, authenticated;
