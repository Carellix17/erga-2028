import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { ToolContext } from "@lovable.dev/mcp-js";

/** Client Supabase che agisce con il token dell'utente (RLS attiva). */
export function sb(ctx: ToolContext): SupabaseClient {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    global: { headers: { Authorization: `Bearer ${ctx.getToken()}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * Identità dell'utente ricavata dal token, verificata dal server di Auth.
 * Serve per filtrare esplicitamente per proprietario (object-level authz):
 * l'RLS resta la rete di sicurezza, ma non è l'unica barriera, e alcune
 * policy di lettura (es. i percorsi demo) sono volutamente più larghe.
 */
export async function currentUserId(client: SupabaseClient, ctx: ToolContext): Promise<string | null> {
  const { data, error } = await client.auth.getUser(ctx.getToken());
  if (error || !data?.user?.id) return null;
  return data.user.id;
}

export const notAuthenticated = { content: [{ type: "text" as const, text: "Not authenticated" }], isError: true as const };
