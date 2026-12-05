import { useEffect, useRef, useState, type ReactNode } from "react";
import { BellOff, Check, Pause, Play, Plus, Square } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { PushPrePrompt } from "@/components/focus/PushPrePrompt";
import { formatMMSS, useFocus, useOptionalFocus } from "@/contexts/FocusContext";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { useSubscription } from "@/hooks/useSubscription";
import { hasFeature } from "@/lib/features";
import type { FocusEndReason, FocusPhase } from "@/lib/focusClock";

interface TimerPanelProps {
  trigger: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mobile: boolean;
}

function phaseLabel(phase: FocusPhase, t: ReturnType<typeof useTranslation>["t"]): string {
  if (phase === "short") return t("focusTimer.phaseShort");
  if (phase === "long") return t("focusTimer.phaseLong");
  return t("focusTimer.phaseFocus");
}

function endReason(phaseOverrun: number): FocusEndReason {
  return phaseOverrun > 0 ? "overrun" : "finished";
}

function TimerPanelContent() {
  const { t } = useTranslation();
  const { isPro, loading: subscriptionLoading } = useSubscription();
  const showCustomPomodoroLabel = !subscriptionLoading && !hasFeature("custom_pomodoro", isPro);
  const {
    task,
    phase,
    remaining,
    overrun,
    isActive,
    isRunning,
    isSyncing,
    sessionKey,
    toggleRun,
    addFiveMinutes,
    endWithReason,
  } = useFocus();
  const {
    capability,
    permission,
    subscriptionStatus,
    isSubscribed,
    subscribe,
    enableFromUserGesture,
  } = usePushNotifications();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const lessonRange = task?.lessonFrom != null && task.lessonTo != null
    ? task.lessonFrom === task.lessonTo
      ? t("focusTimer.lessonNumber", { number: task.lessonFrom + 1 })
      : t("focusTimer.lessonRange", { from: task.lessonFrom + 1, to: task.lessonTo + 1 })
    : null;
  const countdown = overrun > 0
    ? t("focusTimer.overrun", { time: formatMMSS(overrun) })
    : formatMMSS(remaining);

  return (
    <div className="space-y-4">
      <div className="min-w-0">
        <p className="text-base font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          {phaseLabel(phase, t)}
        </p>
        <h2 className="mt-1 truncate font-display text-lg font-semibold text-foreground">
          {task?.subject || task?.label || t("focusTimer.defaultSubject")}
        </h2>
        {task?.subject && task.label && task.label !== task.subject && (
          <p className="mt-0.5 truncate text-base text-muted-foreground">{task.label}</p>
        )}
        {lessonRange && <p className="mt-1 text-base text-muted-foreground">{lessonRange}</p>}
      </div>

      <div className="flex items-center gap-3 materia-well px-3 py-3">
        <div
          aria-hidden="true"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[#93c2b9] text-[#c8eee6]"
        >
          <span className="materia-display text-lg">{Math.floor((overrun > 0 ? overrun : remaining) / 60)}</span>
        </div>
        <p className="materia-display min-w-0 flex-1 text-[1.65rem] text-[#d3ffef]">
          {countdown}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Button
          type="button"
          variant="outline"
          className="materia-control materia-press h-auto min-h-11 justify-start whitespace-normal"
          disabled={isSyncing}
          onClick={toggleRun}
        >
          {isRunning ? <Pause className="mr-2 h-4 w-4" aria-hidden="true" /> : <Play className="mr-2 h-4 w-4" aria-hidden="true" />}
          {isRunning ? t("focusTimer.pause") : t("focusTimer.resume")}
        </Button>
        <Button
          type="button"
          variant="outline"
          className="materia-control materia-press h-auto min-h-11 justify-start whitespace-normal"
          disabled={isSyncing}
          onClick={addFiveMinutes}
        >
          <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
          {t("focusTimer.addFiveMinutes")}
        </Button>
        <Button
          type="button"
          className="materia-control materia-press h-auto min-h-11 justify-start whitespace-normal"
          disabled={isSyncing}
          onClick={() => endWithReason(endReason(overrun))}
        >
          <Check className="mr-2 h-4 w-4" aria-hidden="true" />
          {t("focusTimer.finished")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="materia-control materia-press h-auto min-h-11 justify-start whitespace-normal text-muted-foreground"
          disabled={isSyncing}
          onClick={() => setConfirmOpen(true)}
        >
          <Square className="mr-2 h-4 w-4" aria-hidden="true" />
          {t("focusTimer.interrupt")}
        </Button>
      </div>

      {sessionKey && (
        <PushPrePrompt
          active={isActive}
          isRunning={isRunning}
          sessionKey={sessionKey}
          capability={capability}
          permission={permission}
          subscriptionStatus={subscriptionStatus}
          subscribe={subscribe}
          enableFromUserGesture={enableFromUserGesture}
        />
      )}

      {!isSubscribed && (
        <p role="note" className="flex items-start gap-2 text-base leading-relaxed text-muted-foreground">
          <BellOff className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <span>{t("focusTimer.noScreenAlerts")}</span>
        </p>
      )}

      {showCustomPomodoroLabel && (
        <p role="note" className="rounded-lg border border-cognitive/25 bg-cognitive/5 px-3 py-2 text-sm font-medium text-cognitive">
          {t("focusTimer.customPomodoroPro")}
        </p>
      )}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent data-materia="" className="materia-portal z-[70]">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("focusTimer.interruptTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("focusTimer.interruptDescription")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => endWithReason("interrupted")}>
              {t("focusTimer.confirmInterrupt")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function TimerPanel({ trigger, open, onOpenChange, mobile }: TimerPanelProps) {
  const { t } = useTranslation();
  const focus = useOptionalFocus();
  const previousTitle = useRef<string | null>(null);
  const showPauseTitle = focus?.awaitingChoice === true && focus.phase === "focus";

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (showPauseTitle) {
      previousTitle.current ??= document.title;
      document.title = "⏸ Pausa! · Erga";
    } else if (previousTitle.current !== null) {
      document.title = previousTitle.current;
      previousTitle.current = null;
    }
  }, [showPauseTitle]);

  useEffect(() => () => {
    if (typeof document !== "undefined" && previousTitle.current !== null) {
      document.title = previousTitle.current;
      previousTitle.current = null;
    }
  }, []);

  if (mobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent
          side="bottom"
          data-materia=""
          className="materia-portal materia-bottom-sheet max-h-[min(82dvh,42rem)] overflow-y-auto rounded-t-dialog px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))]"
        >
          <SheetHeader className="mb-5 pr-10 text-left">
            <SheetTitle>{t("focusTimer.panelTitle")}</SheetTitle>
            <SheetDescription>{t("focusTimer.panelDescription")}</SheetDescription>
          </SheetHeader>
          <TimerPanelContent />
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent data-materia="" align="end" sideOffset={8} className="materia-portal max-h-[var(--radix-popover-content-available-height)] w-[21rem] overflow-auto p-4">
        <TimerPanelContent />
      </PopoverContent>
    </Popover>
  );
}
