import { useEffect, useState } from "react";
import { Bell, Factory } from "lucide-react";
import { Button } from "@/components/ui/button";

// 🏭 P10b — LA SALA D'ATTESA DELLA FABBRICA DEI MODULI.
// Si apre quando la fabbrica (server, azione "generateModule") sta costruendo
// un intero vagone di lezioni: barra di avanzamento animata, messaggini che
// cambiano e il cartello che rassicura — puoi anche uscire, arriva la notifica.
// 🌿 P21c ERGA OPAL: vestito sobrio (tondi neutri, niente emoji), motore intatto.

interface ModuleGenerationScreenProps {
  /** Indice del modulo in lavorazione (0-based: la UI mostra +1). */
  moduleIndex: number;
  /** 🏷️ P11d: nome parlante del vagone (titolo AI o derivato), se c'è. */
  moduleTitle?: string | null;
  /** Lezioni del modulo già tornite (arriva dal polling su generation_progress). */
  generatedCount: number;
  /** Lezioni totali di questo giro di fabbrica. */
  totalLessons: number;
  fileName?: string | null;
  /** Chiude solo la schermata: la fabbrica continua a lavorare in background. */
  onCancel: () => void;
}

const tips = [
  "La fabbrica sta tornendo le tue lezioni…",
  "Stiamo scrivendo spiegazioni su misura…",
  "Prepariamo esercizi e quiz per te…",
  "Controlliamo che ogni slide sia chiara…",
  "Quasi fatto, gli ultimi ritocchi…",
];

export function ModuleGenerationScreen({
  moduleIndex,
  moduleTitle,
  generatedCount,
  totalLessons,
  fileName,
  onCancel,
}: ModuleGenerationScreenProps) {
  const [tipIndex, setTipIndex] = useState(0);
  const [animatedProgress, setAnimatedProgress] = useState(0);

  // Messaggini rotanti (come nella schermata di generazione del percorso).
  useEffect(() => {
    const interval = setInterval(() => setTipIndex((i) => (i + 1) % tips.length), 3500);
    return () => clearInterval(interval);
  }, []);

  // Obiettivo della barra: mai letteralmente 0% (altrimenti sembra ferma).
  const targetProgress = totalLessons > 0
    ? Math.min(100, Math.max(8, (generatedCount / totalLessons) * 100))
    : 8;

  // 🌊 P10c: stesso "caricamento unico" dell'anello — tra un paletto reale e
  // l'altro l'ago striscia verso il paletto successivo, senza mai fermarsi.
  const capProgress = totalLessons > 0
    ? Math.min(97, ((generatedCount + 1) / totalLessons) * 100)
    : 30;

  useEffect(() => {
    const timer = setInterval(() => {
      setAnimatedProgress((prev) => {
        const diff = targetProgress - prev;
        if (diff < -0.3) return targetProgress;
        if (diff >= 0.3) return prev + diff * 0.08;
        if (prev < capProgress) {
          const nudge = Math.max(0.015, (capProgress - prev) * 0.004);
          return Math.min(capProgress, prev + nudge);
        }
        return prev;
      });
    }, 40);
    return () => clearInterval(timer);
  }, [targetProgress, capProgress]);

  return (
    // 🌲 P24 — la sala d'attesa NON copre più la lista: è un FOGLIO dal basso.
    // Le lezioni restano visibili dietro (continuità), il velo è opaco e leggero.
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-scrim/40 px-4 animate-fade-in sm:px-6"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-label={`Preparazione modulo ${moduleIndex + 1}`}
        data-studio=""
        data-squircle-edge="bottom"
        className="squircle-surface studio-surface w-full max-w-lg rounded-t-sheet border-t border-[#FFFBF4] bg-[#FFFBF4] p-6 pb-8 text-[#0a0a0a] max-h-[85vh] overflow-y-auto animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Insegna della fabbrica */}
        <div className="flex items-center gap-4 mb-6">
          <div className="relative flex-shrink-0">
            <div className="w-14 h-14 rounded-2xl bg-card shadow-level-1 flex items-center justify-center">
              <Factory className="w-7 h-7 text-foreground" strokeWidth={1.5} />
            </div>
            <div className="absolute -bottom-1.5 -right-1.5 bg-primary text-primary-foreground rounded-sm px-2 py-0.5 text-[10px] font-semibold">
              Modulo {moduleIndex + 1}
            </div>
          </div>
          <div className="flex-1 min-w-0">
            <h2 className="font-display text-lg font-semibold tracking-tight text-foreground leading-snug">
              Sto preparando il modulo {moduleIndex + 1}
            </h2>
            {moduleTitle && (
              <p className="text-sm text-foreground/80 font-semibold truncate mt-0.5">
                «{moduleTitle}»
              </p>
            )}
            {fileName && (
              <p className="text-xs text-muted-foreground font-medium truncate mt-0.5">
                {fileName}
              </p>
            )}
          </div>
        </div>

        {/* Barra di avanzamento */}
        <div className="h-2 rounded-sm bg-secondary overflow-hidden mb-3">
          <div
            className="h-full rounded-sm bg-primary transition-all duration-300"
            style={{ width: `${animatedProgress}%` }}
          />
        </div>
        <div className="flex items-baseline justify-between mb-4">
          <p className="text-sm font-semibold text-foreground tabular-nums">
            Lezione {Math.min(generatedCount, totalLessons)} di {totalLessons}
          </p>
          <p className="body-small text-muted-foreground text-right max-w-[55%] truncate">
            {tips[tipIndex]}
          </p>
        </div>

        {/* Cartello notifica: puoi anche uscire */}
        <div className="squircle-surface rounded-card bg-card p-4 mb-6 flex items-start gap-3">
          <div className="w-9 h-9 rounded-full bg-secondary flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4 text-foreground" strokeWidth={1.75} />
          </div>
          <p className="body-small text-foreground leading-relaxed pt-2">
            Puoi anche uscire da questo foglio o chiudere l'app: ti arriva una
            <strong> notifica</strong> quando il modulo è pronto.
          </p>
        </div>

        <Button variant="outline" className="studio-action w-full h-12" onClick={onCancel}>
          Torna alle lezioni
        </Button>
      </div>
    </div>
  );
}
