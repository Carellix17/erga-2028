import { useEffect, useRef, type RefObject } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";

/** Tipi di input con un testo lineare che il cursore può seguire. Gli altri (date, time, number…) tengono il cursore nativo del browser. */
export const CARETABLE_TYPES = new Set<string | undefined>([
  undefined,
  "text",
  "password",
  "search",
  "tel",
  "url",
  // "email" escluso: i browser non espongono selectionStart/End per questo tipo,
  // quindi il cursore finto non potrebbe mai seguire la posizione reale.
]);

const SPRING = { stiffness: 500, damping: 30, mass: 0.5 };

function getPasswordChar() {
  return typeof navigator !== "undefined" && /firefox|fxios/i.test(navigator.userAgent) ? "●" : "•";
}

/**
 * Disegna un cursore di testo che si muove con una molla invece di scattare,
 * sopra un <input> con caretColor: transparent. Va montato dentro un contenitore
 * `relative` senza padding proprio, allineato al riquadro dell'input: legge
 * padding e font dell'input via stile calcolato, quindi funziona con qualunque
 * classe di spaziatura (icone a sinistra/destra incluse).
 */
export function SmoothCaret({ inputRef, value }: { inputRef: RefObject<HTMLInputElement>; value: string }) {
  const measureRef = useRef<HTMLSpanElement>(null);
  const caretX = useMotionValue(0);
  const caretOpacity = useMotionValue(0);
  const reducedMotion = usePrefersReducedMotion();
  const springX = useSpring(caretX, reducedMotion ? { stiffness: 10000, damping: 100, mass: 0.1 } : SPRING);

  const update = () => {
    const input = inputRef.current;
    const measureSpan = measureRef.current;
    if (!input || !measureSpan || document.activeElement !== input) return;

    const selectionStart = input.selectionStart ?? 0;
    const selectionEnd = input.selectionEnd ?? 0;
    const hasSelection = selectionStart !== selectionEnd;
    const caretIndex = input.selectionDirection === "backward" ? selectionStart : selectionEnd;
    const isPassword = input.type === "password";
    const textBeforeCaret = isPassword ? getPasswordChar().repeat(caretIndex) : input.value.slice(0, caretIndex);

    const styles = window.getComputedStyle(input);
    let fontSize = styles.fontSize;
    if (isPassword && getPasswordChar() === "•" && !/chrome|chromium|crios/i.test(navigator.userAgent)) {
      // Firefox/Safari disegnano il pallino un po' più grande del carattere reale allo stesso font-size.
      fontSize = `${parseFloat(fontSize) + 6.25}px`;
    }
    measureSpan.style.font = `${styles.fontStyle} ${styles.fontWeight} ${fontSize} ${styles.fontFamily}`;
    measureSpan.style.letterSpacing = styles.letterSpacing;
    measureSpan.textContent = textBeforeCaret;

    const paddingLeft = parseFloat(styles.paddingLeft) || 0;
    const paddingRight = parseFloat(styles.paddingRight) || 0;
    const absoluteWidth = textBeforeCaret.length > 0 ? measureSpan.offsetWidth + paddingLeft : paddingLeft - 1;

    const maxScroll = Math.max(0, input.scrollWidth - input.clientWidth);
    const visibleRight = input.scrollLeft + input.clientWidth - paddingRight;
    const visibleLeft = input.scrollLeft + paddingLeft;
    if (absoluteWidth > visibleRight) {
      input.scrollLeft = Math.min(absoluteWidth - input.clientWidth + paddingRight, maxScroll);
    } else if (absoluteWidth < visibleLeft) {
      input.scrollLeft = Math.max(0, absoluteWidth - paddingLeft);
    }

    const caretPosition = absoluteWidth - input.scrollLeft;
    const minX = paddingLeft - 1;
    const maxX = input.clientWidth - paddingRight;
    // offsetLeft: l'input non sempre parte da x:0 dentro l'antenato `relative`
    // (es. .sek-field si posiziona con `left`, non con padding).
    caretX.set(input.offsetLeft + Math.min(caretPosition, maxX));
    caretOpacity.set(!hasSelection && caretPosition >= minX && caretPosition <= maxX + 1 ? 1 : 0);
  };

  const updateRef = useRef(update);
  updateRef.current = update;

  useEffect(() => {
    updateRef.current();
  }, [value]);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;

    const run = () => updateRef.current();
    const onSelectionChange = () => {
      if (document.activeElement === input) requestAnimationFrame(run);
    };
    const onBlur = () => caretOpacity.set(0);

    document.addEventListener("selectionchange", onSelectionChange);
    input.addEventListener("focus", run);
    input.addEventListener("blur", onBlur);
    input.addEventListener("scroll", run);
    const resizeObserver = new ResizeObserver(run);
    resizeObserver.observe(input);
    run();

    return () => {
      document.removeEventListener("selectionchange", onSelectionChange);
      input.removeEventListener("focus", run);
      input.removeEventListener("blur", onBlur);
      input.removeEventListener("scroll", run);
      resizeObserver.disconnect();
    };
  }, [inputRef, caretOpacity]);

  return (
    <>
      <span ref={measureRef} aria-hidden className="pointer-events-none invisible absolute left-0 top-0 whitespace-pre" />
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 h-[1.1em] w-px bg-current"
        style={{ x: springX, y: "-50%", opacity: caretOpacity }}
      />
    </>
  );
}
