import { AudioLines, ChevronLeft, FlaskConical, MessageCircle, PencilLine, X } from "lucide-react";
import { useRef } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

/**
 * StudioPractice — accessi rapidi alla pratica dalla Home Studio.
 *
 * PracticeLaunchers (P39): DUE card affiancate a tutta larghezza (griglia
 * 2 colonne) per Esercizi e Interrogazione, con le STESSE icone della Home
 * (PencilLine / AudioLines) e l'accento cromatico del corso attivo
 * (variabile CSS --subject-accent, già collegata da useSubjectAccent).
 * La chat con l'AI è uno strumento del Banco (P50: la vecchia sezione
 * Pratica è stata assorbita da Studio, insieme a Palestra scientifica).
 *
 * SheetDrawer (P42): fondo mobile (bottom sheet) con backdrop sfocato e
 * due scatti (scelta ~88% → sessione schermo intero) usato da Esercizi e
 * Interrogazione. La X in alto a destra chiude l'intero flusso.
 *
 * ModuleHeaderCard (P42): card compatta sticky del ramo moduli.
 *
 * SubViewHeader: intestazione con "Torna a Studio" per le sottoviste.
 */

/**
 * 🧭 PERCORSI 2.0 — Strumento di Studio da aprire a schermo intero.
 * Pratica non esiste più come sezione: ogni funzione (chat, esercizi,
 * interrogazione, palestra scientifica) è uno strumento del Banco in Studio.
 */
export type StudioTool = "chat" | "esercizi" | "interrogazione" | "palestra";

export interface PracticeLaunchersProps {
  onOpenChat: () => void;
  onOpenEsercizi: () => void;
  onOpenInterrogazione: () => void;
  /** Presente solo per i percorsi scientifici (matematica, fisica, chimica). */
  onOpenPalestra?: () => void;
  className?: string;
}

function LauncherCard({
  label,
  subtitle,
  icon: Icon,
  onClick,
}: {
  label: string;
  subtitle: string;
  icon: typeof PencilLine;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Apri ${label}`}
      className="squircle-surface flex min-h-[92px] flex-col items-start gap-2 rounded-card border border-border bg-card p-4 text-left text-foreground transition-[transform,background-color] duration-150 hover:bg-white/5 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transform-none"
    >
      <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
      <span className="w-full min-w-0">
        <span className="block break-words text-base font-normal leading-tight text-foreground">{label}</span>
        <span className="mt-0.5 block line-clamp-2 break-words text-sm font-normal text-muted-foreground">{subtitle}</span>
      </span>
    </button>
  );
}

export function PracticeLaunchers({ onOpenChat, onOpenEsercizi, onOpenInterrogazione, onOpenPalestra, className }: PracticeLaunchersProps) {
  return (
    <div className={cn("grid w-full grid-cols-2 gap-3 pt-3 animate-fade-up", className)}>
      <LauncherCard label="Chat" subtitle="Chiedi a Erga" icon={MessageCircle} onClick={onOpenChat} />
      <LauncherCard label="Esercizi" subtitle="Quiz e flashcard" icon={PencilLine} onClick={onOpenEsercizi} />
      <LauncherCard label="Interrogazione" subtitle="Simulazione orale" icon={AudioLines} onClick={onOpenInterrogazione} />
      {onOpenPalestra && (
        <LauncherCard label="Palestra" subtitle="Tutor socratico" icon={FlaskConical} onClick={onOpenPalestra} />
      )}
    </div>
  );
}

export interface SubViewHeaderProps {
  title: string;
  onBack: () => void;
  courseTitle?: string | null;
  backLabel?: string;
}

export function SubViewHeader({ title, onBack, courseTitle, backLabel = "Torna a Studio" }: SubViewHeaderProps) {
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-between gap-3 border-b border-border/40",
        "py-2",
      )}
    >
      <button
        type="button"
        onClick={onBack}
        aria-label={backLabel}
        className="flex h-11 items-center gap-2 rounded-button px-3 text-sm font-semibold text-muted-foreground transition-colors hover:bg-surface-container-high hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
      >
        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        {backLabel}
      </button>
      <div className="min-w-0 text-right">
        <p className="truncate text-sm font-semibold text-foreground">{title}</p>
        {courseTitle && (
          <p className="truncate text-xs text-muted-foreground">{courseTitle}</p>
        )}
      </div>
    </div>
  );
}

export interface ModuleHeaderCardProps {
  courseTitle: string | null;
  moduleIndex: number;
  moduleTitle: string;
  /** P43: colore materia del corso ATTIVO (stesso getSubjectAccent della hero):
   *  la card compatta eredita identica base cromatica, orbs e bagliori. */
  subjectColor: string;
  /** P43: layoutId condiviso con la hero → Framer Motion la MORFA (stesso
   * trucco già usato dal selettore corsi), niente dissolvenze brusche. */
  layoutId?: string;
  onClose: () => void;
}

/**
 * P43 — Livello 2 (percorso a ramo): la HERO del corso si comprime in questa
 * card compatta mantenendo l'IDENTITÀ CROMATICA DELLA MATERIA (stesso
 * CourseCardBackground "studio", stessi orbs, stesso inchiostro a contrasto
 * automatico data-auto-contrast). Titolo del modulo grande e per intero (va
 * a capo, mai troncato), nome del percorso piccolo sotto, X 44px in alto a
 * destra per tornare alla lista dei moduli.
 */
export function ModuleHeaderCard({ courseTitle, moduleIndex, moduleTitle, layoutId, onClose }: ModuleHeaderCardProps) {
  return (
    <motion.div
      layout
      layoutId={layoutId}
      transition={{ layout: { duration: 0.2, ease: [0.22, 1, 0.36, 1] } }}
      className="squircle-surface relative overflow-hidden rounded-card border border-border bg-card text-foreground"
    >
      <div className="relative p-4">
        <div className="pr-14">
          <p className="font-mono text-xs uppercase tracking-[0.08em] text-muted-foreground">
            Modulo {moduleIndex + 1}
          </p>
          <h2 className="mt-0.5 break-words font-sans text-lg font-normal leading-snug text-foreground">
            {moduleTitle}
          </h2>
          {courseTitle && (
            <p className="mt-1 break-words text-xs text-muted-foreground">{courseTitle}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Chiudi modulo"
          className="studio-action absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full transition-[transform,background-color] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background motion-reduce:transform-none"
        >
          <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </div>
    </motion.div>
  );
}

export interface SheetDrawerProps {
  title: string;
  /** "select" = foglio a ~88% del viewport; "active" = schermo intero. */
  step: "select" | "active";
  area?: "study" | "practice";
  onClose: () => void;
  children: React.ReactNode;
}

/** Keeps the current practice tool mounted while the sheet expands. */
export function SheetDrawer({ title, step, onClose, children, area = "practice" }: SheetDrawerProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const opener = useRef(document.activeElement as HTMLElement | null);
  const reducedMotion = usePrefersReducedMotion();
  const transition = { duration: reducedMotion ? 0 : .31, ease: [0.18, 0.72, 0.24, 1] as const };

  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay asChild>
          <motion.div
            className="fixed inset-0 z-50 bg-scrim/75"
            data-materia-backdrop=""
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={transition}
            onClick={onClose}
            aria-hidden="true"
          />
        </Dialog.Overlay>
        <Dialog.Content
          asChild
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            closeRef.current?.focus();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            if (opener.current?.isConnected) opener.current.focus();
          }}
          onPointerDownOutside={(event) => event.preventDefault()}
        >
          <motion.div
            data-step={step}
            data-materia-area={area}
            className="materia-practice-drawer materia-portal materia-bottom-sheet fixed inset-x-2 bottom-0 z-50 flex h-[100dvh] flex-col border text-foreground sm:inset-x-6"
            initial={reducedMotion ? false : { y: "100%" }}
            animate={{ y: step === "active" ? "0%" : "12%" }}
            exit={{ y: "100%" }}
            transition={transition}
          >
            <Dialog.Title className="sr-only">{title}</Dialog.Title>
            <div className="relative flex h-14 shrink-0 items-center justify-center">
              <div className="h-1.5 w-12 rounded-sm bg-muted-foreground/35" aria-hidden="true" />
              <Dialog.Close asChild>
                <button
                  ref={closeRef}
                  type="button"
                  aria-label="Chiudi"
                  className="materia-control materia-press absolute right-3 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </Dialog.Close>
            </div>
            <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
          </motion.div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
