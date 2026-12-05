import { useState } from "react";
import { ArrowUpRight, RefreshCw, Timer } from "lucide-react";
import { useTranslation } from "react-i18next";

import { Button } from "@/components/ui/button";
import { useDelayedLoading } from "@/hooks/useDelayedLoading";
import { HomeDashboardSkeleton } from "./HomeDashboardSkeleton";
import { formatMMSS, useFocus } from "@/contexts/FocusContext";
import { useHomeDashboard, type HomeTask } from "@/hooks/useHomeDashboard";
import { useWelcomeMessage } from "@/hooks/useWelcomeMessage";
import { HomeHeader } from "./HomeHeader";
import { CourseHeroCard } from "./CourseHeroCard";
import { DailyTimeline } from "./DailyTimeline";

interface HomeViewProps {
  onOpenStudio: () => void;
  onResumeLesson: (contextId: string, lessonIndex: number) => void;
  onOpenPlan: () => void;
  onUpload: () => void;
}

const VISIBLE_TASKS = 3;

export function HomeView({
  onOpenStudio,
  onResumeLesson,
  onOpenPlan,
  onUpload,
}: HomeViewProps) {
  const { t } = useTranslation();
  const dashboard = useHomeDashboard();
  const focus = useFocus();
  const [showAllTasks, setShowAllTasks] = useState(false);

  const data = dashboard.data;
  const welcome = useWelcomeMessage({
    userName: data?.displayName ?? "",
  });

  const showHomeSkeleton = useDelayedLoading(dashboard.isLoading, 100);
  if (showHomeSkeleton) return <HomeDashboardSkeleton />;
  if (dashboard.isLoading) return null;

  if (dashboard.isError || !data) {
    return (
      <div className="pb-10 pt-24 md:pt-28">
        <section className="materia-surface mx-auto max-w-xl p-6 text-center" role="alert">
          <RefreshCw className="mx-auto h-8 w-8 text-destructive" aria-hidden="true" />
          <h1 className="mt-4 text-xl font-semibold">{t("home.error.title")}</h1>
          <p className="mt-2 text-base text-muted-foreground">{t("home.error.description")}</p>
          <Button className="materia-control materia-press mt-5 min-h-12" onClick={() => dashboard.refetch()}>
            {t("home.error.retry")}
          </Button>
        </section>
      </div>
    );
  }

  const tasks = showAllTasks ? data.todayTasks : data.todayTasks.slice(0, VISIBLE_TASKS);
  const hiddenTasks = Math.max(0, data.todayTasks.length - VISIBLE_TASKS);
  const resume = data.resumeLesson;
  const activeFocusTime = focus.isActive
    ? focus.overrun > 0
      ? t("focusTimer.overrun", { time: formatMMSS(focus.overrun) })
      : formatMMSS(focus.remaining)
    : null;

  // La card in testa riflette soltanto il percorso reale e la sua lezione.
  const heroIsGenerating = !resume && data.isGenerating;
  const heroHasNoLessons = !resume && !data.isGenerating && data.hasContexts;

  const startTaskFocus = (task: HomeTask) => {
    if (!task.canStartFocus) return;
    focus.startSession({
      label: task.title,
      subject: task.subject,
      eventId: task.sourceId,
      sourceType: "planned",
    });
  };

  return (
    <div className="materia-home min-w-0 pb-4">
      <div className="materia-home-heading">
        <HomeHeader
          greeting={welcome.greeting}
          userName={welcome.name || t("home.resume.studentFallback")}
        />
        <button
          type="button"
          className="materia-surface materia-press materia-focus-shortcut"
          data-material="focus"
          onClick={focus.isActive ? focus.openFullscreen : focus.openSetup}
        >
          <Timer className="h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 text-left">
            <span className="block font-medium">{t("home.focusTimer.title")}</span>
            <span className="materia-muted block text-sm">
              {focus.isActive ? t("focusTimer.panelDescription") : t("home.quick.focusDescription")}
            </span>
          </span>
          {activeFocusTime && <span className="materia-display text-lg">{activeFocusTime}</span>}
          <ArrowUpRight className="ml-auto h-4 w-4 shrink-0" aria-hidden="true" />
        </button>
      </div>

      <div className="materia-home-grid min-w-0">
        <CourseHeroCard
          courseTitle={resume?.courseTitle ?? null}
          eyebrowText={t("home.course.eyebrow")}
          lessonTitle={resume?.lessonTitle ?? null}
          lessonMetaText={
            resume
              ? t("lesson.lessonOf", { number: resume.lessonNumber, total: resume.lessonCount })
              : null
          }
          progressPercent={resume?.progressPercent ?? null}
          progressAriaLabel={
            resume
              ? t("home.course.progressAria", {
                  percent: Math.min(100, Math.max(0, Math.round(resume.progressPercent))),
                })
              : null
          }
          primaryCtaLabel={
            resume
              ? resume.lessonIndex > 0
                ? t("home.resume.continue")
                : t("home.resume.start")
              : null
          }
          onPrimaryCta={resume ? () => onResumeLesson(resume.contextId, resume.lessonIndex) : undefined}
          emptyTitle={
            heroIsGenerating
              ? t("home.resume.generatingTitle")
              : heroHasNoLessons
                ? t("home.resume.noLessonTitle")
                : t("home.resume.noContentTitle")
          }
          emptyDescription={
            heroIsGenerating
              ? t("home.resume.generatingDescription")
              : heroHasNoLessons
                ? t("home.resume.noLessonDescription")
                : t("home.resume.noContentDescription")
          }
          emptyCtaLabel={
            heroIsGenerating || heroHasNoLessons ? t("home.resume.openStudio") : t("home.resume.upload")
          }
          onEmptyCta={heroIsGenerating || heroHasNoLessons ? onOpenStudio : onUpload}
        />

        {/* Sotto il percorso resta solo il piano del giorno. */}
        <DailyTimeline
          title={t("home.today.title")}
          seeAllLabel={showAllTasks
            ? t("home.today.showLess")
            : hiddenTasks > 0
              ? t("home.today.showAll", { count: hiddenTasks })
              : t("home.today.openPlan")}
          emptyTitle={t("home.today.emptyTitle")}
          emptyDescription={t("home.today.emptyDescription")}
          emptyCtaLabel={t("home.today.organize")}
          tasks={tasks.map((task) => ({
            id: task.id,
            title: task.title,
            time: task.time,
            subject: task.subject,
            isCompleted: task.isCompleted,
            canStartFocus: task.canStartFocus,
            focusLabel: t("home.today.startFocus", { title: task.title }),
            kind: task.kind,
          }))}
          onTaskClick={(id) => {
            const task = data.todayTasks.find((item) => item.id === id);
            if (task) startTaskFocus(task);
          }}
          onSeeAll={hiddenTasks > 0 || showAllTasks ? () => setShowAllTasks((value) => !value) : onOpenPlan}
        />
      </div>
    </div>
  );
}
