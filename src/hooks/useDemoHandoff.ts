import { useEffect, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { displayText } from "@/lib/safeText";

export const DEMO_STORAGE_KEY = "erga_demo_state";

export interface DemoHexagon {
  log_score: number;
  mem_score: number;
  foc_score: number;
  voc_score: number;
  ans_score: number;
  app_score: number;
}

export interface DemoState {
  topic: string;
  courseTitle?: string;
  hexagon: DemoHexagon;
  completedLessons?: number;
  completedAt: string;
}

const HEX_KEYS = ["log_score", "mem_score", "foc_score", "voc_score", "ans_score", "app_score"] as const;

/** Valida lo stato letto da localStorage: dato non fidato, mai un cast. */
export function parseDemoState(value: unknown): DemoState | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const topic = displayText(v.topic, 200);
  const completedAt = displayText(v.completedAt, 40);
  if (!topic || !completedAt) return null;
  const hex = v.hexagon;
  if (typeof hex !== "object" || hex === null || Array.isArray(hex)) return null;
  const hexagon = {} as DemoHexagon;
  for (const key of HEX_KEYS) {
    const n = (hex as Record<string, unknown>)[key];
    if (typeof n !== "number" || !Number.isFinite(n)) return null;
    hexagon[key] = Math.min(100, Math.max(0, n));
  }
  const state: DemoState = { topic, hexagon, completedAt };
  const title = displayText(v.courseTitle, 200);
  if (title) state.courseTitle = title;
  if (typeof v.completedLessons === "number" && Number.isInteger(v.completedLessons) && v.completedLessons >= 0) {
    state.completedLessons = Math.min(v.completedLessons, 1000);
  }
  return state;
}

export function readDemoState(): DemoState | null {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw || raw.length > 20_000) return null;
    return parseDemoState(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeDemoState(next: DemoState | null) {
  try {
    if (next === null) localStorage.removeItem(DEMO_STORAGE_KEY);
    else localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(next));
  } catch { /* ignore */ }
}

/**
 * When a user finishes the guest demo and then signs in / signs up,
 * persist the computed hexagon to their new cognitive profile and
 * clear the local sandbox state. Best-effort, safe to call multiple times.
 */
export function useDemoHandoff() {
  const { isAuthenticated, currentUser } = useAuth();
  const doneRef = useRef(false);

  useEffect(() => {
    if (!isAuthenticated || !currentUser || doneRef.current) return;
    const state = readDemoState();
    if (!state?.hexagon) return;
    doneRef.current = true;

    (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) return;
        const res = await fetch(
          `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/cognitive-profile`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({
              action: "save",
              userId: currentUser,
              ...state.hexagon,
            }),
          },
        );
        if (res.ok) writeDemoState(null);
      } catch (e) {
        console.error("demo handoff failed", e);
      }
    })();
  }, [isAuthenticated, currentUser]);
}