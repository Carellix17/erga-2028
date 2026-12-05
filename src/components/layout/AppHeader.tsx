import { ArrowLeft, Settings } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useSubscription } from "@/hooks/useSubscription";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/components/landing/BrandMark";
import { TimerChip } from "@/components/focus/TimerChip";

interface AppHeaderProps {
  title?: string | null;
  subtitle?: string;
  showBack?: boolean;
  integratedHome?: boolean;
  className?: string;
}

const SETTINGS_ROOTS = ["/app/impostazioni", "/app/settings", "/impostazioni", "/settings"];

/**
 * AppHeader — barra di stato dell'app (decisione del proprietario, 6 ottobre 2026).
 *
 * La barra non mostra più la serie né il piano: restano il contenuto della
 * sezione (o il wordmark sulla Home) e le Impostazioni a destra.
 *
 * Sulla Home del TELEFONO il piano vive accanto al wordmark: «Erga» è una
 * scritta, il piano un tasto — sullo stesso livello, nella stessa riga.
 * Il tasto porta alle Impostazioni, dove la carta del piano lo racconta
 * per esteso. Su desktop e nelle altre sezioni il tasto non esiste.
 */
export function AppHeader({
  title,
  subtitle,
  showBack = false,
  integratedHome = false,
  className,
}: AppHeaderProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslation();
  const openSettings = () => navigate({ pathname: "/app/impostazioni", search: location.search });
  const backToApp = () => navigate({ pathname: "/app", search: location.search });

  const normalizedPath = location.pathname.replace(/\/+$/, "") || "/";
  const isSettingsRoute = SETTINGS_ROOTS.some(
    (root) => normalizedPath === root || normalizedPath.startsWith(`${root}/`),
  );

  // Piano: Free / Pro / Beta (useSubscription gestisce il caricamento).
  const { tier } = useSubscription();
  const tierLabel = tier === "beta" ? "Beta" : tier === "pro" ? "Pro" : "Free";

  // Il tasto del piano: SOLO telefono, SOLO Home, accanto alla scritta Erga.
  const planButton = (
    <button
      type="button"
      onClick={openSettings}
      aria-label={t("header.subscriptionPlan", { plan: tierLabel })}
      title={t("header.subscriptionPlan", { plan: tierLabel })}
      className={cn(
        "materia-control materia-press flex h-11 shrink-0 items-center rounded-pill border border-foreground/40 bg-transparent px-3 font-mono text-xs font-normal uppercase tracking-[0.08em] text-sand transition-colors hover:bg-foreground/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        "md:hidden",
        // Sulla Home la barra è un overlay senza eventi: solo i controlli
        // reali tornano cliccabili, non l'intera fascia trasparente.
        integratedHome && "pointer-events-auto",
      )}
    >
      {tierLabel}
    </button>
  );

  return (
    <header
      className={cn(
        "z-40 w-full",
        integratedHome
          ? "pointer-events-none absolute inset-x-0 top-0 bg-transparent"
          : "sticky top-0 border-b border-border bg-background",
        className,
      )}
    >
      <div className="mx-auto flex h-16 w-full max-w-lg min-w-0 items-center gap-2 px-4 sm:px-6 md:max-w-[56rem]">
        <div className="flex min-w-0 flex-1 items-center gap-2.5">
          {integratedHome ? (
            <>
              {/* Wordmark: SOLO sulla Home, dove la barra non ha titolo.
                  È un <p>, non un titolo: l'unico h1 della Home è il saluto.
                  Il tasto del piano gli sta accanto, sullo stesso livello
                  (solo telefono: su desktop la barra resta solo scritta). */}
              <p className="flex items-center gap-2 font-display text-[1.4rem] font-medium leading-none tracking-tight text-foreground">
                <BrandMark className="h-6 w-5 shrink-0" />
                Erga
              </p>
              {planButton}
            </>
          ) : (
            <>
              {showBack && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t("common.back")}
                  onClick={() => (window.history.length > 1 ? navigate(-1) : backToApp())}
                  className="h-11 w-11 shrink-0"
                >
                  <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                </Button>
              )}

              {title && (
                <div className="min-w-0 flex-1 text-left">
                  <h1 className="truncate text-left font-display text-lg font-semibold leading-tight text-foreground">{title}</h1>
                  {subtitle && <p className="hidden truncate text-xs text-muted-foreground sm:block">{subtitle}</p>}
                </div>
              )}
            </>
          )}
        </div>

        <div className={cn("ml-auto flex shrink-0 items-center gap-2", integratedHome && "pointer-events-auto")}>
          <TimerChip />
          {/* Le Impostazioni restano in cima a destra. Nascoste solo dentro
              le pagine impostazioni, che hanno già la loro navigazione con
              indietro. Niente più serie né piano qui: il piano vive nella
              sua carta (Impostazioni) e accanto al wordmark sulla Home
              del telefono. */}
          {!isSettingsRoute && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t("header.settings")}
              title={t("header.settings")}
              onClick={openSettings}
              className="materia-control materia-press h-11 w-11 shrink-0"
            >
              <Settings className="h-5 w-5" aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
