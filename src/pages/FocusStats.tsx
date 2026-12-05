import { useTranslation } from "react-i18next";
import { FocusStatsDashboard } from "@/components/focus/FocusStatsDashboard";
import { AppHeader } from "@/components/layout/AppHeader";
import { SeoHead } from "@/components/SeoHead";
import { RoomClarify } from "@/components/shared/RoomClarify";

export default function FocusStats() {
  const { t } = useTranslation();

  return (
    <div className="materia-focus-stats min-h-screen w-full max-w-full overflow-x-hidden bg-background">
      <SeoHead
        title="Ritmo di studio — Erga"
        description="Le tue statistiche di concentrazione e le sessioni di studio con il timer Pomodoro."
        path="/app/ritmo"
        noindex
      />
      <AppHeader title={t("focusStats.title")} subtitle={t("focusStats.subtitle")} showBack />
      <RoomClarify screenKey="ritmo">
        <FocusStatsDashboard />
      </RoomClarify>
    </div>
  );
}
