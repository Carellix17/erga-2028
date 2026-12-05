import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { PlanTier } from "@/components/subscription/SubscriptionBadge";

const clientToken = import.meta.env.VITE_PAYMENTS_CLIENT_TOKEN as string | undefined;
const ENV: "sandbox" | "live" = clientToken?.startsWith("test_") ? "sandbox" : "live";

interface SubscriptionState {
  tier: PlanTier;
  isPro: boolean;
  isBetaTester: boolean;
  hasActiveSubscription: boolean;
  loading: boolean;
}

/**
 * Determina il tier dell'utente:
 * - "beta": è un beta tester (accesso Pro a vita come riconoscimento)
 * - "pro": ha un abbonamento attivo
 * - "free": nessun abbonamento attivo
 */
export function useSubscription(enabled = true): SubscriptionState {
  const { session } = useAuth();
  const userId = enabled ? session?.user?.id : undefined;

  const [state, setState] = useState<SubscriptionState>({
    tier: "free",
    isPro: false,
    isBetaTester: false,
    hasActiveSubscription: false,
    loading: true,
  });

  useEffect(() => {
    if (!userId) {
      setState({ tier: "free", isPro: false, isBetaTester: false, hasActiveSubscription: false, loading: false });
      return;
    }

    let cancelled = false;
    setState((previous) => ({ ...previous, loading: true }));

    async function load() {
      const [profileRes, subRes] = await Promise.all([
        supabase
          .from("user_profiles")
          .select("is_beta_tester")
          .eq("user_id", userId)
          .maybeSingle(),
        supabase
          .from("subscriptions")
          .select("status, current_period_end")
          .eq("user_id", userId)
          .eq("environment", ENV)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      if (cancelled) return;

      const isBetaTester = !!profileRes.data?.is_beta_tester;

      const sub = subRes.data;
      const hasActiveSubscription =
        !!sub &&
        ((["active", "trialing", "past_due"].includes(sub.status) &&
          (!sub.current_period_end || new Date(sub.current_period_end) > new Date())) ||
          (sub.status === "canceled" && !!sub.current_period_end && new Date(sub.current_period_end) > new Date()));

      const isPro = isBetaTester || hasActiveSubscription;
      const tier: PlanTier = isBetaTester ? "beta" : hasActiveSubscription ? "pro" : "free";

      setState({ tier, isPro, isBetaTester, hasActiveSubscription, loading: false });
    }

    load();

    // Realtime: aggiorna quando cambia l'abbonamento. Il nome del canale è
    // UNIVOCO per istanza: più consumatori sulla stessa pagina (header e
    // carta del piano, o le impostazioni account) non devono lottare per lo
    // stesso topic — supabase-js riusa il canale già sottoscritto e rifiuta
    // nuove callback dopo subscribe() (crash in ErrorBoundary).
    const channel = supabase
      .channel(`sub-${userId}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "subscriptions", filter: `user_id=eq.${userId}` },
        () => load()
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [userId]);

  return state;
}
