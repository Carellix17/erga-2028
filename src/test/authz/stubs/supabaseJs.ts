// Stub di @supabase/supabase-js: ogni createClient(...) restituisce un client
// del database finto condiviso (come in produzione, dove le Edge Function
// usano la chiave di servizio e quindi NON passano dall'RLS).
import { currentDb } from "../fakeDb";

export function createClient(_url: string, _key: string, options?: { global?: { headers?: Record<string, string> } }) {
  return currentDb().client({ authHeader: options?.global?.headers?.Authorization });
}
