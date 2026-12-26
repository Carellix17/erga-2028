import { fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SettingsPlanCard } from "@/components/settings/SettingsPlanCard";
import type { PlanTier } from "@/components/subscription/SubscriptionBadge";

// Il tier varia per test: la fabbrica del mock legge la variabile.
let mockTier: PlanTier = "free";
vi.mock("@/hooks/useSubscription", () => ({
  useSubscription: () => ({
    tier: mockTier,
    isPro: mockTier === "pro",
    isBetaTester: mockTier === "beta",
    hasActiveSubscription: mockTier === "pro",
    loading: false,
  }),
}));
const openCheckout = vi.fn(() => Promise.resolve());
vi.mock("@/hooks/usePaddleCheckout", () => ({
  usePaddleCheckout: () => ({ openCheckout, loading: false }),
}));
vi.mock("@/lib/paddle", () => ({ openCustomerPortal: vi.fn() }));
// L'interruttore dei pagamenti varia per test (la fabbrica legge la variabile al momento dell'uso).
let mockPaymentsEnabled = true;
vi.mock("@/lib/paymentsAvailability", () => ({
  get PAYMENTS_ENABLED() {
    return mockPaymentsEnabled;
  },
}));
vi.mock("@/hooks/useHaptics", () => ({
  useHaptics: () => ({ triggerLight: vi.fn() }),
}));

/**
 * La carta del piano nelle Impostazioni (decisione del proprietario,
 * 6 ottobre 2026): il piano esce dalla barra di stato e vive qui, in una
 * carta grande come le card dei corsi. «Passa a Pro» per i free apre per
 * ora un empty state onesto: siamo in rollout beta, nessun acquisto.
 */
describe("SettingsPlanCard", () => {
  beforeEach(() => {
    mockTier = "free";
    mockPaymentsEnabled = true;
  });

  it("utente free: nome del piano in serif, nota e azione Passa a Pro", () => {
    render(
      <MemoryRouter>
        <SettingsPlanCard />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "Free" })).toHaveClass("font-display");
    expect(screen.getByText("Il tuo piano")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /passa a pro/i }),
    ).toBeInTheDocument();
  });

  it("Passa a Pro apre il pagamento di Erga Pro", () => {
    render(
      <MemoryRouter>
        <SettingsPlanCard />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole("button", { name: /passa a pro/i }));
    expect(openCheckout).toHaveBeenCalledWith("pro_monthly");
  });

  it("utente pro: mostra il piano attivo senza azione di upgrade", () => {
    mockTier = "pro";
    render(
      <MemoryRouter>
        <SettingsPlanCard />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "Pro" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /passa a pro/i })).not.toBeInTheDocument();
  });

  it("utente beta: riconosce l'accesso Pro senza azione di upgrade", () => {
    mockTier = "beta";
    render(
      <MemoryRouter>
        <SettingsPlanCard />
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "Beta" })).toBeInTheDocument();
    expect(screen.getByText(/grazie per il beta test/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /passa a pro/i })).not.toBeInTheDocument();
  });

  it("pagamenti non disponibili: nessun pulsante per passare a Pro o gestire l'abbonamento", () => {
    mockPaymentsEnabled = false;
    for (const tier of ["free", "pro", "beta"] as PlanTier[]) {
      mockTier = tier;
      const { unmount } = render(
        <MemoryRouter>
          <SettingsPlanCard />
        </MemoryRouter>,
      );
      // La carta resta informativa: nome del piano e nota ci sono ancora.
      expect(screen.getByText("Il tuo piano")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /passa a pro/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /gestisci abbonamento/i })).not.toBeInTheDocument();
      unmount();
    }
  });

  it("pagamenti attivi: l'utente pro vede Gestisci abbonamento", () => {
    mockTier = "pro";
    render(
      <MemoryRouter>
        <SettingsPlanCard />
      </MemoryRouter>,
    );
    expect(screen.getByRole("button", { name: /gestisci abbonamento/i })).toBeInTheDocument();
  });

  it("usa la superficie standard v4 e non applica satinato fuori dalle copertine", () => {
    const css = readFileSync(join(process.cwd(), "src/index.css"), "utf8");
    const card = readFileSync(join(process.cwd(), "src/components/settings/SettingsPlanCard.tsx"), "utf8");

    expect(css).toContain("--surface-primary: 0 0% 9.80%");
    expect(card).toContain("erga-settings-panel");
    expect(card).toContain("rounded-[24px]");
    expect(card).toContain("settings-ink");
    expect(card).not.toContain("cover-grain");
    expect(card).not.toContain("--cedro");
  });
});
