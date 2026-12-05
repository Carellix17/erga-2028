import { useMemo, useState } from "react";
import { Timer } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useSubscription } from "@/hooks/useSubscription";
import { hasFeature } from "@/lib/features";
import { FocusDurationDial } from "./FocusDial";
import { isSameDay } from "date-fns";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { useStudyEventsQuery } from "@/hooks/useStudyEvents";
import { useUserSubjects } from "@/hooks/useUserSubjects";
import type { FocusTask } from "@/contexts/FocusContext";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStart: (task: FocusTask, customDurationMinutes?: number) => void;
}

export function FocusSetupDialog({ open, onOpenChange, onStart }: Props) {
  const { t } = useTranslation();
  const { isPro, loading } = useSubscription(open);
  const canCustomize = !loading && hasFeature("custom_pomodoro", isPro);
  const [duration, setDuration] = useState<number | null>(null);
  const eventsQuery = useStudyEventsQuery(open);
  const subjectsQuery = useUserSubjects();
  const [selection, setSelection] = useState<string>("");

  const todayEvents = useMemo(() => {
    const today = new Date();
    return (eventsQuery.data ?? []).filter((e) =>
      isSameDay(new Date(e.event_date), today),
    );
  }, [eventsQuery.data]);

  const subjects = subjectsQuery.data ?? [];

  const handleStart = () => {
    if (!selection) return;
    const customDuration = canCustomize ? duration ?? undefined : undefined;
    if (selection.startsWith("event:")) {
      const id = selection.slice("event:".length);
      const ev = todayEvents.find((e) => e.id === id);
      if (ev) {
        const match = subjects.find((s) => s.name === ev.subject);
        onStart({
          label: ev.title,
          subject: ev.subject,
          subjectId: match?.id,
          eventId: ev.id,
          sourceType: "planned",
        }, customDuration);
      }
    } else if (selection.startsWith("subject:")) {
      const id = selection.slice("subject:".length);
      const s = subjects.find((x) => x.id === id);
      if (s) onStart({ label: s.name, subject: s.name, subjectId: s.id, sourceType: "adhoc" }, customDuration);
    } else if (selection === "free") {
      onStart({ label: t("focusTimer.freeStudy"), sourceType: "adhoc" }, customDuration);
    }
    setSelection("");
    setDuration(null);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-materia="" className="materia-portal max-h-[92dvh] max-w-md gap-4 overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display">
            <Timer className="w-5 h-5 text-brand-deep" />
            {t("focusTimer.setupTitle")}
          </DialogTitle>
          <DialogDescription>
            {t("focusTimer.setupDescription")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <Label htmlFor="focus-task" className="text-sm font-medium">{t("focusTimer.activity")}</Label>
          <Select value={selection} onValueChange={setSelection}>
            <SelectTrigger id="focus-task" className="materia-well h-12">
              <SelectValue placeholder={t("focusTimer.selectActivity")} />
            </SelectTrigger>
            <SelectContent data-materia="" className="materia-portal">
              {todayEvents.length > 0 && (
                <>
                  <div className="px-2 py-1 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    {t("focusStats.today.title")}
                  </div>
                  {todayEvents.map((ev) => (
                    <SelectItem key={ev.id} value={`event:${ev.id}`}>
                      {ev.title} · {ev.subject}
                    </SelectItem>
                  ))}
                </>
              )}
              {subjects.length > 0 && (
                <>
                  <div className="px-2 py-1 text-xs font-semibold text-muted-foreground uppercase tracking-wider mt-1">
                    {t("focusTimer.subjects")}
                  </div>
                  {subjects.map((s) => (
                    <SelectItem key={s.id} value={`subject:${s.id}`}>
                      {s.name}
                    </SelectItem>
                  ))}
                </>
              )}
              <div className="px-2 py-1 text-xs font-semibold text-muted-foreground uppercase tracking-wider mt-1">
                {t("focusTimer.otherActivity")}
              </div>
              <SelectItem value="free">{t("focusTimer.freeStudy")}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {canCustomize ? (
          <FocusDurationDial value={duration ?? 25} onChange={setDuration} />
        ) : !loading && (
          <p className="materia-well materia-muted px-3 py-2 text-sm">{t("focusTimer.customPomodoroPro")}</p>
        )}
        <DialogFooter className="gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)} className="materia-control materia-press">
            {t("common.cancel")}
          </Button>
          <Button onClick={handleStart} disabled={!selection} className="materia-control materia-press" data-emphasis="primary">
            {t("focusTimer.startSession")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
