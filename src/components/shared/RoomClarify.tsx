import { useLayoutEffect, useRef, useState, useEffect, type ReactNode } from "react";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import { setAppScrollTop } from "@/lib/appScroll";
import { cn } from "@/lib/utils";

const ENTRY_OPACITY = 0.82;

function usePrefersReducedTransparency() {
  const [reduced, setReduced] = useState(
    () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-transparency: reduce)").matches,
  );
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-transparency: reduce)");
    const sync = () => setReduced(query.matches);
    sync();
    query.addEventListener?.("change", sync);
    return () => query.removeEventListener?.("change", sync);
  }, []);
  return reduced;
}

/** Fade the live content without changing containing blocks or component state. */
export function RoomClarify({
  screenKey,
  disabled = false,
  className,
  studio = false,
  children,
}: {
  screenKey: string;
  disabled?: boolean;
  className?: string;
  studio?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const lastKey = useRef<string | null>(null);
  const activeAnimation = useRef<Animation | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const reducedTransparency = usePrefersReducedTransparency();
  const skip = disabled || reducedMotion || reducedTransparency;

  useLayoutEffect(() => {
    const el = ref.current;
    const keyChanged = lastKey.current !== screenKey;
    if (keyChanged) {
      setAppScrollTop(0);
      lastKey.current = screenKey;
    }
    if (!el) return;

    const previous = activeAnimation.current;
    const wasRunning = previous?.playState === "running";
    const computed = getComputedStyle(el);
    const sampledOpacity = Number.parseFloat(computed.opacity);
    const from = wasRunning && Number.isFinite(sampledOpacity) ? sampledOpacity : ENTRY_OPACITY;
    const duration = Number.parseFloat(computed.getPropertyValue("--materia-route")) || 240;
    const easing = computed.getPropertyValue("--materia-ease").trim() || "cubic-bezier(.18, .72, .24, 1)";
    previous?.cancel();
    activeAnimation.current = null;

    if (skip || (!keyChanged && !wasRunning) || typeof el.animate !== "function") return;

    const animation = el.animate([{ opacity: from }, { opacity: 1 }], { duration, easing, fill: "both" });
    activeAnimation.current = animation;
    animation.onfinish = () => {
      animation.cancel();
      if (activeAnimation.current === animation) activeAnimation.current = null;
    };
  }, [screenKey, skip]);

  useEffect(() => () => activeAnimation.current?.cancel(), []);

  return (
    <div ref={ref} className={cn(className)} data-studio={studio ? "" : undefined}>
      {children}
    </div>
  );
}
