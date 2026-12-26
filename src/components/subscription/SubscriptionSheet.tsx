import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Brain, Crown, Check, BookOpen, Calendar, MessageCircle, FileUp, Camera, Globe, Mic, BarChart3, Zap, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { useState } from "react";
import { toast } from "sonner";
import { usePaddleCheckout } from "@/hooks/usePaddleCheckout";
import { openCustomerPortal } from "@/lib/paddle";
import { PAYMENTS_ENABLED } from "@/lib/paymentsAvailability";
import type { PlanTier } from "./SubscriptionBadge";

interface SubscriptionSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentTier: PlanTier;
}

interface Feature {
  icon: React.ElementType;
  label: string;
  description: string;
  available: boolean;
}

const betaFeatures: Feature[] = [
  { icon: FileUp, label: "Caricamento PDF", description: "Carica PDF fino a 100MB per generare lezioni", available: true },
  { icon: Camera, label: "Caricamento foto", description: "Scatta o carica fino a 20 foto come materiale di studio", available: true },
  { icon: Globe, label: "Ricerca web", description: "Genera lezioni da qualsiasi argomento cercando sul web", available: true },
  { icon: BookOpen, label: "Mini-lezioni AI", description: "Lezioni personalizzate generate dall'intelligenza artificiale", available: true },
  { icon: Brain, label: "Esercizi mirati", description: "Quiz, vero/falso e scelta multipla generati dall'AI", available: true },
  { icon: MessageCircle, label: "Chat AI", description: "Chatta con l'AI per approfondire qualsiasi argomento", available: true },
  { icon: Mic, label: "Input vocale", description: "Parla per scrivere messaggi nella chat", available: true },
  { icon: Calendar, label: "Piano di studio", description: "Pianifica verifiche e interrogazioni con suggerimenti AI", available: true },
  { icon: BarChart3, label: "Interrogazione simulata", description: "Simula un'interrogazione orale con feedback AI", available: true },
  { icon: Zap, label: "Generazione illimitata", description: "Genera lezioni ed esercizi senza limiti", available: true },
];

const plans = [
  {
    tier: "beta" as PlanTier,
    name: "Piano Beta",
    price: "Gratis",
    priceNote: "Per i beta tester",
    icon: Brain,
    gradient: "from-primary via-secondary to-tertiary",
    badgeText: "Attivo",
    badgeClass: "bg-white/10 text-brand-deep border-white/20",
    features: betaFeatures,
    isCurrent: true,
  },
  {
    tier: "pro" as PlanTier,
    name: "Piano Pro",
    price: "4,99 € al mese",
    priceNote: "Disdici quando vuoi",
    icon: Crown,
    gradient: "from-warning via-warning to-secondary",
    badgeText: "Attivo",
    badgeClass: "bg-warning/10 text-warning border-warning/20",
    features: [
      ...betaFeatures,
      { icon: Lock, label: "Funzionalità esclusive", description: "Nuove feature riservate agli utenti Pro", available: true },
    ],
    isCurrent: false,
  },
];

export function SubscriptionSheet({ open, onOpenChange, currentTier }: SubscriptionSheetProps) {
  const currentPlan = plans.find(p => p.tier === currentTier) || plans[0];

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-xl pb-safe max-h-[90vh] bg-surface-container-high border-t border-outline-variant flex flex-col overflow-hidden">
        <SheetHeader className="mb-2">
          <SheetTitle className="font-display text-xl">Il tuo abbonamento</SheetTitle>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto pb-6 space-y-6">
          {/* Current plan card — minimal editorial */}
          <div className="squircle-surface relative rounded-2xl p-5 overflow-hidden bg-surface-container border border-outline-variant/40 shadow-sm">
            <div className="relative z-10">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 rounded-xl bg-foreground/5 flex items-center justify-center border border-outline-variant/40">
                  <currentPlan.icon className="w-5 h-5 text-foreground/70" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display font-semibold text-lg text-foreground">{currentPlan.name}</h3>
                    <Badge variant="outline" className="bg-foreground/5 text-foreground/70 border-outline-variant/50 text-xs font-normal">
                      {currentPlan.badgeText}
                    </Badge>
                  </div>
                  <p className="text-muted-foreground text-sm">{currentPlan.price}</p>
                </div>
              </div>
              <p className="text-muted-foreground body-small leading-relaxed">
                {currentTier === "free" ? "Sei sul piano Free: fino a 10 corsi a settimana e 5 lezioni per corso." : currentTier === "pro" ? "Sei Pro: corsi e lezioni illimitati." : "Hai accesso a tutte le funzionalità di Erga come beta tester. Grazie per il tuo supporto."}
              </p>
            </div>
          </div>

          {/* Features list */}
          <div>
            <h3 className="font-display font-semibold text-base mb-3 px-1">Le tue funzionalità</h3>
            <div className="space-y-2">
              {currentPlan.features.map((feature, index) => (
                <div
                  key={feature.label}
                  className={cn(
                    "flex items-start gap-3 p-3 rounded-xl transition-all duration-300",
                    "bg-surface-container hover:bg-surface-container-highest",
                    `animate-fade-up`
                  )}
                  style={{ animationDelay: `${index * 40}ms` }}
                >
                  <div className={cn(
                    "w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0",
                    feature.available ? "bg-primary-container" : "bg-muted"
                  )}>
                    <feature.icon className={cn(
                      "w-4.5 h-4.5",
                      feature.available ? "text-brand-deep" : "text-muted-foreground"
                    )} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm">{feature.label}</span>
                      {feature.available && (
                        <Check className="w-3.5 h-3.5 text-success flex-shrink-0" />
                      )}
                    </div>
                    <p className="text-muted-foreground body-small mt-0.5">{feature.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Upgrade section */}
          <UpgradeSection currentTier={currentTier} />
        </div>
      </SheetContent>
    </Sheet>
  );
}

function UpgradeSection({ currentTier }: { currentTier: PlanTier }) {
  const { openCheckout, loading } = usePaddleCheckout();
  const [portalLoading, setPortalLoading] = useState(false);

  // Pagamenti non disponibili: nessun pulsante per passare a Pro o gestire l'abbonamento.
  if (!PAYMENTS_ENABLED) return null;

  if (currentTier === "beta") return null;

  if (currentTier === "pro") {
    return (
      <div className="squircle-surface bg-surface-container rounded-2xl p-4 border border-outline-variant/30">
        <p className="text-muted-foreground body-small mb-3">
          Puoi cambiare metodo di pagamento, vedere le fatture o disdire. Se disdici resti Pro fino alla fine del periodo già pagato.
        </p>
        <Button
          variant="outline"
          className="w-full h-11 rounded-full"
          disabled={portalLoading}
          onClick={async () => {
            setPortalLoading(true);
            try { await openCustomerPortal(); }
            catch { toast.error("Impossibile aprire la gestione abbonamento. Riprova."); }
            finally { setPortalLoading(false); }
          }}
        >
          Gestisci abbonamento
        </Button>
      </div>
    );
  }

  return (
    <div className="squircle-surface bg-surface-container rounded-2xl p-4 border border-outline-variant/30">
      <div className="flex items-center gap-3 mb-3">
        <div className="w-10 h-10 rounded-lg bg-surface-container-highest border border-outline-variant/50 flex items-center justify-center">
          <Crown className="w-5 h-5 text-foreground/70" aria-hidden="true" />
        </div>
        <div>
          <h3 className="font-display font-semibold text-sm">Piano Pro · 4,99 € al mese</h3>
          <p className="text-muted-foreground body-small">Corsi e lezioni illimitati. Con Free: 10 corsi a settimana e 5 lezioni per corso.</p>
        </div>
      </div>
      <Button
        className="w-full h-11 rounded-full"
        size="lg"
        disabled={loading}
        onClick={() => openCheckout("pro_monthly").catch(() => toast.error("Impossibile aprire il pagamento. Riprova."))}
      >
        <Crown className="w-4 h-4 mr-2" aria-hidden="true" />
        Passa a Pro
      </Button>
    </div>
  );
}
