import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ChangePassword from "@/pages/ChangePassword";
import { AuthWallModal } from "@/components/demo/DemoFlow";
import { isPasswordBreached } from "@/lib/passwordBreach";

// Il controllo "password trapelata" (HaveIBeenPwned via check-password-breach)
// deve scattare PRIMA di signUp / updateUser in ogni punto in cui si sceglie
// una password, non solo nella pagina di registrazione.

const invoke = vi.fn();
const updateUser = vi.fn();
const signUp = vi.fn();
const toast = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: { invoke: (...a: unknown[]) => invoke(...a) },
    auth: {
      updateUser: (...a: unknown[]) => updateUser(...a),
      signUp: (...a: unknown[]) => signUp(...a),
      signInWithPassword: vi.fn(),
      signInWithOAuth: vi.fn(),
      exchangeCodeForSession: vi.fn().mockResolvedValue({}),
    },
  },
}));
vi.mock("@/contexts/AuthContext", () => ({
  useAuth: () => ({ isAuthenticated: true, isLoading: false, currentEmail: "a@b.it", isGoogleUser: false }),
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

const BREACHED = /violazioni di dati note|known data breaches/i;

beforeEach(() => {
  invoke.mockReset();
  updateUser.mockReset().mockResolvedValue({ error: null });
  signUp.mockReset().mockResolvedValue({ error: null });
  toast.mockReset();
});

describe("isPasswordBreached", () => {
  it("true solo se la funzione dice breached", async () => {
    invoke.mockResolvedValue({ data: { breached: true, checked: true } });
    expect(await isPasswordBreached("password123")).toBe(true);
    expect(invoke).toHaveBeenCalledWith("check-password-breach", { body: { password: "password123" } });
    invoke.mockResolvedValue({ data: { breached: false, checked: true } });
    expect(await isPasswordBreached("x")).toBe(false);
  });

  it("fail-open: errore, assenza di dati o eccezione non bloccano", async () => {
    invoke.mockResolvedValue({ data: null, error: new Error("boom") });
    expect(await isPasswordBreached("x")).toBe(false);
    invoke.mockRejectedValue(new Error("rete"));
    expect(await isPasswordBreached("x")).toBe(false);
  });
});

describe("ChangePassword", () => {
  function submit(password: string) {
    render(
      <HelmetProvider><MemoryRouter><ChangePassword /></MemoryRouter></HelmetProvider>,
    );
    fireEvent.change(document.getElementById("new-password")!, { target: { value: password } });
    fireEvent.change(document.getElementById("confirm-password")!, { target: { value: password } });
    fireEvent.submit(document.getElementById("new-password")!.closest("form")!);
  }

  it("una password trapelata non viene salvata", async () => {
    invoke.mockResolvedValue({ data: { breached: true, checked: true } });
    submit("password123");
    await waitFor(() => expect(toast).toHaveBeenCalled());
    expect(toast.mock.calls[0][0].description).toMatch(BREACHED);
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("una password non trapelata viene salvata", async () => {
    invoke.mockResolvedValue({ data: { breached: false, checked: true } });
    submit("Un-esempio-lungo-e-raro-93!");
    await waitFor(() => expect(updateUser).toHaveBeenCalledWith({ password: "Un-esempio-lungo-e-raro-93!" }));
  });

  it("se il controllo non risponde, il cambio password prosegue", async () => {
    invoke.mockRejectedValue(new Error("rete"));
    submit("Un-esempio-lungo-e-raro-93!");
    await waitFor(() => expect(updateUser).toHaveBeenCalled());
  });
});

describe("DemoFlow — modale di registrazione", () => {
  function submit(password: string) {
    render(<MemoryRouter><AuthWallModal onClose={() => {}} /></MemoryRouter>);
    const email = document.querySelector('input[type="email"]') as HTMLInputElement;
    const pwd = document.querySelector('input[type="password"]') as HTMLInputElement;
    fireEvent.change(email, { target: { value: "a@b.it" } });
    fireEvent.change(pwd, { target: { value: password } });
    fireEvent.submit(pwd.closest("form")!);
  }

  it("una password trapelata non crea l'account", async () => {
    invoke.mockResolvedValue({ data: { breached: true, checked: true } });
    submit("password123");
    await waitFor(() => expect(toast).toHaveBeenCalled());
    expect(toast.mock.calls[0][0].description).toMatch(BREACHED);
    expect(signUp).not.toHaveBeenCalled();
  });

  it("una password non trapelata procede con signUp", async () => {
    invoke.mockResolvedValue({ data: { breached: false, checked: true } });
    submit("Un-esempio-lungo-e-raro-93!");
    await waitFor(() => expect(signUp).toHaveBeenCalled());
  });
});
