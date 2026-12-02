import { Languages, Check } from "lucide-react";
import { SettingsHeader, SettingsPage } from "@/components/settings/SettingsHeader";
import { useTranslation } from "react-i18next";
import type { SupportedLanguage } from "@/i18n";
import { useHaptics } from "@/hooks/useHaptics";
import { SeoHead } from "@/components/SeoHead";
import { RoomClarify } from "@/components/shared/RoomClarify";

const OPTIONS: { value: SupportedLanguage; labelKey: string }[] = [
  { value: "it", labelKey: "common.italian" },
  { value: "en", labelKey: "common.english" },
];

export default function SettingsLanguage() {
  const { t, i18n } = useTranslation();
  const { triggerLight } = useHaptics();
  const current = (i18n.resolvedLanguage || i18n.language || "it").slice(0, 2) as SupportedLanguage;

  return (
    <SettingsPage>
      <SeoHead
        title="Lingua — Erga"
        description="Scegli la lingua dell'interfaccia di Erga: italiano o inglese."
        path="/app/impostazioni/lingua"
        noindex
      />
      <SettingsHeader title={t("common.language")} subtitle={t("settings.languageSubtitle")} />
      <main className="mx-auto flex w-full max-w-lg flex-col gap-6 px-4 py-6 pb-32 sm:px-6 md:max-w-2xl lg:max-w-4xl">
        <RoomClarify screenKey="impostazioni-lingua" className="flex flex-col gap-6">
        <section className="squircle-surface erga-settings-panel space-y-4 rounded-[24px] p-6">
          <div className="mb-1 flex items-center gap-2">
            <Languages className="h-5 w-5 text-foreground" />
            <h2 className="title-medium font-display text-foreground">{t("common.language")}</h2>
          </div>
          <p className="body-small text-muted-foreground">{t("settings.languageDescription")}</p>

          <div role="radiogroup" aria-label={t("common.language")} className="space-y-2 pt-1">
            {OPTIONS.map((opt) => {
              const active = current === opt.value;
              return (
                <button
                  key={opt.value}
                  role="radio"
                  aria-checked={active}
                  onClick={() => {
                    triggerLight();
                    void i18n.changeLanguage(opt.value);
                  }}
                  className="erga-list-item flex w-full min-h-14 items-center gap-4 rounded-[24px] px-3 text-left"
                >
                  <span className="erga-list-item-icon label-large flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-semibold uppercase tracking-wider text-foreground">
                    {opt.value}
                  </span>
                  <span className="min-w-0 flex-1 title-medium text-foreground">{t(opt.labelKey)}</span>
                  {active && <Check className="w-5 h-5 text-brand-deep shrink-0" />}
                </button>
              );
            })}
          </div>
        </section>
        </RoomClarify>
      </main>
    </SettingsPage>
  );
}
