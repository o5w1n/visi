import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

type ScrubInputProps = {
  id?: string;
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  precision?: number;
  showSlider?: boolean;
  onChange: (next: number) => void;
};

/** Figma-style scrubbable label + range + numeric readout input. */
export function ScrubInput({
  id,
  label,
  value,
  min,
  max,
  step = 0.05,
  unit,
  precision = 2,
  showSlider = true,
  onChange,
}: ScrubInputProps) {
  const dragRef = useRef<{ startX: number; startVal: number } | null>(null);
  // What is being typed, kept as text so "", "-" and "0." are not turned into numbers half way.
  const [draft, setDraft] = useState<string | null>(null);
  const before = useRef(value);

  const clamp = (v: number) => {
    const clamped = Math.min(max, Math.max(min, v));
    const snapped = Math.round(clamped / step) * step;
    return Number(snapped.toFixed(precision));
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startX: e.clientX, startVal: value };
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const sensitivity = (max - min) / 180;
    onChange(clamp(dragRef.current.startVal + dx * sensitivity));
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (dragRef.current) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore if not captured
      }
      dragRef.current = null;
    }
  };

  return (
    <div className="scrub-field">
      <button
        type="button"
        className="scrub-label"
        title={`Drag horizontally to adjust ${label}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <span className="scrub-arrows" aria-hidden="true">
          ↔
        </span>
        <span>{label}</span>
      </button>
      <div className="scrub-controls">
        {showSlider && (
          <input
            type="range"
            aria-label={label}
            className="scrub-range"
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={(e) => onChange(clamp(Number(e.target.value)))}
          />
        )}
        <div className="scrub-number-wrap">
          <input
            id={id}
            type="number"
            aria-label={`${label} value`}
            className="scrub-number"
            min={min}
            max={max}
            step={step}
            value={draft ?? Number(value.toFixed(precision))}
            onFocus={() => {
              before.current = value;
            }}
            onChange={(e) => {
              const typed = e.target.value;
              const n = Number(typed);
              setDraft(typed);
              if (typed !== "" && n >= min && n <= max) onChange(clamp(n));
            }}
            onBlur={() => {
              if (draft && clamp(Number(draft)) !== value) onChange(clamp(Number(draft)));
              setDraft(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") {
                e.stopPropagation();
                setDraft(null);
                if (value !== before.current) onChange(before.current);
              }
            }}
          />
          {unit && <span className="scrub-unit">{unit}</span>}
        </div>
      </div>
    </div>
  );
}
