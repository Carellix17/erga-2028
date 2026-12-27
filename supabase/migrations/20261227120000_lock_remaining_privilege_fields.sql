-- Secondo giro dell'audit sui campi di privilegio (dopo 20261227090000).
-- Sul database live `authenticated` aveva grant di scrittura pieni su tabelle
-- che solo il server deve scrivere (l'unica barriera era la RLS), e
-- study_contexts.is_demo, un flag di privilegio, era scrivibile dal client.
-- Il client scrive study_contexts solo con UPDATE di file_name e
-- cover_image_url (StudioView, useCourseImage): le righe nascono nelle Edge
-- Function (service role). Idempotente.

-- ── 1. Tabelle scritte solo dal server ──────────────────────────────────────
-- subscriptions (stato Pro), user_age_checks (esito controllo età),
-- demo_rate_limits (contatori anti-abuso): nessuna scrittura da authenticated.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON public.subscriptions, public.user_age_checks, public.demo_rate_limits
  FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.demo_rate_limits FROM authenticated;
GRANT ALL ON public.subscriptions, public.user_age_checks, public.demo_rate_limits TO service_role;

-- ── 2. study_contexts: nessun INSERT dal client, UPDATE solo delle colonne ──
REVOKE INSERT, UPDATE ON public.study_contexts FROM PUBLIC, anon, authenticated;
GRANT UPDATE (file_name, cover_image_url) ON public.study_contexts TO authenticated;
GRANT ALL ON public.study_contexts TO service_role;

-- Cintura + bretelle: anche se un grant tornasse, is_demo non cambia da client.
CREATE OR REPLACE FUNCTION public.prevent_privileged_context_flags()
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
  IF TG_OP = 'UPDATE' THEN
    NEW.is_demo := OLD.is_demo;
  ELSE
    NEW.is_demo := false;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_privileged_context_flags_trg ON public.study_contexts;
CREATE TRIGGER prevent_privileged_context_flags_trg
  BEFORE INSERT OR UPDATE ON public.study_contexts
  FOR EACH ROW EXECUTE FUNCTION public.prevent_privileged_context_flags();

REVOKE EXECUTE ON FUNCTION public.prevent_privileged_context_flags() FROM PUBLIC, anon, authenticated;
