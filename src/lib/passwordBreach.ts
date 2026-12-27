import { supabase } from "@/integrations/supabase/client";

/**
 * Controlla se una password candidata compare in violazioni di dati note
 * (HaveIBeenPwned, via la funzione `check-password-breach`: al servizio arrivano
 * solo i primi 5 caratteri dell'hash SHA-1).
 *
 * Sostituisce il "Leaked password protection" di Supabase, riservato al piano
 * Pro. È un controllo lato client: chi chiama direttamente l'API di Auth lo
 * salta, quindi non è una barriera di sicurezza ma una protezione per l'utente.
 * Fail-open: se la funzione o HaveIBeenPwned non rispondono, non blocca nessuno.
 */
export async function isPasswordBreached(password: string): Promise<boolean> {
  try {
    const { data } = await supabase.functions.invoke("check-password-breach", {
      body: { password },
    });
    return data?.breached === true;
  } catch {
    return false;
  }
}
