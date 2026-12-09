import { Pause, Play, RotateCcw, Minus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useFocus, formatMMSS } from "@/contexts/FocusContext";
import { FocusDialFace } from "./FocusDial";

const phaseKey = { focus: "phaseFocus", short: "phaseShort", long: "phaseLong" } as const;

export function FocusFullscreen() {
  const { t } = useTranslation();
  const {
    remaining, overrun, phaseDurationSeconds, phase, cycle, isRunning, isSyncing, task,
    awaitingChoice, toggleRun, restart, end, minimize, nextPhase, extend, announcement,
  } = useFocus();
  const progress = overrun > 0 ? 1 : 1 - remaining / Math.max(1, phaseDurationSeconds);
  const phaseLabel = t(`focusTimer.${phaseKey[phase]}`);
  const cycleLabel = t("focusTimer.cycleLabel", {
    current: Math.min(cycle + (phase === "focus" ? 1 : 0), 4),
    total: 4,
  });

  return (
    <Dialog open onOpenChange={(open) => { if (!open) minimize(); }}>
      <DialogContent hideClose data-materia="" className="materia-focus-fullscreen">
        <header className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <DialogTitle className="text-xl">{task?.label || t("focusTimer.panelTitle")}</DialogTitle>
            <DialogDescription className="materia-muted mt-1 text-sm">{phaseLabel} · {cycleLabel}</DialogDescription>
          </div>
          <Button size="icon" className="materia-control materia-press" onClick={minimize} aria-label={t("focusTimer.minimize")}>
            <Minus className="h-5 w-5" aria-hidden="true" />
          </Button>
        </header>

        <div className="materia-surface materia-focus-instrument mx-auto grid w-full max-w-[34rem] justify-items-center gap-4 p-4 sm:p-6" data-material="focus">
          <div className="w-full max-w-[21rem]">
            <FocusDialFace progress={progress}>
              <span className="materia-display">{formatMMSS(overrun || remaining)}</span>
              <span className="materia-dial-unit">{overrun > 0 ? t("focusTimer.overrunTitle") : phaseLabel}</span>
            </FocusDialFace>
          </div>
          <span className="sr-only" aria-live="polite">{announcement}</span>

          {awaitingChoice ? (
            <div className="flex w-full flex-col items-center gap-3">
              <p role="status" className="materia-muted text-center">{t(phase === "focus" ? "focusTimer.focusComplete" : "focusTimer.breakComplete")}</p>
              <div className="grid w-full max-w-xs grid-cols-2 gap-2">
                <Button className="materia-control materia-press h-auto min-h-11 whitespace-normal" data-emphasis="primary" onClick={nextPhase} disabled={isSyncing}>
                  {t(phase === "focus" ? "focusTimer.startBreak" : "focusTimer.nextFocus")}
                </Button>
                <Button className="materia-control materia-press" onClick={extend} disabled={isSyncing}>+25 min</Button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-3">
              <Button size="icon-lg" onClick={restart} aria-label={t("focusTimer.restart")} className="materia-control materia-press" disabled={isSyncing}>
                <RotateCcw className="h-5 w-5" aria-hidden="true" />
              </Button>
              <Button size="icon-lg" onClick={toggleRun} aria-label={t(isRunning ? "focusTimer.pause" : "focusTimer.resume")} className="materia-control materia-press h-16 w-16" data-emphasis="primary" disabled={isSyncing}>
                {isRunning ? <Pause className="h-6 w-6" aria-hidden="true" /> : <Play className="h-6 w-6" aria-hidden="true" />}
              </Button>
            </div>
          )}

          <Button variant="ghost" onClick={end} className="materia-control materia-press" disabled={isSyncing}>
            {t("focusTimer.endSession")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
