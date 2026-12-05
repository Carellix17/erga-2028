import { useDockIndicator } from "./useDockIndicator";
import { BookOpen, CalendarDays, Hexagon, Home as HomeIcon, type LucideIcon } from "lucide-react";
import { useKeyboardInset } from "@/hooks/useKeyboardInset";
import { useTranslation } from "react-i18next";

export type Tab = "home" | "studio" | "piano" | "core";

type DockTab = { id: Tab; i18nKey: string; icon: LucideIcon };

function DockFace({
  pillTabs,
  coreTab,
  label,
  stroke,
}: {
  pillTabs: DockTab[];
  coreTab: DockTab;
  label: (key: string) => string;
  stroke: number;
}) {
  const CoreIcon = coreTab.icon;
  return (
    <>
      <div className="grid h-16 min-w-0 flex-1 grid-cols-3 p-1">
        {pillTabs.map(({ id, i18nKey, icon: Icon }) => (
          <div
            key={id}
            data-dock-tab={id}
            className="flex min-h-11 min-w-0 flex-col items-center justify-center gap-1 px-1 text-xs font-normal leading-none"
          >
            <Icon className="h-5 w-5" strokeWidth={stroke} aria-hidden="true" />
            <span>{label(i18nKey)}</span>
          </div>
        ))}
      </div>
      <div data-dock-tab={coreTab.id} className="flex h-16 w-16 shrink-0 flex-col items-center justify-center gap-1 p-1 text-xs leading-none">
        <CoreIcon className="h-5 w-5" strokeWidth={stroke} aria-hidden="true" />
        <span>{label(coreTab.i18nKey)}</span>
      </div>
    </>
  );
}

interface BottomNavProps {
  activeTab: Tab;
  onTabChange: (tab: Tab) => void;
}

/** One dock across viewport sizes, with the Rubber Dock indicator carrying the active label. */
export function BottomNav({ activeTab, onTabChange }: BottomNavProps) {
  const { t } = useTranslation();
  const { inset } = useKeyboardInset();
  const tabs = [
    { id: "home" as Tab, i18nKey: "nav.home", icon: HomeIcon },
    { id: "piano" as Tab, i18nKey: "nav.piano", icon: CalendarDays },
    { id: "studio" as Tab, i18nKey: "nav.studio", icon: BookOpen },
    { id: "core" as Tab, i18nKey: "nav.core", icon: Hexagon },
  ];
  const pillTabs = tabs.filter((tab) => tab.id !== "core");
  const coreTab = tabs.find((tab) => tab.id === "core")!;
  const { faceRef, bubbleRef } = useDockIndicator(activeTab);

  return (
    <nav
      className="materia-nav pointer-events-none fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] md:pb-[max(1.25rem,env(safe-area-inset-bottom,0px))]"
      data-keyboard-open={inset > 120 || undefined}
      aria-label={t("nav.ariaPrimary")}
    >
      <div className="dock-veil" aria-hidden="true" />
      <div
        className="dock-track pointer-events-auto relative isolate mx-auto flex w-full max-w-lg items-center gap-2.5"
        data-slot={activeTab}
      >
        <div className="h-16 min-w-0 flex-1" aria-hidden="true" />
        <div ref={faceRef} className="pointer-events-none absolute inset-0 z-[1] flex items-center gap-2.5" aria-hidden="true">
          <DockFace pillTabs={pillTabs} coreTab={coreTab} label={t} stroke={1.75} />
        </div>
        <div ref={bubbleRef} className="dock-bubble" aria-hidden="true">
          <div className="dock-bubble-copy">
            <DockFace pillTabs={pillTabs} coreTab={coreTab} label={t} stroke={2} />
          </div>
        </div>
        <div className="absolute inset-0 z-[3] flex items-center gap-2.5">
          <div className="grid h-16 min-w-0 flex-1 grid-cols-3 p-1">
            {pillTabs.map(({ id, i18nKey }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-nav-tab={id}
                  onClick={() => activeTab !== id && onTabChange(id)}
                  aria-current={isActive ? "page" : undefined}
                  data-haptic={isActive ? "off" : "medium"}
                  className="h-full min-h-11 w-full rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring materia-press"
                >
                  <span className="sr-only">{t(i18nKey)}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            data-nav-tab={coreTab.id}
            onClick={() => activeTab !== coreTab.id && onTabChange(coreTab.id)}
            aria-current={activeTab === coreTab.id ? "page" : undefined}
            data-haptic={activeTab === coreTab.id ? "off" : "medium"}
            className="h-16 w-16 shrink-0 rounded-pill focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background materia-press"
          >
            <span className="sr-only">{t(coreTab.i18nKey)}</span>
          </button>
        </div>
      </div>
    </nav>
  );
}
