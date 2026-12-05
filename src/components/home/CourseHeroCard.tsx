import type { CSSProperties } from "react";
import { ArrowRight, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";

interface CourseHeroCardProps {
  /** Titolo del corso attivo. Se manca, la card mostra lo stato vuoto. */
  courseTitle?: string | null;
  /** Etichetta soprastante il titolo del corso, es. "Percorso attivo". */
  eyebrowText?: string | null;
  /** Titolo della lezione da riprendere. */
  lessonTitle?: string | null;
  /** Riga di metadati sotto la lezione, es. "Lezione 7 di 28". */
  lessonMetaText?: string | null;
  /** Avanzamento del percorso 0-100, mostrato nella barra lineare. */
  progressPercent?: number | null;
  /** Etichetta accessibile della barra, es. "Avanzamento del percorso: 20%". */
  progressAriaLabel?: string | null;
  /** Etichetta della CTA primaria, es. "Riprendi lezione". */
  primaryCtaLabel?: string | null;
  onPrimaryCta?: () => void;
  /** Stato vuoto: titolo, descrizione, CTA e azione. */
  emptyTitle?: string | null;
  emptyDescription?: string | null;
  emptyCtaLabel?: string | null;
  onEmptyCta?: () => void;
}

function clampPercent(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(100, Math.max(0, Math.round(value)))
    : 0;
}

const lessonCtaClass =
  "materia-control materia-press h-auto min-h-12 w-full whitespace-normal text-balance";

export function CourseHeroCard({
  courseTitle,
  eyebrowText,
  lessonTitle,
  lessonMetaText,
  progressPercent,
  progressAriaLabel,
  primaryCtaLabel,
  onPrimaryCta,
  emptyTitle,
  emptyDescription,
  emptyCtaLabel,
  onEmptyCta,
}: CourseHeroCardProps) {
  const active = Boolean(courseTitle && lessonTitle && primaryCtaLabel);
  const percent = clampPercent(progressPercent);

  return (
    <article className="materia-surface materia-course min-w-0" data-material="action">
      <div className="flex items-center justify-between gap-3">
        {eyebrowText && (
          <span className="materia-course-meta rounded-[10px] px-2.5 py-1 text-xs">{eyebrowText}</span>
        )}
        <BookOpen className="ml-auto h-5 w-5 shrink-0 text-white" aria-hidden="true" />
      </div>

      <div className="py-7 sm:py-9">
        <h2 className="materia-course-title break-words text-[clamp(1.45rem,3vw,2.25rem)] font-medium leading-[1.13] tracking-[-0.03em]">
          {active ? courseTitle : emptyTitle ?? "Scegli o carica il tuo primo percorso"}
        </h2>
        {(active ? lessonTitle : emptyDescription) && (
          <p className="materia-course-title mt-2 max-w-[42ch] break-words text-base leading-snug">
            {active ? lessonTitle : emptyDescription}
          </p>
        )}
      </div>

      <div>
        {active && (
          <div className="materia-course-meta mb-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[12px] px-3 py-2">
            {lessonMetaText && <p className="break-words text-xs">{lessonMetaText}</p>}
            <div
              role="progressbar"
              aria-label={progressAriaLabel ?? "Avanzamento del percorso"}
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="materia-course-progress h-1 min-w-8 flex-1 overflow-hidden"
              style={{ "--materia-progress": percent / 100 } as CSSProperties}
            >
              <span />
            </div>
            <span className="materia-display shrink-0 text-lg leading-none">{percent}%</span>
          </div>
        )}
        {(active ? primaryCtaLabel : emptyCtaLabel) && (
          <Button
            onClick={active ? onPrimaryCta : onEmptyCta}
            className={lessonCtaClass}
            data-emphasis="primary"
          >
            {active ? primaryCtaLabel : emptyCtaLabel}
            <ArrowRight aria-hidden="true" />
          </Button>
        )}
      </div>
    </article>
  );
}
