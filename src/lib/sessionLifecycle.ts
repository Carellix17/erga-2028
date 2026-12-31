import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Ciclo di vita della sessione lato client.
 *
 * Supabase Auth crea una sessione NUOVA (nuovo `session_id`, nuovo refresh
 * token) a ogni accesso: `signInWithPassword`, scambio del codice OAuth/reset,
 * `setSession`. Ciò che non fa da solo è chiudere la sessione che il browser
 * aveva PRIMA: il vecchio refresh token resterebbe valido sul server e i dati
 * dell'utente precedente resterebbero nella cache persistita. Qui si chiude
 * il vecchio e si ripulisce, prima di ogni cambio di fiducia (accesso, cambio
 * account). Il lato server (token di sessioni chiuse rifiutati) sta in
 * `supabase/functions/_shared/auth.ts`.
 */

/** Chiave della cache React Query persistita su localStorage (vedi App.tsx). */
export const QUERY_CACHE_STORAGE_KEY = "erga-query-dispensa-v1";

type Purger = () => void | Promise<void>;
const purgers = new Set<Purger>();

/** Registra una funzione che svuota stato legato all'utente (cache, storage). */
export function registerSessionPurger(purger: Purger): () => void {
  purgers.add(purger);
  return () => purgers.delete(purger);
}

/** Svuota tutto ciò che è stato registrato. Un errore di uno non ferma gli altri. */
export async function purgeUserScopedState(): Promise<void> {
  for (const purger of [...purgers]) {
    try {
      await purger();
    } catch {
      /* best effort: la pulizia non deve bloccare l'accesso o l'uscita */
    }
  }
}

/**
 * Chiude sul server la sessione che il browser ha ancora, prima di crearne una
 * nuova. `scope: "local"` revoca solo QUELLA sessione: gli altri dispositivi
 * dello stesso utente restano collegati (il "global" li sloggherebbe tutti).
 * Ritorna true se c'era una sessione da chiudere. Non lancia mai.
 */
export async function retireExistingSession(
  client: Pick<SupabaseClient, "auth">,
): Promise<boolean> {
  try {
    const { data } = await client.auth.getSession();
    if (!data?.session) return false;
    await client.auth.signOut({ scope: "local" });
    await purgeUserScopedState();
    return true;
  } catch {
    return false;
  }
}
