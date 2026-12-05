import { supabase } from "@/integrations/supabase/client";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { FullscreenLesson } from "@/components/studio/FullscreenLesson";
import { MultipleChoice } from "@/components/studio/exercises/MultipleChoice";
import { prepareLessonExercises } from "@/lib/lessonExercises";
import type { Exercise } from "@/components/studio/exercises/ExerciseRenderer";

/**
 * 🌿 P50 — Il lettore delle mini-lezioni ha finalmente i suoi test.
 * Coprono: passi e avanzamento, avviso di ripartenza, memoria della slide,
 * ESC come uscita (anche quando il pannello del tutor è aperto), semantica
 * di finestra e lettura vocale dei feedback degli esercizi.
 */

vi.mock("@/hooks/useLessonFigures", () => ({
  useLessonFigures: () => ({ figures: [], loading: false }),
  prefetchLessonFigures: vi.fn(),
}));

vi.mock("@/contexts/FocusContext", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/contexts/FocusContext")>();
  return { ...actual, useFocus: () => ({ isActive: false }) };
});

const exercises: Exercise[] = [
  {
    type: "multiple_choice",
    question: "Quale gas assorbono le piante?",
    options: ["Ossigeno", "Anidride carbonica", "Azoto", "Elio"],
    correct_index: 1,
  },
  { type: "true_false", statement: "Serve la luce per la fotosintesi.", correct: true },
];

const lesson = {
  id: "lezione-1",
  title: "La fotosintesi",
  concept: "Le piante trasformano la luce in cibo.",
  explanation: JSON.stringify([
    { part_title: "☀️ La luce", content: "La luce colpisce le foglie." },
    { part_title: "💧 L'acqua", content: "Le radici assorbono l'acqua." },
  ]),
  example: "Una foglia al sole.",
  exercises,
};

function renderReader(over: Partial<typeof lesson> = {}, handlers: Partial<{ onClose: () => void }> = {}) {
  const onClose = handlers.onClose ?? vi.fn();
  const onComplete = vi.fn();
  render(
    <FullscreenLesson
      lesson={{ ...lesson, ...over }}
      lessonNumber={1}
      totalLessons={4}
      onClose={onClose}
      onComplete={onComplete}
      isLastLesson={false}
    />,
  );
  return { onClose, onComplete };
}

/** Mette il lettore in assetto «riduci movimento»: passi immediati, niente attese. */
function enableReducedMotion() {
  document.documentElement.classList.add("reduce-motion");
}

describe("P50 lettore a schermo intero", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove("reduce-motion");
  });

  afterEach(() => {
    cleanup();
    document.documentElement.classList.remove("reduce-motion");
  });

  it("è una finestra dichiarata (dialog) col nome della lezione", () => {
    renderReader();
    const dialog = screen.getByRole("dialog", { name: /Lezione 1 di 4: La fotosintesi/ });
    expect(dialog.getAttribute("aria-modal")).toBe("true");
  });

  it("porta il lettore fuori dalla shell, trattiene il focus e lo restituisce alla chiusura", async () => {
    const opener = document.createElement("button");
    opener.textContent = "Apri lezione";
    document.body.append(opener);
    opener.focus();
    const { unmount, container } = render(
      <FullscreenLesson lesson={lesson} lessonNumber={1} totalLessons={4} onClose={vi.fn()} onComplete={vi.fn()} isLastLesson={false} />,
    );
    const dialog = screen.getByRole("dialog", { name: /La fotosintesi/ });
    expect(container.contains(dialog)).toBe(false);
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    opener.focus();
    expect(dialog.contains(document.activeElement)).toBe(true);
    unmount();
    await waitFor(() => expect(opener).toHaveFocus());
    opener.remove();
  });

  it("mostra l'icona sparkles e la scritta Spiegami senza cambiare l'aria-label", () => {
    renderReader();
    const assistant = screen.getByRole("button", { name: "Spiegami meglio questa slide" });
    expect(assistant).toHaveTextContent("Spiegami");
    expect(assistant).toHaveAttribute("aria-label", "Spiegami meglio questa slide");
    expect(assistant.querySelector("svg")).not.toBeNull();
  });

  it("allinea contenuto e barra inferiore nella colonna max-w 720px", () => {
    renderReader();
    const dialog = screen.getByRole("dialog", { name: /Lezione 1 di 4: La fotosintesi/ });
    const contentColumn = dialog.querySelector(".lesson-paper > div");
    const bottomColumn = dialog.querySelector(".materia-reader-footer > div");
    const continueButton = screen.getByRole("button", { name: /Continua/ });

    expect(contentColumn?.className).toContain("max-w-[720px]");
    expect(bottomColumn?.className).toContain("max-w-[720px]");
    expect(continueButton.className).toContain("w-full");
    expect(continueButton.className).not.toContain("flex-1");
  });

  it("parte dal concetto chiave e avanza col pulsante Continua", async () => {
    renderReader();
    expect(screen.getByText("Concetto chiave")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Continua/ }));
    expect(await screen.findByText(/☀️ La luce/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Continua/ }));
    expect(await screen.findByText(/💧 L'acqua/)).toBeTruthy();
  });

  it("con «riduci movimento» attivo il passo cambia subito (nessuna pausa di 250 ms)", async () => {
    enableReducedMotion();
    renderReader();
    fireEvent.click(screen.getByRole("button", { name: /Continua/ }));
    // Nessun findBy: se fosse asincrono qui non ci sarebbe ancora.
    expect(screen.getByText(/☀️ La luce/)).toBeTruthy();
  });

  it("salva il punto raggiunto e riapre la lezione da lì, con l'avviso", () => {
    window.localStorage.setItem(
      "erga:lesson-resume:lezione-1",
      JSON.stringify({ step: 4, savedAt: Date.now() }),
    );
    renderReader();

    const avviso = screen.getByRole("status");
    expect(avviso.textContent).toMatch(/Ripresa dalla slide 5 di 7/);
    // step 4 = primo esercizio
    expect(screen.getByText(/Esercizio 1/)).toBeTruthy();
    expect(screen.getByText("Quale gas assorbono le piante?")).toBeTruthy();
  });

  it("«Ricomincia» riporta all'inizio e dimentica il segnalibro", async () => {
    window.localStorage.setItem(
      "erga:lesson-resume:lezione-1",
      JSON.stringify({ step: 4, savedAt: Date.now() }),
    );
    renderReader();

    fireEvent.click(screen.getByRole("button", { name: "Ricomincia" }));
    expect(screen.getByText("Concetto chiave")).toBeTruthy();
    await waitFor(() =>
      expect(window.localStorage.getItem("erga:lesson-resume:lezione-1")).toBeNull(),
    );
  });

  it("memorizza la slide appena si avanza", async () => {
    enableReducedMotion();
    renderReader();
    fireEvent.click(screen.getByRole("button", { name: /Continua/ }));
    await waitFor(() => {
      const raw = window.localStorage.getItem("erga:lesson-resume:lezione-1");
      expect(raw && JSON.parse(raw).step).toBe(1);
    });
  });

  it("ESC chiude la lezione", () => {
    const { onClose } = renderReader();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("il lettore incorporato mantiene il focus sui materiali e usa l'ultimo callback di chiusura", () => {
    const firstClose = vi.fn();
    const latestClose = vi.fn();
    const props = { lesson, embedded: true, lessonNumber: 1, totalLessons: 4, onComplete: vi.fn(), isLastLesson: false };
    const view = render(<FullscreenLesson {...props} onClose={firstClose} />);
    const materialInput = document.createElement("input");
    document.body.appendChild(materialInput);
    try {
      materialInput.focus();
      view.rerender(<FullscreenLesson {...props} readingMode="logica" onClose={latestClose} />);
      expect(document.activeElement).toBe(materialInput);
      fireEvent.keyDown(materialInput, { key: "Escape" });
      expect(latestClose).not.toHaveBeenCalled();
      fireEvent.keyDown(screen.getByRole("region", { name: /La fotosintesi/ }), { key: "Escape" });
      expect(latestClose).toHaveBeenCalledTimes(1);
      expect(firstClose).not.toHaveBeenCalled();
    } finally {
      materialInput.remove();
    }
  });

  it("un solo Escape chiude il tutor Radix senza chiudere la lezione", async () => {
    const originalScroll = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "scrollIntoView");
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
    const session = vi.spyOn(supabase.auth, "getSession").mockResolvedValue({ data: { session: null }, error: null });
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      body: { getReader: () => ({ read: async () => ({ done: true }) }) },
    } as unknown as Response);
    try {
      const { onClose } = renderReader();
      const reader = screen.getByRole("dialog", { name: /La fotosintesi/ });
      fireEvent.click(screen.getByRole("button", { name: "Spiegami meglio questa slide" }));
      const input = await screen.findByRole("textbox", { name: /Chiedi qualcosa su questa slide/ });
      fireEvent.keyDown(input, { key: "Escape" });
      expect(onClose).not.toHaveBeenCalled();
      await waitFor(() => expect(screen.queryByRole("textbox")).not.toBeInTheDocument());
      fireEvent.keyDown(reader, { key: "Escape" });
      expect(onClose).toHaveBeenCalledTimes(1);
    } finally {
      cleanup();
      session.mockRestore();
      fetchMock.mockRestore();
      if (originalScroll) Object.defineProperty(HTMLElement.prototype, "scrollIntoView", originalScroll);
      else delete HTMLElement.prototype.scrollIntoView;
    }
  });

  it("ESC col pannello del tutor aperto NON chiude la lezione", () => {
    const { onClose } = renderReader();
    // Un altro dialogo (Radix) è aperto: l'ESC deve chiudere quello.
    const altro = document.createElement("div");
    altro.setAttribute("role", "dialog");
    altro.setAttribute("data-state", "open");
    document.body.appendChild(altro);

    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
    altro.remove();
  });

  it("gli esercizi arrivano con le opzioni mescolate e la risposta giusta al suo posto", () => {
    const attesi = prepareLessonExercises(lesson.exercises, lesson.id);
    // la lezione qui sopra ha 2 parti, quindi l'esercizio 1 è lo step 4
    window.localStorage.setItem(
      "erga:lesson-resume:lezione-1",
      JSON.stringify({ step: 4, savedAt: Date.now() }),
    );
    renderReader();

    const opzioniAttese = attesi[0].options!;
    expect(opzioniAttese).not.toEqual(exercises[0].options);

    for (const etichetta of opzioniAttese) {
      expect(screen.getByText(etichetta)).toBeTruthy();
    }
    // e la risposta corretta è ancora quella vera (indicizzata bene)
    const corretto = opzioniAttese[attesi[0].correct_index!];
    expect(corretto).toBe("Anidride carbonica");
  });

  it("torna indietro con la freccia (e scala il segnalibro)", async () => {
    enableReducedMotion();
    renderReader();
    fireEvent.click(screen.getByRole("button", { name: /Continua/ }));
    expect(screen.getByText(/☀️ La luce/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Torna indietro" }));
    expect(screen.getByText("Concetto chiave")).toBeTruthy();
  });
});

describe("P50 feedback degli esercizi — annuncio ai lettori di schermo", () => {
  beforeEach(() => {
    document.documentElement.classList.add("reduce-motion");
  });

  afterEach(() => {
    cleanup();
    document.documentElement.classList.remove("reduce-motion");
  });

  it("la risposta giusta viene annunciata", () => {
    render(
      <MultipleChoice
        question="Quale gas assorbono le piante?"
        options={["Ossigeno", "Anidride carbonica", "Azoto", "Elio"]}
        correctIndex={1}
        onComplete={vi.fn()}
        isCompleted={false}
      />,
    );

    fireEvent.click(screen.getByText("Anidride carbonica"));
    const annuncio = screen.getByRole("status");
    expect(annuncio.getAttribute("aria-live")).toBe("polite");
    expect(annuncio.textContent).toMatch(/Perfetto/);
  });

  it("quando sbagli viene annunciata anche qual era la risposta corretta", () => {
    const onComplete = vi.fn();
    render(
      <MultipleChoice
        question="Quale gas assorbono le piante?"
        options={["Ossigeno", "Anidride carbonica", "Azoto", "Elio"]}
        correctIndex={1}
        onComplete={onComplete}
        isCompleted={false}
      />,
    );

    fireEvent.click(screen.getByText("Elio"));
    expect(onComplete).toHaveBeenCalledWith(false);
    const annuncio = screen.getByRole("status");
    expect(annuncio.textContent).toMatch(/La risposta corretta era: Anidride carbonica/);
  });
});


describe("🅐 FONDAMENTA — gating, esito del completamento e testo scalabile", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove("reduce-motion");
  });

  afterEach(() => {
    cleanup();
    document.documentElement.classList.remove("reduce-motion");
  });

  /** Avanza di n passi rispondendo agli esercizi quando servito. */
  async function attraversa(n: number) {
    for (let i = 0; i < n; i++) {
      const avanzaBtn = screen.queryByRole("button", {
        name: /^(continua|rispondi per continuare|prossima lezione|completa percorso)$/i,
      });
      if (!avanzaBtn) return; // lezione già completata
      if (avanzaBtn.hasAttribute("disabled")) {
        const candidati = screen
          .getAllByRole("button")
          .filter((b) => !b.hasAttribute("disabled"))
          .filter((b) => /ossigeno|anidride|azoto|elio|vero|falso/i.test(b.textContent ?? ""));
        expect(candidati.length).toBeGreaterThan(0);
        fireEvent.click(candidati[0]);
        // auto-invio del quiz: attende il reveal
        await waitFor(
          () =>
            expect(
              screen.getByRole("button", {
                name: /^(continua|rispondi per continuare|prossima lezione|completa percorso)$/i,
              }),
            ).toBeEnabled(),
          { timeout: 3000 },
        );
      }
      fireEvent.click(
        screen.getByRole("button", {
          name: /^(continua|rispondi per continuare|prossima lezione|completa percorso)$/i,
        }),
      );
      // transizione tra passi (250 ms se il movimento non è ridotto)
      await new Promise((r) => setTimeout(r, 320));
    }
  }

  it("il pulsante resta bloccato finché l'esercizio non è risposto", () => {
    window.localStorage.setItem(
      "erga:lesson-resume:lezione-1",
      JSON.stringify({ step: 4, savedAt: Date.now() }),
    );
    renderReader();
    const btn = screen.getByRole("button", { name: /rispondi per continuare/i });
    expect(btn).toBeDisabled();
  });

  it("a fine lezione consegna esito esercizi e secondi attivi a onComplete", async () => {
    const { onComplete } = renderReader();
    // 7 passi: concept, 2 parti, esempio, 2 esercizi, sintesi
    await attraversa(7);
    expect(onComplete).toHaveBeenCalledWith({
      correct: expect.any(Number),
      total: 2,
      activeSeconds: expect.any(Number),
    });
  });

  it("nessuna misura di testo in pixel fissi: solo rem (il cursore «testo grande» funziona)", () => {
    const srcFile = readFileSync(
      join(__dirname, "..", "..", "src", "components", "studio", "FullscreenLesson.tsx"),
      "utf8",
    );
    expect(srcFile.match(/text-\[\d+px\]/g)).toBeNull();
  });
});

