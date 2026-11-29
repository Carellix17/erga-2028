import { useLayoutEffect, useRef } from "react";
import { usePrefersReducedMotion } from "@/hooks/usePrefersReducedMotion";
import type { Tab } from "./BottomNav";

// Rubber Dock by DesignBookmark: the leading edge moves first, the trailing edge catches up.
const LEAD = { stiffness: 640, damping: 38 };
const TRAIL = { stiffness: 150, damping: 16 };
const CENTERED = { stiffness: 600, damping: 44 };

type Edge = { position: number; velocity: number };
type Edges = [Edge, Edge];

function step(edge: Edge, target: number, spring: typeof LEAD, dt: number) {
  const acceleration = spring.stiffness * (target - edge.position) - spring.damping * edge.velocity;
  edge.velocity += acceleration * dt;
  edge.position += edge.velocity * dt;
}

export function useDockIndicator(activeTab: Tab) {
  const reducedMotion = usePrefersReducedMotion();
  const faceRef = useRef<HTMLDivElement>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const previousTab = useRef(activeTab);
  const movingEdges = useRef<Edges | null>(null);

  useLayoutEffect(() => {
    const from = previousTab.current;
    previousTab.current = activeTab;
    const face = faceRef.current;
    const bubble = bubbleRef.current;
    const track = bubble?.parentElement;
    if (!face || !bubble || !track) return;

    let frame = 0;
    const reset = () => {
      cancelAnimationFrame(frame);
      movingEdges.current = null;
      bubble.removeAttribute("style");
      delete track.dataset.traveling;
    };

    if (reducedMotion) {
      reset();
      return;
    }
    if (from === activeTab) return;

    const bounds = face.getBoundingClientRect();
    if (bounds.width === 0) {
      reset();
      return;
    }

    const pad = parseFloat(getComputedStyle(track).getPropertyValue("--dock-pad"));
    const height = bounds.height - 2 * pad;
    const slot = (tab: Tab) => {
      const rect = face.querySelector(`[data-dock-tab="${tab}"]`)!.getBoundingClientRect();
      const inset = tab === "core" ? pad : 0;
      return [rect.left - bounds.left + inset, rect.right - bounds.left - inset] as const;
    };

    const [startLeft, startRight] = slot(from);
    const [targetLeft, targetRight] = slot(activeTab);
    const [studioLeft, studioRight] = slot("studio");
    const [coreLeft, coreRight] = slot("core");
    const edges: Edges = movingEdges.current ?? [
      { position: startLeft, velocity: 0 },
      { position: startRight, velocity: 0 },
    ];
    movingEdges.current = edges;
    const [left, right] = edges;
    const direction = Math.sign(targetLeft + targetRight - left.position - right.position);
    const leftSpring = direction === 0 ? CENTERED : direction > 0 ? TRAIL : LEAD;
    const rightSpring = direction === 0 ? CENTERED : direction > 0 ? LEAD : TRAIL;
    const studioCenter = (studioLeft + studioRight) / 2;
    const coreCenter = (coreLeft + coreRight) / 2;
    const studioWidth = studioRight - studioLeft;
    const coreWidth = coreRight - coreLeft;

    const render = () => {
      const x = Math.min(left.position, right.position);
      const width = Math.max(Math.abs(right.position - left.position), 24);
      const center = (left.position + right.position) / 2;
      // Normalize the squeeze against the local resting width as the pill becomes a circle.
      const coreProgress = Math.min(1, Math.max(0, (center - studioCenter) / (coreCenter - studioCenter)));
      const restWidth = studioWidth + (coreWidth - studioWidth) * coreProgress;
      const stretch = Math.min(1.1, Math.max(0.66, 1 / Math.sqrt(width / restWidth)));
      const stretchedHeight = height * stretch;
      bubble.style.setProperty("--dock-x", `${x}px`);
      bubble.style.setProperty("--dock-y", `${pad + (height - stretchedHeight) / 2}px`);
      bubble.style.setProperty("--dock-width", `${width}px`);
      bubble.style.setProperty("--dock-height", `${stretchedHeight}px`);
    };

    let last = performance.now();
    function tick(now: number) {
      const dt = Math.min(Math.max(0, (now - last) / 1000), 1 / 30) / 4;
      last = now;
      for (let substep = 0; substep < 4; substep++) {
        step(left, targetLeft, leftSpring, dt);
        step(right, targetRight, rightSpring, dt);
      }
      const settled = Math.abs(left.position - targetLeft) < 0.25 && Math.abs(left.velocity) < 4
        && Math.abs(right.position - targetRight) < 0.25 && Math.abs(right.velocity) < 4;
      if (settled) {
        reset();
        return;
      }
      render();
      frame = requestAnimationFrame(tick);
    }

    track.dataset.traveling = "true";
    render();
    frame = requestAnimationFrame(tick);
    window.addEventListener("resize", reset);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", reset);
    };
  }, [activeTab, reducedMotion]);

  return { faceRef, bubbleRef };
}
