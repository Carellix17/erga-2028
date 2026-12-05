import { ArrowUpRight, BookOpen, CalendarDays, Check, ClipboardCheck, Clock, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface TimelineTask {
  id: string;
  title: string;
  time?: string | null;
  subject?: string | null;
  isCompleted?: boolean;
  canStartFocus?: boolean;
  focusLabel?: string;
  kind?: "study" | "test" | "assignment" | "evaluation";
}

export interface DailyTimelineProps {
  tasks?: TimelineTask[];
  title?: string;
  seeAllLabel?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyCtaLabel?: string;
  onTaskClick?: (taskId: string) => void;
  onSeeAll?: () => void;
}

function taskIcon(kind: TimelineTask["kind"]): LucideIcon {
  if (kind === "study") return BookOpen;
  if (kind === "test" || kind === "evaluation") return ClipboardCheck;
  return CalendarDays;
}

const dayCardClass = "materia-surface materia-timeline min-w-0";
const dayButtonClass =
  "materia-control materia-press flex min-h-11 w-full items-center justify-center px-4 py-2 text-sm font-medium";

export function DailyTimeline({
  tasks = [],
  title = "Oggi",
  seeAllLabel = "Vedi tutto",
  emptyTitle = "Nessuna attività prevista",
  emptyDescription,
  emptyCtaLabel,
  onTaskClick,
  onSeeAll,
}: DailyTimelineProps) {
  if (tasks.length === 0) {
    return (
      <section className={dayCardClass} data-material="plan">
        <h2 className="text-lg font-medium">{emptyTitle}</h2>
        {emptyDescription && (
          <p className="mt-1 materia-muted text-base leading-snug">{emptyDescription}</p>
        )}
        {emptyCtaLabel && onSeeAll && (
          <button type="button" onClick={onSeeAll} className={`mt-4 ${dayButtonClass}`}>
            {emptyCtaLabel}
          </button>
        )}
      </section>
    );
  }

  return (
    <section className={dayCardClass} data-material="plan">
      <div className="px-2 pb-3 pt-1">
        <h2 className="text-lg font-medium">{title}</h2>
      </div>

      <ul className="materia-well px-1">
        {tasks.map((task) => {
          const Icon = taskIcon(task.kind);
          const focusAvailable = Boolean(onTaskClick && task.canStartFocus && !task.isCompleted);
          const Entry = focusAvailable ? "button" : "div";
          return (
            <li key={task.id} className="materia-task">
              <Entry
                {...(focusAvailable ? {
                  type: "button" as const,
                  onClick: () => onTaskClick?.(task.id),
                  "data-haptic": "medium",
                  "aria-label": task.focusLabel,
                } : {})}
                className={cn(
                  "flex min-h-[56px] w-full items-center gap-2.5 rounded-[14px] px-2 py-2 text-left sm:px-3",
                  focusAvailable && "materia-press",
                )}
              >
                <span
                  className="materia-task-icon grid h-10 w-10 shrink-0 place-items-center"
                  data-kind={task.kind}
                >
                  {task.isCompleted ? (
                    <Check className="h-5 w-5" aria-hidden="true" />
                  ) : (
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={cn(
                      "block break-words text-base font-medium leading-snug",
                      task.isCompleted && "materia-muted line-through",
                    )}
                  >
                    {task.title}
                  </span>
                  {(task.subject || task.time) && (
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 materia-muted text-sm">
                      {task.subject && <span className="break-words">{task.subject}</span>}
                      {task.subject && task.time && (
                        <span aria-hidden="true" className="materia-muted">·</span>
                      )}
                      {task.time && (
                        <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {task.time}
                        </span>
                      )}
                    </span>
                  )}
                </span>
                {focusAvailable && <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />}
              </Entry>
            </li>
          );
        })}
      </ul>

      {onSeeAll && (
        <div className="mt-2.5">
          <button type="button" onClick={onSeeAll} className={dayButtonClass}>
            {seeAllLabel}
          </button>
        </div>
      )}
    </section>
  );
}

