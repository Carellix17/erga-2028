import { useEffect, useState } from "react";

const KEY = "erga.homeIntroPlayed";

/**
 * True solo la prima volta per sessione che la Home si monta (poi resta statica).
 * Con "riduci movimento" non anima mai.
 */
export function useIntroOnce(): boolean {
  const [play] = useState(() => {
    try {
      if (window.sessionStorage.getItem(KEY)) return false;
      return !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.sessionStorage.setItem(KEY, "1");
    } catch {
      /* storage non disponibile: nessuna conseguenza */
    }
  }, []);

  return play;
}
