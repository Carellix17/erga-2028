import { useKeyboardInset } from "@/hooks/useKeyboardInset";
import { useActiveTime } from "@/hooks/useActiveTime";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useState, useCallback, useMemo, useRef, useEffect } from "react";
import { useTranslation } from "react-i18next";
import { X, ChevronLeft, ChevronRight, Lightbulb, BookOpen, Dumbbell, CheckCircle2, Loader2, Sparkles, Send, Bot, User as UserIcon, RotateCcw, Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { currentLanguage } from "@/i18n";
import { AiActFirstOpen, AiActFootnote } from "@/components/legal/AiActNotice";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ExerciseRenderer, Exercise } from "./exercises/ExerciseRenderer";
import { useLessonQuery, isFreeLessonLimit, type LessonMeta } from "@/hooks/useLessons";
import { cn } from "@/lib/utils";
import { LessonMarkdown } from "./LessonMarkdown";
import { PdfCrop } from "./PdfCrop";
import { useLessonFigures, prefetchLessonFigures, type LessonFigure } from "@/hooks/useLessonFigures";
import { LessonFigureGallery } from "./LessonFigureGallery";
import { useFocus } from "@/contexts/FocusContext";
import { TimerChip } from "@/components/focus/TimerChip";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { useHaptics } from "@/hooks/useHaptics";
import { prepareLessonExercises } from "@/lib/lessonExercises";
import { readLessonResume, saveLessonResume, clearLessonResume } from "@/lib/lessonResume";
import { parseExplanationParts, type ExplanationPart } from "@/lib/lessonParts";

/**
 * FullscreenLesson — lettore della lezione (pilota V2-01, DESIGN.md 2.1 §13).
 * Carta nitida per la lettura (mai vetro), titolo di scena in Lora,
 * spiegazione Inter 18px allineata a sinistra, accento materia su
 * esempio e callout, azione primaria inchiostro a pillola.
 * La LOGICA (step, quiz, figure, prefetch, assistente, ripresa) è intatta:
 * nessun contratto v2, nessuna nuova chiamata backend.
 */

// P24 × MONOCROMO — i box d'evidenziazione usano l'ACCENTO MATERIA
// (--subject-accent): tinta chiara di sfondo + bordo al 30%.
// Gli emoji del contenuto restano il marcatore semantico.
function CalloutBlockquote({ children }: { children?: React.ReactNode }) {
  return (
    <div
      className={cn(
        "squircle-surface my-3 rounded-card border border-border bg-card px-4 py-3 leading-relaxed text-foreground [&>p]:m-0 [&_strong]:font-normal"
      )}
    >
      {children}
    </div>
  );
}

// 🧺 P18: ExplanationPart e il parser delle parti vivono in @/lib/lessonParts.

interface FullscreenLessonProps {
  lesson: {
    id: string;
    title: string;
    concept: string;
    explanation: string;
    example?: string;
    exercises?: Exercise[];
  };
  embedded?: boolean;
  readingMode?: "calma" | "logica";
  lessonNumber: number;
  totalLessons: number;
  onClose: () => void;
  /** Al termine porta con sé l'esito degli esercizi e il tempo di lettura attivo
   * per consentire alla schermata chiamante di registrare il completamento. */
  onComplete: (result: { correct: number; total: number; activeSeconds: number }) => void;
  isLastLesson: boolean;
  nextLessonId?: string | null;
}

type StepType = "concept" | "explanation_part" | "example" | "exercise" | "summary";

interface Step {
  type: StepType;
  exerciseIndex?: number;
  explanationPartIndex?: number;
}

// 🧺 P18 (7 ottobre 2026): il parsing delle parti vive in @/lib/lessonParts
// (funzione pura, testata da src/test/lessonParts.test.ts).
function buildSteps(explanationParts: ExplanationPart[], exercises: Exercise[], hasExample: boolean): Step[] {
  const steps: Step[] = [{ type: "concept" }];
  explanationParts.forEach((_, i) => {
    steps.push({ type: "explanation_part", explanationPartIndex: i });
  });
  if (hasExample) steps.push({ type: "example" });
  exercises.forEach((_, i) => {
    steps.push({ type: "exercise", exerciseIndex: i });
  });
  if (exercises.length > 0) steps.push({ type: "summary" });
  return steps;
}

/** Use the existing Radix focus/scroll management for immersive reading. */
function ReaderSurface({ embedded, onClose, children }: { embedded?: boolean; onClose: () => void; children: React.ReactElement }) {
  const restoreFocus = useRef(document.activeElement as HTMLElement | null);
  if (embedded) return children;
  return (
    <DialogPrimitive.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#0a0a0a]" />
        <DialogPrimitive.Content asChild aria-describedby={undefined}
          onCloseAutoFocus={(event) => { event.preventDefault(); if (restoreFocus.current?.isConnected) restoreFocus.current.focus(); }}>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Scroll reset with a jsdom-safe fallback. */
function scrollToTop(el: HTMLElement | null) {
  if (!el) return;
  try {
    el.scrollTo?.({ top: 0 });
  } catch {
    el.scrollTop = 0;
  }
}

export function FullscreenLesson({
  lesson, lessonNumber, totalLessons, onClose, onComplete, isLastLesson, nextLessonId, embedded = false, readingMode = "calma",
}: FullscreenLessonProps) {
  const { t } = useTranslation();
  const { getSeconds: getActiveSeconds } = useActiveTime(true);
  const { triggerLight, triggerSuccess, triggerError } = useHaptics();
  const { isActive: focusActive } = useFocus();
  const explanationParts = useMemo(
    () =>
      parseExplanationParts(lesson.explanation, {
        explanation: t("lesson.explanationFallback"),
        part: (n) => t("lesson.partFallback", { number: n }),
      }),
    [lesson.explanation, t],
  );
  const { figures, loading: figuresLoading } = useLessonFigures(lesson.id);

  // Pre-fetch the next lesson's figures so they're already cached
  // by the time the user moves on.
  useEffect(() => {
    if (nextLessonId) prefetchLessonFigures(nextLessonId);
  }, [nextLessonId]);

  // P50 — Gli esercizi entrano in scena con le opzioni MESCOLATE. L'ordine è
  // stabile (dipende dall'impronta dell'esercizio, non dal momento): tornare
  // indietro o riaprire la lezione non fa ballare le risposte sotto il dito.
  const exercises = useMemo(
    () => prepareLessonExercises(lesson.exercises, lesson.id || "lezione"),
    [lesson.exercises, lesson.id],
  );

  const steps = useMemo(
    () => buildSteps(explanationParts, exercises, Boolean(lesson.example)),
    [explanationParts, exercises, lesson.example],
  );

  // Compute which figure indices are referenced in the lesson text, so we can
  // surface unreferenced (“orphan”) figures only in the summary as a fallback.
  const referencedFigureIndices = useMemo(() => {
    const set = new Set<number>();
    const re = /\[FIG:(\d+)\]/g;
    for (const part of explanationParts) {
      let m: RegExpExecArray | null;
      while ((m = re.exec(part.content || "")) !== null) {
        set.add(parseInt(m[1], 10));
      }
    }
    return set;
  }, [explanationParts]);

  const orphanFigures = useMemo(
    () => figures.filter((_, i) => !referencedFigureIndices.has(i)),
    [figures, referencedFigureIndices]
  );

  // 🌿 P50 — SI RIPARTE DA DOVE ERI (dentro la lezione, non solo tra le lezioni).
  // La memoria vive sul dispositivo, scade dopo 30 giorni e non tocca il database.
  const initialStep = useMemo(() => {
    const saved = readLessonResume(lesson.id)?.step ?? 0;
    return Math.min(Math.max(0, saved), Math.max(0, steps.length - 1));
  }, [lesson.id, steps.length]);

  const [currentStep, setCurrentStep] = useState(initialStep);
  const [showResumeNotice, setShowResumeNotice] = useState(initialStep > 0);
  const [exerciseResults, setExerciseResults] = useState<Record<number, boolean>>({});
  const [currentExerciseAnswered, setCurrentExerciseAnswered] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const stepTimerRef = useRef<number | null>(null);

  // ♿ P50 — «Riduci movimento» vale anche per le pause del lettore: chi lo
  // attiva non deve aspettare un'animazione che non vede.
  const prefersReducedMotion = usePrefersReducedMotion();
  const stepDelayMs = prefersReducedMotion ? 0 : 120;
  const [stepDirection, setStepDirection] = useState<"forward" | "back">("forward");

  const step = steps[currentStep];

  // Testo della slide attualmente visibile — passato all'assistente AI.
  const currentSlideText = useMemo(() => {
    switch (step.type) {
      case "concept":
        return `${t("lesson.keyConcept")}:\n${lesson.concept}`;
      case "explanation_part": {
        const p = explanationParts[step.explanationPartIndex ?? 0];
        return p ? `${p.part_title}\n\n${p.content}` : "";
      }
      case "example":
        return `${t("lesson.practicalExample")}:\n${lesson.example ?? ""}`;
      case "exercise": {
        const ex = exercises[step.exerciseIndex ?? 0] as (Exercise & { prompt?: string }) | undefined;
        return ex ? `${t("lesson.currentExercise")}\n${ex.question ?? ex.prompt ?? JSON.stringify(ex)}` : "";
      }
      default:
        return `${t("lesson.summaryOf")} ${lesson.title}`;
    }
  }, [step, lesson, explanationParts, exercises, t]);

  const gotoStep = useCallback((next: number) => {
    const target = Math.min(steps.length - 1, Math.max(0, next));
    setStepDirection(target < currentStep ? "back" : "forward");
    if (stepTimerRef.current !== null) window.clearTimeout(stepTimerRef.current);
    if (stepDelayMs === 0) {
      setCurrentStep(target);
      setCurrentExerciseAnswered(false);
      setIsAnimating(false);
      return;
    }
    setIsAnimating(true);
    stepTimerRef.current = window.setTimeout(() => {
      setCurrentStep(target);
      setCurrentExerciseAnswered(false);
      setIsAnimating(false);
      stepTimerRef.current = null;
    }, stepDelayMs);
  }, [stepDelayMs, steps.length, currentStep]);

  const handleContinue = useCallback(() => {
    if (isAnimating) return;
    if (currentStep < steps.length - 1) {
      triggerLight();
      setShowResumeNotice(false);
      gotoStep(currentStep + 1);
    } else {
      triggerSuccess();
      // Percorso finito: il segnalibro non serve più.
      clearLessonResume(lesson.id);
      // 🅐 FONDAMENTA — l'esito degli esercizi viaggia con il completamento.
      onComplete({
        correct: Object.values(exerciseResults).filter(Boolean).length,
        total: exercises.length,
        activeSeconds: getActiveSeconds(),
      });
    }
  }, [currentStep, steps.length, onComplete, isAnimating, gotoStep, lesson.id, exerciseResults, exercises.length, triggerLight, triggerSuccess, getActiveSeconds]);

  const handleBack = useCallback(() => {
    if (isAnimating || currentStep === 0) return;
    triggerLight();
    setShowResumeNotice(false);
    gotoStep(currentStep - 1);
  }, [currentStep, isAnimating, gotoStep, triggerLight]);

  const handleRestart = useCallback(() => {
    triggerLight();
    if (stepTimerRef.current !== null) window.clearTimeout(stepTimerRef.current);
    stepTimerRef.current = null;
    setIsAnimating(false);
    clearLessonResume(lesson.id);
    setShowResumeNotice(false);
    setExerciseResults({});
    setCurrentExerciseAnswered(false);
    setCurrentStep(0);
    scrollToTop(contentRef.current);
  }, [lesson.id, triggerLight]);

  // 💾 Segna il punto a ogni cambio slide (solo oltre la prima).
  useEffect(() => {
    if (currentStep > 0) saveLessonResume(lesson.id, currentStep);
  }, [lesson.id, currentStep]);

  // 🧹 Il timer della transizione non deve sopravvivere alla chiusura.
  useEffect(() => () => {
    if (stepTimerRef.current !== null) window.clearTimeout(stepTimerRef.current);
  }, []);

  // 📜 Ogni slide nuova parte dall'alto (prima ereditava lo scroll precedente).
  useEffect(() => {
    scrollToTop(contentRef.current);
  }, [currentStep]);

  // ♿ P50 — La lezione è una finestra a schermo pieno: ESC per uscire e fuoco
  // dentro (i lettori di schermo non restano sulla pagina sotto). Se è aperto
  // il pannello del tutor, l'ESC chiude QUEL pannello e non la lezione.
  const previouslyFocusedRef = useRef<Element | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);
  useEffect(() => {
    previouslyFocusedRef.current = document.activeElement;
    rootRef.current?.focus?.();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (embedded && !rootRef.current?.contains(event.target as Node)) return;
      const anotherDialog = Array.from(document.querySelectorAll('[role="dialog"][data-state="open"]')).some((dialog) => dialog !== rootRef.current);
      if (anotherDialog) return;
      onCloseRef.current();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      (previouslyFocusedRef.current as HTMLElement | null)?.focus?.();
    };
  }, [embedded]);

  const handleExerciseComplete = useCallback(
    (correct: boolean) => {
      if (step.exerciseIndex !== undefined) {
        if (correct) triggerSuccess();
        else triggerError();
        setExerciseResults(prev => ({ ...prev, [step.exerciseIndex!]: correct }));
        setCurrentExerciseAnswered(true);
      }
    },
    [step, triggerSuccess, triggerError]
  );

  const correctCount = Object.values(exerciseResults).filter(Boolean).length;
  const canContinue = step.type !== "exercise" || currentExerciseAnswered;

  // Segment the progress bar
  const segments = steps.length;

  return (
    // P24 — il foglio che sale: la lezione entra dal basso arrotondata
    // e si apre a schermo pieno (animate-lesson-sheet-in)
    <ReaderSurface embedded={embedded} onClose={onClose}>
    <div
      ref={rootRef}
      role={embedded ? "region" : "dialog"}
      aria-modal={embedded ? undefined : true}
      aria-label={`${t("lesson.lessonOf", { number: lessonNumber, total: totalLessons })}: ${lesson.title}`}
      tabIndex={-1}
      data-studio=""
      className={cn("no-halo flex min-w-0 flex-col focus:outline-none", embedded ? "relative min-h-[32rem] lg:h-[calc(100dvh-8rem)]" : "fixed inset-y-0 left-4 right-4 z-50 h-dvh animate-lesson-sheet-in sm:left-6 sm:right-6")}
    >
      <div className="lesson-reader studio-surface flex h-full min-h-0 min-w-0 flex-col bg-[#FFFBF4] text-[#0a0a0a]">
      {!embedded && <DialogPrimitive.Title className="sr-only">{t("lesson.lessonOf", { number: lessonNumber, total: totalLessons })}: {lesson.title}</DialogPrimitive.Title>}
      {/* Top bar */}
      <div className="flex-shrink-0 px-4 pt-4 pb-2 safe-area-top">
        <div className="flex items-center gap-2 mb-2">
          {currentStep > 0 ? (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={handleBack}
              className="studio-action rounded-full -ml-1"
              aria-label={t("lesson.back")}
            >
              <ChevronLeft className="w-5 h-5" />
            </Button>
          ) : (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => { triggerLight(); onClose(); }}
              className="studio-action rounded-full -ml-1"
              aria-label={t("lesson.close")}
            >
              <X className="w-5 h-5" />
            </Button>
          )}
          {currentStep > 0 && (
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => { triggerLight(); onClose(); }}
              className="studio-action rounded-full"
              aria-label={t("lesson.close")}
            >
              <X className="w-4 h-4" />
            </Button>
          )}

          {/* Barra a segmenti: sottile, firma sul tratto fatto */}
          <div className="flex-1 flex gap-1 h-1.5">
            {Array.from({ length: segments }).map((_, i) => (
              <div
                key={i}
                className={cn(
                  "flex-1 rounded-sm transition-colors duration-150",
                  i <= currentStep ? "bg-primary" : "bg-surface-container-highest"
                )}
              />
            ))}
          </div>

          {/* Contatore sobrio (o la pillola del focus, se è attiva) */}
          {focusActive ? (
            <TimerChip />
          ) : (
            <span className="font-mono text-xs font-normal tabular-nums text-muted-foreground">
              {currentStep + 1}/{steps.length}
            </span>
          )}
        </div>
        <p className="break-words text-sm text-muted-foreground text-center">
          {t("lesson.lessonOf", { number: lessonNumber, total: totalLessons })} · <span className="font-normal text-foreground">{lesson.title}</span>
        </p>
      </div>

      {/* Content area */}
      <div className="lesson-paper min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-4 sm:py-8 flex flex-col" data-reading-mode={readingMode} ref={contentRef}>
        <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col justify-start">
          {showResumeNotice && (
            <div
              role="status"
              className="mb-4 flex items-center gap-2 rounded-control border border-border bg-card px-4 py-3"
            >
              <RotateCcw className="w-4 h-4 text-muted-foreground shrink-0" strokeWidth={1.75} />
              <p className="body-small text-muted-foreground flex-1">
                {t("lesson.resumeNotice", { number: currentStep + 1, total: steps.length })}
              </p>
              <button
                type="button"
                onClick={handleRestart}
                className="label-medium text-foreground underline underline-offset-2 shrink-0"
              >
                {t("lesson.restart")}
              </button>
            </div>
          )}
          <div key={currentStep} data-direction={stepDirection} data-leaving={isAnimating} className="lesson-step lesson-step-enter">
            {step.type === "concept" && <ConceptStep concept={lesson.concept} />}
            {step.type === "explanation_part" && step.explanationPartIndex !== undefined && (
              <ExplanationPartStep
                part={explanationParts[step.explanationPartIndex]}
                partNumber={step.explanationPartIndex + 1}
                totalParts={explanationParts.length}
                figures={figures}
                figuresLoading={figuresLoading}
              />
            )}
            {step.type === "example" && lesson.example && <ExampleStep example={lesson.example} />}
            {step.type === "exercise" && step.exerciseIndex !== undefined && exercises[step.exerciseIndex] && (
              <ExerciseStep
                exercise={exercises[step.exerciseIndex]}
                exerciseNumber={step.exerciseIndex + 1}
                totalExercises={exercises.length}
                onComplete={handleExerciseComplete}
                isCompleted={currentExerciseAnswered}
              />
            )}
            {step.type === "summary" && (
              <SummaryStep
                correctCount={correctCount}
                totalExercises={exercises.length}
                isLastLesson={isLastLesson}
                orphanFigures={orphanFigures}
              />
            )}
          </div>
        </div>
      </div>

      {/* Bottom action */}
      <div className="lesson-footer flex-shrink-0 border-t border-border bg-sheet px-4 pt-3 pb-4 safe-area-bottom">
        <div className="mx-auto flex w-full max-w-[720px] flex-col gap-3">
          {/* L'assistente mantiene la stessa apertura e lo stesso bootstrap AI;
              il footer condivide ora la colonna del contenuto. */}
          <SlideAIAssistant
            slideText={currentSlideText}
            lessonTitle={lesson.title}
            stepKey={currentStep}
          />
          <Button
            onClick={handleContinue}
            disabled={!canContinue || isAnimating}
            className="studio-action h-auto min-h-12 w-full whitespace-normal px-3 py-3 text-sm tracking-normal"
            size="lg"
          >
            {currentStep === steps.length - 1
              ? isLastLesson ? t("lesson.completePath") : t("lesson.nextLesson")
              : step.type === "exercise" && !currentExerciseAnswered
                ? t("lesson.answerToContinue")
                : t("lesson.continue")}
            {(canContinue || step.type !== "exercise") && <ChevronRight className="w-5 h-5 ml-1" />}
          </Button>
        </div>
      </div>
      </div>
    </div>
    </ReaderSurface>
  );
}

/* ── Step Components ── */

function ConceptStep({ concept }: { concept: string }) {
  const { t } = useTranslation();
  return (
    // V2-01 (DESIGN.md 2.1 §5): il concetto è il TITOLO DI SCENA della
    // lezione — Lora 500, allineato a sinistra, misura da titolo.
    <div className="space-y-6 text-left">
      <div className="inline-flex items-center gap-2 rounded-pill bg-secondary px-3 py-2 text-xs font-semibold text-muted-foreground">
        {t("lesson.keyConcept")}
      </div>
      <div className="lesson-scene-title font-editorial text-[1.625rem] font-medium leading-[1.3] tracking-[-0.01em] text-foreground sm:text-3xl prose prose-sm max-w-none p-0 prose-p:font-medium prose-p:leading-[1.3] prose-p:my-0 prose-table:rounded-card prose-table:overflow-hidden prose-th:bg-secondary prose-th:px-3 prose-th:py-2 prose-td:px-3 prose-td:py-2 prose-td:border-t prose-td:border-outline-variant/60">
        <LessonMarkdown>{concept}</LessonMarkdown>
      </div>
    </div>
  );
}

function ExplanationPartStep({ part, partNumber, totalParts, figures, figuresLoading }: { part: ExplanationPart; partNumber: number; totalParts: number; figures: LessonFigure[]; figuresLoading: boolean }) {
  const { t } = useTranslation();
  const isExample = part.part_title.startsWith("📌") || part.part_title.startsWith("🔍");

  const segments = useMemo(() => {
    const out: Array<{ type: "text"; value: string } | { type: "fig"; figure: LessonFigure } | { type: "fig-pending"; index: number }> = [];
    const text = part.content || "";
    const re = /\[FIG:(\d+)\]/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) out.push({ type: "text", value: text.slice(last, m.index) });
      const idx = parseInt(m[1], 10);
      const fig = figures[idx];
      if (fig) out.push({ type: "fig", figure: fig });
      else if (figuresLoading) out.push({ type: "fig-pending", index: idx });
      // Se il caricamento è finito e la figura non c'è, il segnaposto sparisce
      // in silenzio: mai più riquadri "Figura non disponibile" dentro la slide.
      last = m.index + m[0].length;
    }
    if (last < text.length) out.push({ type: "text", value: text.slice(last) });
    return out.length > 0 ? out : [{ type: "text" as const, value: text }];
  }, [part.content, figures, figuresLoading]);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3 mb-2">
        <div className={cn(
          "w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0",
          isExample ? "bg-accent" : "bg-secondary"
        )}>
          {isExample
            ? <Lightbulb className="w-4 h-4 text-accent-foreground" strokeWidth={1.75} />
            : <BookOpen className="w-4 h-4 text-foreground" strokeWidth={1.75} />}
        </div>
        <div className="flex-1">
          <span className="lesson-scene-title block text-2xl text-foreground">{part.part_title}</span>
          <div className="flex items-center gap-1 mt-2">
            {Array.from({ length: totalParts }).map((_, i) => (
              <div key={i} className={cn("h-1 rounded-sm flex-1 transition-all duration-300",
                i < partNumber ? "bg-primary" : "bg-surface-container-highest")} />
            ))}
          </div>
        </div>
      </div>
      {/* V2-01: la spiegazione vive su CARTA NITIDA (mai vetro): bordo
          filetto pieno, ombra foglio; l'esempio porta l'accento materia. */}
      <div className={cn(
        "space-y-4 py-6",
        isExample
          ? "squircle-surface rounded-card border border-border bg-card"
          : "bg-transparent"
      )}>
        {segments.map((seg, i) => {
          if (seg.type === "text") {
            return seg.value.trim() ? (
              <div key={i} className="font-reading text-[1.125rem] font-normal text-foreground/90 leading-[1.65] prose prose-sm max-w-none prose-p:font-normal prose-p:text-foreground/90 prose-p:leading-[1.65] prose-p:my-3 prose-strong:font-semibold prose-strong:text-foreground prose-em:text-foreground/90 prose-table:my-4 prose-table:rounded-card prose-table:overflow-hidden prose-table:border prose-table:border-outline-variant/60 prose-th:bg-secondary/70 prose-th:text-foreground prose-th:px-3 prose-th:py-2 prose-th:text-left prose-td:px-3 prose-td:py-2 prose-td:border-t prose-td:border-outline-variant/60 prose-hr:my-4 prose-hr:border-outline-variant/60">
                <LessonMarkdown components={{ blockquote: CalloutBlockquote }}>{seg.value}</LessonMarkdown>
              </div>
            ) : null;
          }
          if (seg.type === "fig") {
            return <PdfCrop key={i} url={seg.figure.url} bbox={seg.figure.bbox} description={seg.figure.description} />;
          }
          // fig-pending: il segnaposto esiste solo mentre la figura è in lavorazione
          return (
            <div key={i} className="squircle-surface rounded-2xl bg-surface-container-highest/60 border-2 border-dashed border-outline-variant/60 p-6 flex flex-col items-center justify-center gap-2 min-h-[140px]">
              <Loader2 className="w-6 h-6 text-foreground animate-spin" />
              <p className="body-small text-muted-foreground">{t("lesson.loadingFigure")}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ExampleStep({ example }: { example: string }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-full bg-accent flex items-center justify-center">
          <Lightbulb className="w-4 h-4 text-accent-foreground" strokeWidth={1.75} />
        </div>
        <span className="label-large text-foreground">{t("lesson.practicalExample")}</span>
      </div>
      {/* V2-01: l'esempio porta l'ACCENTO MATERIA (tinta leggera del colore
          del corso, bordo al 30%): stesso trattamento dei callout della lettura. */}
      <div className="squircle-surface space-y-4 rounded-card border border-border bg-card p-6 sm:p-6">
        <div className="font-reading text-[1.125rem] font-normal text-foreground/90 leading-[1.65] prose prose-sm max-w-none prose-p:font-normal prose-p:leading-[1.65] prose-strong:font-semibold prose-table:rounded-card prose-table:overflow-hidden prose-th:bg-secondary/70 prose-th:px-3 prose-th:py-2 prose-td:px-3 prose-td:py-2 prose-td:border-t prose-td:border-outline-variant/60">
          <LessonMarkdown>{example}</LessonMarkdown>
        </div>
      </div>
    </div>
  );
}

function ExerciseStep({
  exercise, exerciseNumber, totalExercises, onComplete, isCompleted,
}: {
  exercise: Exercise; exerciseNumber: number; totalExercises: number;
  onComplete: (correct: boolean) => void; isCompleted: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-full bg-secondary flex items-center justify-center">
            <Dumbbell className="w-5 h-5 text-foreground" strokeWidth={1.75} />
          </div>
          <div>
            <span className="label-large text-foreground">{t("lesson.exercise", { number: exerciseNumber })}</span>
            <p className="body-small text-muted-foreground">{t("lesson.exerciseOf", { number: exerciseNumber, total: totalExercises })}</p>
          </div>
        </div>
        <div className="flex gap-2">
          {Array.from({ length: totalExercises }).map((_, i) => (
            <div
              key={i}
              className={cn(
                "w-2 h-2 rounded-full transition-all",
                i < exerciseNumber - 1 ? "bg-tertiary" : i === exerciseNumber - 1 ? "bg-primary scale-125" : "bg-surface-container-highest"
              )}
            />
          ))}
        </div>
      </div>
      <div className="squircle-surface rounded-card border border-border bg-card p-6 shadow-tactile">
        <ExerciseRenderer exercise={exercise} onComplete={onComplete} isCompleted={isCompleted} />
      </div>
    </div>
  );
}

function SummaryStep({ correctCount, totalExercises, isLastLesson, orphanFigures }: { correctCount: number; totalExercises: number; isLastLesson: boolean; orphanFigures: LessonFigure[] }) {
  const { t } = useTranslation();
  const percentage = totalExercises > 0 ? Math.round((correctCount / totalExercises) * 100) : 0;

  return (
    <div className="text-center space-y-6">
      <div className="w-20 h-20 rounded-full mx-auto bg-secondary flex items-center justify-center">
        <CheckCircle2 className="w-9 h-9 text-tertiary" strokeWidth={1.75} />
      </div>

      <div>
        <p className="mb-2 font-display text-2xl font-medium leading-tight text-foreground">
          {t("lesson.lessonCompleted")}
        </p>
        <p className="text-sm text-muted-foreground">
          {t("lesson.exercisesCorrect", { correct: correctCount, total: totalExercises, percent: percentage })}
        </p>
      </div>

      <p className="body-small text-muted-foreground">
        {isLastLesson ? t("lesson.pressToComplete") : t("lesson.pressToNext")}
      </p>

      {orphanFigures.length > 0 && (
        <div className="mt-6 pt-6 border-t border-outline-variant/40 text-left">
          <LessonFigureGallery
            figures={orphanFigures}
            title={t("lesson.otherImages")}
            subtitle={t("lesson.figuresNotCited")}
            compact
          />
        </div>
      )}
    </div>
  );
}

/* ── Assistente AI fluttuante (solo dentro la slide) ── */

interface SlideAIMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
}

function SlideAIAssistant({
  slideText,
  lessonTitle,
  stepKey,
}: {
  slideText: string;
  lessonTitle: string;
  stepKey: number;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const keyboard = useKeyboardInset();
  const [messages, setMessages] = useState<SlideAIMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const bootstrappedFor = useRef<number | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 250);
  }, [open]);

  // Alla chiusura della finestra: azzera, così alla prossima apertura parte
  // una spiegazione fresca della slide su cui sei in quel momento.
  const handleOpenChange = (v: boolean) => {
    setOpen(v);
    if (!v) {
      bootstrappedFor.current = null;
      setMessages([]);
      setInput("");
    }
  };

  const callAI = useCallback(
    async (history: SlideAIMessage[]) => {
      const { data: { session } } = await supabase.auth.getSession();
      const authToken = session?.access_token || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

      const apiMessages = history.map((m) => ({ role: m.role, content: m.content }));

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/lesson-chat`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            messages: apiMessages,
            lessonContent: slideText,
            lessonTitle,
            language: currentLanguage(),
          }),
        }
      );
      if (!response.ok) throw new Error(`Errore ${response.status}`);

      const reader = response.body?.getReader();
      if (!reader) throw new Error("No body");
      const decoder = new TextDecoder();
      const assistantId = String(Date.now() + Math.random());
      let assistantText = "";
      let buf = "";

      setMessages((prev) => [...prev, { id: assistantId, role: "assistant", content: "" }]);

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        let idx: number;
        while ((idx = buf.indexOf("\n")) !== -1) {
          let line = buf.slice(0, idx);
          buf = buf.slice(idx + 1);
          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (!line.startsWith("data: ")) continue;
          const jsonStr = line.slice(6).trim();
          if (jsonStr === "[DONE]") break;
          try {
            const parsed = JSON.parse(jsonStr);
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              assistantText += delta;
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantId ? { ...m, content: assistantText } : m))
              );
            }
          } catch { /* skip */ }
        }
      }
    },
    [slideText, lessonTitle]
  );

  // Bootstrap: quando la chat viene aperta (o la slide cambia mentre è aperta),
  // genera automaticamente una spiegazione approfondita della slide corrente.
  useEffect(() => {
    if (!open) return;
    if (bootstrappedFor.current === stepKey) return;
    bootstrappedFor.current = stepKey;

    setMessages([]);
    setIsLoading(true);
    const seed: SlideAIMessage = {
      id: "seed-" + stepKey,
      role: "user",
      content: t("lesson.aiSeedPrompt"),
    };
    callAI([seed])
      .catch(() =>
        setMessages([
          {
            id: "err",
            role: "assistant",
            content: t("lesson.aiError"),
          },
        ])
      )
      .finally(() => setIsLoading(false));
  }, [open, stepKey, callAI, t]);

  const handleSend = useCallback(async () => {
    const text = input.trim();
    if (!text || isLoading) return;
    const userMsg: SlideAIMessage = { id: String(Date.now()), role: "user", content: text };
    const next = [...messages, userMsg];
    setMessages(next);
    setInput("");
    setIsLoading(true);
    try {
      await callAI(next);
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: String(Date.now() + 1), role: "assistant", content: t("lesson.aiReplyError") },
      ]);
    } finally {
      setIsLoading(false);
    }
  }, [input, isLoading, messages, callAI, t]);

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex h-11 w-fit items-center justify-center gap-2 rounded-button px-3",
            "bg-card text-sm font-medium text-foreground border border-outline-variant/60",
            "hover:bg-surface-container-high transition-colors"
          )}
          aria-label={t("lesson.explainBetterSlide")}
          title={t("lesson.explainBetter")}
        >
          <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          <span>{t("lesson.explainShort")}</span>
        </button>
      </SheetTrigger>
      {/* 🎨 P9a — sfondo avorio e angoli ora li mette il foglio stesso */}
      <SheetContent
        side="bottom"
        className="inset-x-4 pb-safe max-h-[92dvh] h-[85dvh] p-0 flex flex-col gap-0 sm:inset-x-6"
        style={{ bottom: keyboard.inset, ...(keyboard.inset > 0 && keyboard.viewportHeight ? { maxHeight: keyboard.viewportHeight } : {}) }}
      >
        {/* Header */}
        <SheetHeader className="flex min-h-16 flex-row items-center gap-3 px-4 py-3 pr-16 border-b border-border/40 flex-shrink-0 space-y-0 text-left">
          <div className="w-9 h-9 rounded-full bg-secondary flex items-center justify-center flex-shrink-0">
            <Sparkles className="w-4 h-4 text-foreground" strokeWidth={1.75} />
          </div>
          <div className="flex-1 min-w-0">
            <SheetTitle className="label-medium font-semibold text-foreground truncate">{t("lesson.tutor")}</SheetTitle>
            <p className="label-small text-muted-foreground truncate">{lessonTitle}</p>
          </div>
        </SheetHeader>

        {/* Messaggi */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-3 scrollbar-thin">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={cn(
                "flex gap-2 animate-fade-up",
                msg.role === "user" ? "flex-row-reverse" : "flex-row"
              )}
            >
              <div
                className={cn(
                  "w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5",
                  msg.role === "assistant" ? "bg-secondary" : "bg-secondary/60"
                )}
              >
                {msg.role === "assistant" ? (
                  <Bot className="w-3.5 h-3.5 text-foreground" strokeWidth={1.75} />
                ) : (
                  <UserIcon className="w-3.5 h-3.5 text-foreground/70" strokeWidth={1.75} />
                )}
              </div>
              <div
                className={cn(
                  "max-w-[82%] px-4 py-3 rounded-control text-base leading-relaxed",
                  msg.role === "assistant"
                    ? "bg-surface-container-high text-foreground rounded-bl-md prose prose-base max-w-none prose-p:my-2"
                    : "bg-primary text-primary-foreground rounded-br-md whitespace-pre-wrap"
                )}
              >
                {msg.role === "assistant" ? (
                  <LessonMarkdown>{msg.content || "…"}</LessonMarkdown>
                ) : (
                  msg.content
                )}
              </div>
            </div>
          ))}
          {isLoading && messages[messages.length - 1]?.role !== "assistant" && (
            <div className="flex gap-2">
              <div className="w-7 h-7 rounded-full bg-secondary flex items-center justify-center">
                <Bot className="w-3.5 h-3.5 text-foreground" strokeWidth={1.75} />
              </div>
              <div className="bg-surface-container-high squircle-corners rounded-2xl rounded-bl-md px-3 py-3">
                <div className="flex gap-1">
                  {[0, 150, 300].map((d) => (
                    <div
                      key={d}
                      className="w-1.5 h-1.5 bg-muted-foreground rounded-full animate-pulse"
                      style={{ animationDelay: `${d}ms` }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div className="px-3 pt-2 pb-3 border-t border-border/40 flex-shrink-0 bg-background">
          <AiActFirstOpen />
          <AiActFootnote className="pb-2" />
          <div className="flex gap-2 items-end">
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              aria-label={t("lesson.askPlaceholder")}
              placeholder={t("lesson.askPlaceholder")}
              rows={1}
              disabled={isLoading}
              className={cn(
                "min-w-0 flex-1 resize-none rounded-control px-3 py-3 text-base",
                "bg-surface-container-high border border-outline-variant/60",
                "focus:outline-none focus:ring-2 focus:ring-white/30",
                "placeholder:text-muted-foreground max-h-28 overflow-y-auto",
                "disabled:opacity-50"
              )}
              style={{ minHeight: "42px" }}
            />
            <Button
              size="icon"
              onClick={handleSend}
              disabled={!input.trim() || isLoading}
              aria-label={t("lesson.sendMessage")}
              className="h-11 w-11 flex-shrink-0"
            >
              <Send className="w-4 h-4" />
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}


// ⚡ P16 — Il TORNELLO della singola lezione.
// La struttura del percorso è già disegnata (metadati leggeri); qui carichiamo
// SOLO il contenuto della lezione che stai aprendo — caricamento mirato su di
// lei, mai su tutta la pagina. In cache 24h: riaprirla è gratis.
export function FullscreenLessonGate({
  meta,
  contextId,
  ...props
}: Omit<FullscreenLessonProps, "lesson"> & {
  meta: LessonMeta;
  contextId: string | null;
}) {
  const { t } = useTranslation();
  const lessonQuery = useLessonQuery(contextId, meta.lesson_order);
  const full = lessonQuery.data;
  const proRequired = isFreeLessonLimit(lessonQuery.error);
  const failed = lessonQuery.isError || (lessonQuery.isSuccess && !full);

  if (!full) {
    return (
      <ReaderSurface embedded={props.embedded} onClose={props.onClose}>
      <div role={props.embedded ? "region" : "dialog"} aria-label={meta.title} aria-modal={props.embedded ? undefined : true} aria-busy={!failed} data-studio="" className="no-halo fixed inset-0 z-50 flex overflow-y-auto bg-background px-4 text-foreground sm:px-6">
        <div className="flex min-h-0 w-full flex-col items-center justify-center gap-4 py-8">
        {!failed && <div className="w-16 h-16 rounded-full bg-card flex items-center justify-center">
          <Loader2 className="w-7 h-7 text-foreground animate-spin" />
        </div>}
        {proRequired && <Lock className="h-8 w-8 text-foreground" aria-hidden="true" />}
        {props.embedded ? (
          <h2 className="break-words font-display font-semibold text-lg text-foreground text-center px-8 max-w-sm">{meta.title}</h2>
        ) : (
          <DialogPrimitive.Title className="break-words font-display font-semibold text-lg text-foreground text-center px-8 max-w-sm">{meta.title}</DialogPrimitive.Title>
        )}
        <p role={failed ? "alert" : "status"} className="max-w-sm text-base text-muted-foreground text-center">{proRequired ? t("lesson.freeLimit") : failed ? t("lesson.loadError") : t("lesson.openingLesson")}</p>
        {proRequired && <Button asChild variant="outline" className="min-h-11 rounded-full"><a href="/app/impostazioni/account">{t("lesson.viewPlan")}</a></Button>}
        {failed && !proRequired && <Button type="button" variant="outline" disabled={lessonQuery.isFetching} className="min-h-11 rounded-full" onClick={() => void lessonQuery.refetch()}>{t("lesson.retry")}</Button>}
        <Button
          type="button"
          variant="outline"
          onClick={props.onClose}
          className="min-h-11 rounded-full"
        >
          {t("lesson.backToPath")}
        </Button>
        </div>
      </div>
      </ReaderSurface>
    );
  }

  return (
    <FullscreenLesson
      key={full.id}
      lesson={{
        id: full.id,
        title: full.title,
        concept: full.concept ?? "",
        explanation: full.explanation ?? "",
        example: full.example,
        exercises: full.exercises,
      }}
      {...props}
    />
  );
}


