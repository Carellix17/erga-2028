import { useMemo } from "react";
import { useTranslation } from "react-i18next";

export interface WelcomeMessage {
  greeting: string;
  name: string;
}

interface UseWelcomeMessageOptions {
  userName: string;
}

/**
 * Due soli saluti, decisi dall'ora del dispositivo:
 * - "Buonasera" dalle 17:00 fino alle 03:00 della notte (17–23 e 0–2);
 * - "Buongiorno" per tutto il resto della giornata (03:00–16:59).
 * Non esistono più il saluto del pomeriggio né quello della notte.
 */
export function greetingKeyForHour(hour: number) {
  if (hour >= 17 || hour < 3) return "home.greeting.evening";
  return "home.greeting.morning";
}

/**
 * Saluto stabile, deciso solo dall'ora. Sotto il nome non c'è una seconda
 * frase: il piano del giorno è già nella card.
 */
export function useWelcomeMessage({
  userName,
}: UseWelcomeMessageOptions): WelcomeMessage {
  const { t } = useTranslation();

  return useMemo(
    () => ({
      greeting: t(greetingKeyForHour(new Date().getHours())),
      name: userName,
    }),
    [userName, t],
  );
}
