import "@/styles/materia-focus.css";
import { useRef, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { Minus, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useHaptics } from "@/hooks/useHaptics";

export const MIN_FOCUS_MINUTES = 5;
export const MAX_FOCUS_MINUTES = 90;
const START = -135;
const ARC = 270;

function point(radius: number, degrees: number) {
  const radians = (degrees * Math.PI) / 180;
  return { x: 120 + Math.sin(radians) * radius, y: 120 - Math.cos(radians) * radius };
}

const arcStart = point(110, START);
const arcEnd = point(110, START + ARC);
const arcPath = `M ${arcStart.x} ${arcStart.y} A 110 110 0 1 1 ${arcEnd.x} ${arcEnd.y}`;
const ticks = Array.from({ length: 61 }, (_, index) => {
  const angle = START + index * ARC / 60;
  const major = index % 5 === 0;
  return { outer: point(118, angle), inner: point(major ? 108 : 112, angle), major };
});

export function FocusDialFace({
  progress,
  children,
  variant = "countdown",
}: {
  progress: number;
  children: ReactNode;
  variant?: "duration" | "countdown";
}) {
  const fraction = Math.max(0, Math.min(1, progress));
  const rotation = START + fraction * ARC;
  return (
    <div className="materia-dial" data-variant={variant} style={{ "--dial-rotation": `${rotation}deg` } as CSSProperties}>
      <svg className="materia-dial-scale" viewBox="0 0 240 240" aria-hidden="true">
        {ticks.map(({ inner, outer, major }, i) => (
          <line key={i} x1={inner.x} x2={outer.x} y1={inner.y} y2={outer.y} strokeWidth={major ? 1.8 : 1} opacity={major ? .75 : .38} />
        ))}
        <path className="materia-dial-arc" d={arcPath} pathLength={100} strokeDasharray={100} strokeDashoffset={100 * (1 - fraction)} />
      </svg>
      <div className="materia-dial-rotor" aria-hidden="true"><span /></div>
      <div className="materia-dial-display">{children}</div>
    </div>
  );
}

function angleOf(event: PointerEvent<HTMLDivElement>) {
  const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
  return Math.atan2(event.clientX - left - width / 2, top + height / 2 - event.clientY) * 180 / Math.PI;
}

export function FocusDurationDial({ value, onChange }: { value: number; onChange: (value: number) => void }) {
  const { t } = useTranslation();
  const { triggerLight } = useHaptics();
  const inputRef = useRef<HTMLInputElement>(null);
  const drag = useRef<{ pointerId: number; angle: number; position: number; value: number } | null>(null);
  const range = MAX_FOCUS_MINUTES - MIN_FOCUS_MINUTES;
  const progress = (value - MIN_FOCUS_MINUTES) / range;
  const setValue = (next: number) => onChange(Math.max(MIN_FOCUS_MINUTES, Math.min(MAX_FOCUS_MINUTES, next)));

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || drag.current) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    inputRef.current?.focus({ preventScroll: true });
    drag.current = { pointerId: event.pointerId, angle: angleOf(event), position: progress * ARC, value };
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const angle = angleOf(event);
    const delta = ((angle - current.angle + 540) % 360) - 180;
    current.angle = angle;
    current.position = Math.max(0, Math.min(ARC, current.position + delta));
    const next = MIN_FOCUS_MINUTES + Math.round(current.position * range / ARC);
    if (next === current.value) return;
    if (Math.floor(next / 5) !== Math.floor(current.value / 5)) triggerLight();
    current.value = next;
    onChange(next);
  }

  const stopDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId === event.pointerId) drag.current = null;
  };

  return (
    <div className="materia-surface materia-duration-panel p-3" data-material="focus">
      <div
        className="materia-dial-input"
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={stopDrag}
        onPointerCancel={stopDrag}
        onLostPointerCapture={stopDrag}
      >
        <input
          ref={inputRef}
          type="range"
          className="sr-only"
          min={MIN_FOCUS_MINUTES}
          max={MAX_FOCUS_MINUTES}
          step={1}
          value={value}
          onChange={(event) => {
            const next = event.target.valueAsNumber;
            if (Math.floor(next / 5) !== Math.floor(value / 5)) triggerLight();
            setValue(next);
          }}
          aria-label={t("focusTimer.durationLabel")}
          aria-valuetext={t("focusTimer.durationMinutes", { count: value })}
        />
        <div aria-hidden="true">
          <FocusDialFace progress={progress} variant="duration">
            <span className="materia-display">{value}</span>
            <span className="materia-dial-unit">{t("focusTimer.minuteUnit")}</span>
          </FocusDialFace>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2">
        <Button type="button" size="icon" className="materia-control materia-press" aria-label={t("focusTimer.durationDecrease")} onClick={() => setValue(value - 1)} disabled={value <= MIN_FOCUS_MINUTES}>
          <Minus aria-hidden="true" />
        </Button>
        <p className="text-center text-xs text-[#e1f4ef]">{t("focusTimer.durationHint", { min: MIN_FOCUS_MINUTES, max: MAX_FOCUS_MINUTES })}</p>
        <Button type="button" size="icon" className="materia-control materia-press" aria-label={t("focusTimer.durationIncrease")} onClick={() => setValue(value + 1)} disabled={value >= MAX_FOCUS_MINUTES}>
          <Plus aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}
