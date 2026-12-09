import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { FocusDurationDial } from "@/components/focus/FocusDial";
import { FocusSetupDialog } from "@/components/focus/FocusSetupDialog";

const subscription = vi.hoisted(() => ({ isPro: false, loading: false }));

vi.mock("@/hooks/useSubscription", () => ({ useSubscription: () => subscription }));
vi.mock("@/hooks/useStudyEvents", () => ({ useStudyEventsQuery: () => ({ data: [] }) }));
vi.mock("@/hooks/useUserSubjects", () => ({ useUserSubjects: () => ({ data: [] }) }));

function ControlledDial() {
  const [minutes, setMinutes] = useState(25);
  return <FocusDurationDial value={minutes} onChange={setMinutes} />;
}

describe("MATERIA Focus", () => {
  it("espone un solo slider nativo e minimi e massimi precisi", () => {
    render(<ControlledDial />);
    const slider = screen.getByRole("slider", { name: "Durata della sessione" });
    expect(slider).toHaveAttribute("aria-valuetext", "25 minuti");
    expect(slider).toHaveAttribute("step", "1");
    fireEvent.click(screen.getByRole("button", { name: "Diminuisci di un minuto" }));
    expect(slider).toHaveValue("24");
    fireEvent.change(slider, { target: { value: "90" } });
    expect(screen.getByRole("button", { name: "Aumenta di un minuto" })).toBeDisabled();
    fireEvent.change(slider, { target: { value: "5" } });
    expect(screen.getByRole("button", { name: "Diminuisci di un minuto" })).toBeDisabled();
  });

  it.each([
    { isPro: false, loading: false, available: false },
    { isPro: true, loading: true, available: false },
    { isPro: true, loading: false, available: true },
  ])("rispetta la disponibilità Pro durante apertura e caricamento", ({ isPro, loading, available }) => {
    Object.assign(subscription, { isPro, loading });
    render(<FocusSetupDialog open onOpenChange={vi.fn()} onStart={vi.fn()} />);
    expect(Boolean(screen.queryByRole("slider"))).toBe(available);
    expect(screen.getByRole("button", { name: "Avvia sessione" })).toBeDisabled();
  });
});
