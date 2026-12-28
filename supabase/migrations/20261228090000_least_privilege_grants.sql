-- Privilegi minimi per i ruoli esposti via API (anon / authenticated).
--
-- 1. TRUNCATE, REFERENCES e TRIGGER non servono a nessun client: TRUNCATE non
--    è soggetto alla RLS, quindi un grant residuo permetterebbe di svuotare
--    una tabella. Si revocano su tutte le tabelle esistenti e, tramite i
--    privilegi di default, anche su quelle future.
-- 2. Ogni funzione SECURITY DEFINER deve avere un search_path fisso, altrimenti
--    un oggetto omonimo in uno schema scrivibile potrebbe dirottarla.
-- Idempotente.

REVOKE TRUNCATE, REFERENCES, TRIGGER ON ALL TABLES IN SCHEMA public FROM anon, authenticated;

ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM anon, authenticated;

DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT p.oid::regprocedure AS sig
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prosecdef
      AND NOT EXISTS (
        SELECT 1 FROM unnest(coalesce(p.proconfig, '{}')) c WHERE c LIKE 'search_path=%'
      )
  LOOP
    EXECUTE format('ALTER FUNCTION %s SET search_path = public', r.sig);
  END LOOP;
END $$;
