import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SubscriptionSheet } from "@/components/subscription/SubscriptionSheet";
import { PaymentTestModeBanner } from "@/components/PaymentTestModeBanner";
import { PAYMENTS_ENABLED as realPaymentsEnabled } from "@/lib/paymentsAvailability";

// Interruttore dei pagamenti: variabile letta al momento dell'uso.
let mockPaymentsEnabled = false;
vi.mock("@/lib/paymentsAvailability", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/paymentsAvailability")>();
  return {
    ...original,
    get PAYMENTS_ENABLED() {
      return mockPaymentsEnabled;
    },
  };
});
vi.mock("@/hooks/usePaddleCheckout", () => ({
  usePaddleCheckout: () => ({ openCheckout: vi.fn(async () => {}), loading: false }),
}));
vi.mock("@/lib/paddle", () => ({
  openCustomerPortal: vi.fn(),
  getPaddleEnvironment: () => "sandbox",
}));

/**
 * I pagamenti non esistono ancora sul progetto Supabase (Edge Function mai
 * distribuite e rimosse dal repo): finché `PAYMENTS_ENABLED` è spento, nessun
 * pulsante deve portare a un checkout o al portale che fallirebbero.
 */
describe("pagamenti non disponibili", () => {
  beforeEach(() => {
    mockPaymentsEnabled = false;
  });

  it("l'interruttore reale è spento finché le funzioni dei pagamenti non tornano", () => {
    expect(realPaymentsEnabled).toBe(false);
  });

  it.each(["free", "pro", "beta"] as const)(
    "la scheda abbonamento (%s) resta informativa e non ha azioni di pagamento",
    (tier) => {
      render(<SubscriptionSheet open onOpenChange={() => {}} currentTier={tier} />);
      expect(screen.getByText("Il tuo abbonamento")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /passa a pro/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /gestisci abbonamento/i })).not.toBeInTheDocument();
    },
  );

  it("l'avviso 'pagamenti in modalità test' non compare", () => {
    const { container } = render(<PaymentTestModeBanner />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("pagamenti attivi (quando le funzioni verranno ripristinate)", () => {
  beforeEach(() => {
    mockPaymentsEnabled = true;
  });

  it("la scheda mostra Passa a Pro ai free e Gestisci abbonamento ai pro", () => {
    const { unmount } = render(<SubscriptionSheet open onOpenChange={() => {}} currentTier="free" />);
    expect(screen.getByRole("button", { name: /passa a pro/i })).toBeInTheDocument();
    unmount();
    render(<SubscriptionSheet open onOpenChange={() => {}} currentTier="pro" />);
    expect(screen.getByRole("button", { name: /gestisci abbonamento/i })).toBeInTheDocument();
  });

  it("l'avviso della modalità test torna a comparire in sandbox", () => {
    render(<PaymentTestModeBanner />);
    expect(screen.getByText(/modalità test/i)).toBeInTheDocument();
  });
});
