-- Controllo "la sessione esiste ancora?" per le Edge Function.
--
-- Le Edge Function verificano la firma del JWT in locale (vedi
-- _shared/auth.ts), quindi un access token resta valido fino alla scadenza
-- anche dopo logout / "esci dagli altri dispositivi" / cambio password.
-- Questa funzione permette di scartare i token la cui sessione (claim
-- `session_id`) non esiste più in auth.sessions o è oltre il suo limite.
--
-- Solo service_role: non è uno strumento per i client (rivelerebbe se un UUID
-- di sessione è valido). Idempotente.

CREATE OR REPLACE FUNCTION public.is_auth_session_active(p_session_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM auth.sessions s
    WHERE s.id = p_session_id
      AND (s.not_after IS NULL OR s.not_after > now())
  );
$$;

REVOKE EXECUTE ON FUNCTION public.is_auth_session_active(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_auth_session_active(uuid) TO service_role;
