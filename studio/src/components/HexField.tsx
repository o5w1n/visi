import { useRef, useState } from "react";

const FULL_HEX = /^#[0-9a-f]{6}$/i;

type HexFieldProps = {
  label: string;
  value: string;
  onChange: (hex: string) => void;
};

/** A colour swatch and a hex box. The box keeps what is typed until it is a whole colour. */
export function HexField({ label, value, onChange }: HexFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const before = useRef(value);

  return (
    <div className="color-row">
      <span className="color-label">{label}</span>
      <div className="color-input-group">
        <input
          type="color"
          className="color-swatch"
          aria-label={`${label} swatch`}
          value={value}
          onChange={(e) => {
            setDraft(null);
            onChange(e.target.value);
          }}
        />
        <input
          type="text"
          className="color-hex"
          aria-label={`${label} hex`}
          aria-invalid={draft !== null && !FULL_HEX.test(draft)}
          spellCheck={false}
          value={draft ?? value}
          onFocus={(e) => {
            before.current = value;
            e.currentTarget.select();
          }}
          onChange={(e) => {
            const typed = e.target.value.trim();
            const hex = (typed === "" || typed.startsWith("#") ? typed : `#${typed}`).slice(0, 7);
            setDraft(hex);
            if (FULL_HEX.test(hex)) onChange(hex.toLowerCase());
          }}
          onBlur={() => setDraft(null)}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              e.stopPropagation();
              setDraft(null);
              if (value !== before.current) onChange(before.current);
            }
          }}
        />
      </div>
    </div>
  );
}
