import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { InteractionFeedback } from "@/components/shared/InteractionFeedback";
import { HomeView } from "@/components/home/HomeView";
import SettingsIndex from "@/pages/settings/SettingsIndex";
import { useHomeDashboard, type HomeDashboardData } from "@/hooks/useHomeDashboard";
import { getHapticPattern, supportsHaptics, triggerHaptic } from "@/utils/haptics";

const startSession = vi.fn();
const openSetup = vi.fn();
const vibrateMock = vi.fn(() => true);
let clock = 0;

vi.mock("@/hooks/useHomeDashboard", async () => {
  const actual = await vi.importActual<typeof import("@/hooks/useHomeDashboard")>("@/hooks/useHomeDashboard");
  return { ...actual, useHomeDashboard: vi.fn() };
});

vi.mock("@/contexts/FocusContext", () => ({
  useFocus: () => ({ startSession, openSetup, openFullscreen: vi.fn(), isActive: false }),
  useOptionalFocus: () => null,
}));

vi.mock("@/components/studio/CourseCardBackground", () => ({
  CourseCardBackground: () => <div data-testid="course-background" />,
}));

// SettingsIndex ospita la carta del piano (SettingsPlanCard), che legge il
// tier: senza AuthProvider nel collaudo si simula un utente "free".
vi.mock("@/hooks/useSubscription", () => ({
  useSubscription: () => ({
    tier: "free",
    isPro: false,
    isBetaTester: false,
    hasActiveSubscription: false,
    loading: false,
  }),
}));

// La carta del piano ora apre il checkout Pro (usePaddleCheckout → useAuth):
// nel collaudo si simula il gancio senza provider, come per la subscription.
vi.mock("@/hooks/usePaddleCheckout", () => ({
  usePaddleCheckout: () => ({ openCheckout: vi.fn(async () => {}), loading: false }),
}));

vi.mock("@/hooks/useCognitiveProfile", () => ({
  useCognitiveProfile: () => ({
    profile: { log_score: 70, mem_score: 60, foc_score: 80, voc_score: 65, ans_score: 75, app_score: 70 },
    isLoaded: true,
  }),
}));

const dashboardData: HomeDashboardData = {
  displayName: "Vale",
  resumeLesson: null,
  activeContextId: null,
  hasContexts: false,
  isGenerating: false,
  todayTasks: [],
  nextEvaluation: null,
  minutesToday: 32,
  sessionsToday: 2,
  completedActivities: 1,
  streakDays: 4,
  focusSessions: [],
};

const callbacks = {
  onOpenStudio: vi.fn(),
  onResumeLesson: vi.fn(),
  onOpenPlan: vi.fn(),
  onUpload: vi.fn(),
};

function mockDashboard(data: HomeDashboardData | undefined = dashboardData) {
  vi.mocked(useHomeDashboard).mockReturnValue({
    data,
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof useHomeDashboard>);
}

describe("haptics", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    clock += 1000;
    vi.spyOn(performance, "now").mockImplementation(() => clock);
    mockDashboard();
    Object.defineProperty(window.navigator, "vibrate", {
      configurable: true,
      value: vibrateMock,
    });
  });

  it("espone pattern coerenti e rileva il supporto del browser", () => {
    expect(getHapticPattern("light")).toBe(20);
    expect(getHapticPattern("medium")).toBe(36);
    expect(getHapticPattern("success")).toEqual([24, 50, 40]);
    expect(getHapticPattern("warning")).toEqual([36, 65, 36]);
    expect(getHapticPattern("error")).toEqual([48, 65, 48]);
    expect(supportsHaptics()).toBe(true);
  });

  it("fallisce in silenzio quando navigator.vibrate non è disponibile", () => {
    Object.defineProperty(window.navigator, "vibrate", {
      configurable: true,
      value: undefined,
    });

    expect(supportsHaptics()).toBe(false);
    expect(triggerHaptic("light")).toBe(false);
  });

  it("applica feedback light ai menu impostazioni", () => {
    render(
      <HelmetProvider>
        <MemoryRouter>
          <SettingsIndex />
        </MemoryRouter>
      </HelmetProvider>,
    );

    fireEvent.click(screen.getByRole("link", { name: /Generale/i }));
    expect(vibrateMock).toHaveBeenCalledWith(20);
  });

  it("applica feedback light alla CTA upload della Home vuota senza duplicare il pulsante", () => {
    render(<><InteractionFeedback /><HomeView {...callbacks} /></>);

    expect(screen.queryByRole("button", { name: "Carica materiale" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Aggiungi materiale" }));
    expect(vibrateMock).toHaveBeenCalledExactlyOnceWith(20);
    expect(callbacks.onUpload).toHaveBeenCalled();
  });

  it("applica feedback light alle CTA del piano del giorno", () => {
    render(<><InteractionFeedback /><HomeView {...callbacks} /></>);

    // Stato vuoto: la CTA "Organizza la settimana" porta al Piano con feedback light
    fireEvent.click(screen.getByText(/organizza la settimana/i));
    expect(vibrateMock).toHaveBeenCalledWith(20);
    expect(callbacks.onOpenPlan).toHaveBeenCalled();
  });
});
