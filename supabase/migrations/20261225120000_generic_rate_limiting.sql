BEGIN;

-- ============================================================
-- Rate limiting generico per le Edge Function
-- ------------------------------------------------------------
-- Una sola tabella + una sola funzione, condivise da TUTTE le Edge
-- Function, per limitare quante richieste può fare ogni "identità"
-- (userId autenticato, oppure hash IP per gli endpoint pubblici o
-- protetti solo da firma webhook) in una finestra di tempo breve
-- (tipicamente 1 minuto). Generalizza il meccanismo già usato per la
-- demo pubblica (20260719120000_..._demo_rate_limit.sql: lì la finestra
-- e la soglia sono fisse e dedicate a una sola funzione), qui invece
-- sono parametriche per endpoint: niente tabella/funzione dedicata
-- per ognuno.
--
-- La chiave è "<nome-funzione>:<identità>", costruita lato Edge
-- Function (vedi supabase/functions/_shared/rateLimit.ts), così i
-- contatori di endpoint diversi non si mescolano mai.
-- ============================================================

CREATE TABLE IF NOT EXISTS public.rate_limits (
  key            text PRIMARY KEY,
  request_count  integer NOT NULL DEFAULT 0,
  window_start   timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.rate_limits IS
  'Contatore anti-abuso generico per le Edge Function: chiave = "<funzione>:<identità>" (userId o hash IP), finestra mobile parametrica passata da check_rate_limit.';

-- RLS attiva, nessuna policy => solo service_role (che scavalca RLS)
-- può leggere o scrivere questa tabella dalle API REST dirette.
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

-- Funzione atomica "conta e incrementa", generalizzata:
--  - finestra e soglia sono parametri, non costanti;
--  - se la finestra è scaduta, il contatore riparte da 1;
--  - altrimenti incrementa;
--  - è atomica (un solo UPSERT) => due richieste simultanee non
--    possono "sgattaiolare" entrambe sotto il limite;
--  - restituisce anche retry_after_seconds, per l'header Retry-After.
CREATE OR REPLACE FUNCTION public.check_rate_limit(
  p_key text,
  p_window_seconds integer,
  p_max integer
)
RETURNS TABLE(allowed boolean, current_count integer, retry_after_seconds integer)
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_count integer;
  v_window_start timestamptz;
  v_window interval := make_interval(secs => p_window_seconds);
BEGIN
  INSERT INTO public.rate_limits (key, window_start, request_count)
  VALUES (p_key, now(), 1)
  ON CONFLICT (key) DO UPDATE SET
    request_count = CASE
      WHEN rate_limits.window_start < now() - v_window THEN 1
      ELSE rate_limits.request_count + 1
    END,
    window_start = CASE
      WHEN rate_limits.window_start < now() - v_window THEN now()
      ELSE rate_limits.window_start
    END
  RETURNING request_count, rate_limits.window_start INTO v_count, v_window_start;

  RETURN QUERY SELECT
    v_count <= p_max,
    v_count,
    GREATEST(0, CEIL(EXTRACT(EPOCH FROM (v_window_start + v_window - now())))::integer);
END;
$$;

-- Solo il backend (service_role) può eseguirla: revoca esplicita a
-- tutti gli altri ruoli esposti via API.
REVOKE EXECUTE ON FUNCTION public.check_rate_limit(text, integer, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_rate_limit(text, integer, integer) TO service_role;

-- Pulizia periodica: la finestra più lunga usata in pratica è poche
-- decine di secondi, quindi una riga ferma da più di un giorno è
-- sicuramente stantia. Evita che la tabella cresca all'infinito.
CREATE OR REPLACE FUNCTION public.cleanup_rate_limits()
RETURNS void
LANGUAGE sql
SET search_path = public
AS $$
  DELETE FROM public.rate_limits
  WHERE window_start < now() - interval '1 day';
$$;

REVOKE EXECUTE ON FUNCTION public.cleanup_rate_limits() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cleanup_rate_limits() TO service_role;

-- Pianificazione, se pg_cron è già presente (stesso pattern difensivo
-- usato in 20261119150000_ai_cost_counters_anonymous.sql per il job
-- purge-ai-cost-rows-90d: non blocca la migrazione se pg_cron manca).
DO $cron$
BEGIN
  IF to_regnamespace('cron') IS NULL
     OR to_regprocedure('cron.schedule(text,text,text)') IS NULL THEN
    RAISE NOTICE 'pg_cron non disponibile: il job cleanup-rate-limits NON è stato creato. La tabella public.rate_limits va ripulita manualmente (SELECT public.cleanup_rate_limits();) finché pg_cron non è attivo.';
    RETURN;
  END IF;

  IF to_regprocedure('cron.unschedule(bigint)') IS NOT NULL
     AND to_regclass('cron.job') IS NOT NULL THEN
    PERFORM cron.unschedule(jobid)
    FROM cron.job
    WHERE jobname = 'cleanup-rate-limits';
  END IF;

  PERFORM cron.schedule(
    'cleanup-rate-limits',
    '*/30 * * * *',
    'SELECT public.cleanup_rate_limits()'
  );
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron presente ma la pianificazione del job cleanup-rate-limits non è riuscita (%).', SQLERRM;
END
$cron$;

COMMIT;
