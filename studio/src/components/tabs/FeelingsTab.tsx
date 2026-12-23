import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { RotateCcw, Timer } from "lucide-react";
import type { FeelingName, Pad } from "visi-react";
import { nearestFeeling, PAD_POINTS, sharesAt } from "@visi-core/pad.ts";
import { FEELING_META, FEELING_NAMES } from "../../data/catalog.ts";
import type { CharacterProfile } from "../../types.ts";
import { ScrubInput } from "../ScrubInput.tsx";
import { Thumbnail } from "../Thumbnail.tsx";

type FeelingsTabProps = {
  character: CharacterProfile;
  currentPad: Pad;
  isAtRestingMood: boolean;
  holdRemainingSec: number | null;
  overSec: number;
  holdEnabled: boolean;
  holdSec: number;
  settleMotion: boolean;
  onOverChange: (v: number) => void;
  onHoldEnabledChange: (v: boolean) => void;
  onHoldSecChange: (v: number) => void;
  onSettleMotionChange: (v: boolean) => void;
  onFeelNamed: (name: FeelingName) => void;
  onFeelPad: (pad: Pad) => void;
  onClearFeeling: () => void;
  onSetRestingMood: (mood: FeelingName) => void;
};

export function FeelingsTab({
  character,
  currentPad,
  isAtRestingMood,
  holdRemainingSec,
  overSec,
  holdEnabled,
  holdSec,
  settleMotion,
  onOverChange,
  onHoldEnabledChange,
  onHoldSecChange,
  onSettleMotionChange,
  onFeelNamed,
  onFeelPad,
  onClearFeeling,
  onSetRestingMood,
}: FeelingsTabProps) {
  const [morphFrom, setMorphFrom] = useState<FeelingName>("calm");
  const [morphTo, setMorphTo] = useState<FeelingName>("delighted");
  const padDrag = useRef(false);

  const nearest = nearestFeeling(currentPad);
  const shares = sharesAt(currentPad);
  const topShares = [...FEELING_NAMES]
    .map((name) => ({ name, share: shares[name] }))
    .sort((a, b) => b.share - a.share)
    .slice(0, 4);

  const handlePadDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const pleasure = Math.max(-1, Math.min(1, ((e.clientX - box.left) / box.width) * 2 - 1));
    const arousal = Math.max(-1, Math.min(1, -(((e.clientY - box.top) / box.height) * 2 - 1)));
    onFeelPad({
      pleasure: Number(pleasure.toFixed(2)),
      arousal: Number(arousal.toFixed(2)),
      dominance: currentPad.dominance,
    });
  };

  const morphSteps = Array.from({ length: 8 }, (_, idx) => {
    const t = idx / 7;
    const a = PAD_POINTS[morphFrom];
    const b = PAD_POINTS[morphTo];
    return {
      t,
      pad: {
        pleasure: Number((a.pleasure + (b.pleasure - a.pleasure) * t).toFixed(2)),
        arousal: Number((a.arousal + (b.arousal - a.arousal) * t).toFixed(2)),
        dominance: Number((a.dominance + (b.dominance - a.dominance) * t).toFixed(2)),
      },
    };
  });

  return (
    <div className="drawer-stack">
      {/* 11 Built-in Feelings Grid */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Built-in feelings (11)</h2>
          <span className="card-meta">
            {isAtRestingMood ? `Resting (${nearest})` : `Nearest: ${nearest}`}
          </span>
        </div>

        <div className="sheet-grid-5" style={{ marginBottom: 12 }}>
          {FEELING_NAMES.map((name) => {
            const p = PAD_POINTS[name];
            const isExact =
              Math.abs(currentPad.pleasure - p.pleasure) < 0.02 &&
              Math.abs(currentPad.arousal - p.arousal) < 0.02 &&
              Math.abs(currentPad.dominance - p.dominance) < 0.02;
            return (
              <button
                key={name}
                id={`feeling-card-${name}`}
                type="button"
                className={`sheet-cell ${isExact ? "active" : ""}`}
                title={FEELING_META[name].summary}
                onClick={() => onFeelNamed(name)}
              >
                <div className="sheet-frame">
                  <Thumbnail
                    spec={{
                      head: character.head,
                      body: character.body,
                      feeling: name,
                      spikiness: character.spikiness,
                      colours: character.colours,
                      params: character.params,
                      size: 96,
                    }}
                    alt={name}
                  />
                </div>
                <span className="sheet-caption">{name}</span>
              </button>
            );
          })}
        </div>

        <div className="btn-row" style={{ justifyContent: "space-between" }}>
          <button
            type="button"
            className="btn btn-sm"
            disabled={isAtRestingMood}
            onClick={onClearFeeling}
          >
            <RotateCcw size={12} />
            Return to resting mood
          </button>

          {holdRemainingSec !== null && (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                fontSize: 12,
                fontWeight: 650,
                color: "var(--accent)",
                fontFamily: "var(--font-mono)",
              }}
            >
              <Timer size={13} />
              Returns in {holdRemainingSec.toFixed(1)} s
            </span>
          )}
        </div>
      </div>

      {/* Transition & Resting Mood Controls */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Transition &amp; resting mood</h2>
        </div>

        <div className="scrub-grid" style={{ marginBottom: 10 }}>
          <ScrubInput
            id="feel-over-input"
            label="Ease duration (over)"
            value={overSec}
            min={0.2}
            max={2.0}
            step={0.05}
            unit="s"
            onChange={onOverChange}
          />
        </div>

        <div className="switch-row">
          <div className="switch-label">
            <strong>Auto-return timer (hold)</strong>
            <span>Return smoothly to resting mood after N seconds</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={holdEnabled}
            className="switch"
            onClick={() => onHoldEnabledChange(!holdEnabled)}
          />
        </div>

        {holdEnabled && (
          <div className="scrub-grid" style={{ margin: "6px 0 8px" }}>
            <ScrubInput
              id="feel-hold-input"
              label="Hold seconds"
              value={holdSec}
              min={0.5}
              max={20}
              step={0.5}
              precision={1}
              unit="s"
              onChange={onHoldSecChange}
            />
          </div>
        )}

        <div className="switch-row">
          <div className="switch-label">
            <strong>Settle repeated motion (settleMotion)</strong>
            <span>Quiets bouncing, trembling &amp; eye darts after transition</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settleMotion}
            className="switch"
            onClick={() => onSettleMotionChange(!settleMotion)}
          />
        </div>

        <div className="section-label">Resting mood (setRestingMood)</div>
        <select
          className="select"
          value={typeof character.restingMood === "string" ? character.restingMood : "neutral"}
          onChange={(e) => onSetRestingMood(e.target.value as FeelingName)}
        >
          {FEELING_NAMES.map((name) => (
            <option key={name} value={name}>
              {FEELING_META[name].label} — {FEELING_META[name].summary}
            </option>
          ))}
        </select>
      </div>

      {/* Continuous PAD Emotional Space Blender */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">PAD Emotional Space Explorer</h2>
          <span className="card-meta">nearest: {nearest}</span>
        </div>
        <p className="card-subtitle">
          Drag in Pleasure × Arousal space or scrub Dominance to blend continuously between any feelings in <code>visi-react</code>.
        </p>

        <div
          id="pad-space-plane"
          className="gaze-pad"
          style={{ aspectRatio: "16 / 11" }}
          onPointerDown={(e) => {
            padDrag.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            handlePadDrag(e);
          }}
          onPointerMove={(e) => {
            if (padDrag.current) handlePadDrag(e);
          }}
          onPointerUp={(e) => {
            padDrag.current = false;
            try {
              e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {
              // ignore
            }
          }}
        >
          <div className="gaze-pad-cross-x" />
          <div className="gaze-pad-cross-y" />
          {FEELING_NAMES.map((name) => {
            const p = PAD_POINTS[name];
            // Offset landmarks sharing the same (pleasure, arousal) corner by their dominance axis so labels never overlap.
            const cornerX = Math.abs(p.pleasure) === 1 && Math.abs(p.arousal) === 1;
            const leftPct = ((p.pleasure + 1) / 2) * 76 + 12 + (cornerX ? p.dominance * -1.5 : 0);
            const baseTopPct = ((1 - p.arousal) / 2) * 66 + 17;
            const topPct = baseTopPct + (cornerX ? (p.arousal > 0 ? (p.dominance > 0 ? -9 : 7) : (p.dominance > 0 ? -7 : 9)) : 0);
            return (
              <div
                key={name}
                title={`${name} (P:${p.pleasure}, A:${p.arousal}, D:${p.dominance})`}
                style={{
                  position: "absolute",
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                  transform: "translate(-50%, -50%)",
                  fontSize: 9.5,
                  fontWeight: 700,
                  color: "rgba(226,232,240,0.82)",
                  background: "rgba(15,23,42,0.8)",
                  padding: "1px 6px",
                  borderRadius: 99,
                  border: `1px solid ${FEELING_META[name].stops[1]}99`,
                  pointerEvents: "none",
                  whiteSpace: "nowrap",
                }}
              >
                {name}
              </div>
            );
          })}
          <div
            className="gaze-pad-dot"
            style={{
              left: `${((currentPad.pleasure + 1) / 2) * 76 + 12}%`,
              top: `${((1 - currentPad.arousal) / 2) * 66 + 17}%`,
            }}
          />
          <span
            className="gaze-pad-hint"
            style={{ left: "50%", transform: "translateX(-50%)", bottom: 4, fontSize: 10 }}
          >
            Pleasure (X) × Arousal (Y)
          </span>
        </div>

        <div className="scrub-grid">
          <ScrubInput
            id="pad-pleasure"
            label="Pleasure"
            value={currentPad.pleasure}
            min={-1}
            max={1}
            step={0.05}
            onChange={(pleasure) => onFeelPad({ ...currentPad, pleasure })}
          />
          <ScrubInput
            id="pad-arousal"
            label="Arousal"
            value={currentPad.arousal}
            min={-1}
            max={1}
            step={0.05}
            onChange={(arousal) => onFeelPad({ ...currentPad, arousal })}
          />
          <ScrubInput
            id="pad-dominance"
            label="Dominance"
            value={currentPad.dominance}
            min={-1}
            max={1}
            step={0.05}
            onChange={(dominance) => onFeelPad({ ...currentPad, dominance })}
          />
        </div>

        <div className="pad-weights">
          {topShares.map(({ name, share }) => (
            <div key={name} className="pad-weight-row">
              <span style={{ fontWeight: 600, color: "var(--ink-secondary)" }}>{name}</span>
              <div className="pad-weight-bar">
                <div
                  className="pad-weight-fill"
                  style={{
                    width: `${Math.round(share * 100)}%`,
                    background: FEELING_META[name].stops[1],
                  }}
                />
              </div>
              <span style={{ fontFamily: "var(--font-mono)", textAlign: "right", color: "var(--ink-muted)" }}>
                {Math.round(share * 100)}%
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Feeling Diagnostic Sheet (Small sizes + Morph Strip) */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Feeling Sheet</h2>
          <span className="card-meta">Legibility &amp; blend</span>
        </div>

        <div className="section-label" style={{ marginTop: 2 }}>
          Small-size chat avatars (framing=&quot;face&quot;)
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 14 }}>
          {[48, 40, 24].map((px) => (
            <div key={px} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <div
                className="small-avatar-circle"
                style={{
                  width: px,
                  height: px,
                  borderRadius: "50%",
                  background: "#0f172a",
                  overflow: "hidden",
                  border: "1px solid var(--border-strong)",
                  flexShrink: 0,
                }}
              >
                <Thumbnail
                  spec={{
                    head: character.head,
                    body: character.body,
                    feeling: currentPad,
                    spikiness: character.spikiness,
                    framing: "face",
                    colours: character.colours,
                    params: character.params,
                    size: 96,
                  }}
                  alt={`${px}px preview`}
                />
              </div>
              <span style={{ fontFamily: "var(--font-mono)", fontSize: 11.5, color: "var(--ink-muted)" }}>{px} px</span>
            </div>
          ))}
        </div>

        <div className="section-label">Blend morph strip (click any intermediate step)</div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
          <select
            className="select"
            aria-label="Morph from feeling"
            value={morphFrom}
            onChange={(e) => setMorphFrom(e.target.value as FeelingName)}
          >
            {FEELING_NAMES.map((f) => (
              <option key={f} value={f}>
                From: {f}
              </option>
            ))}
          </select>
          <select
            className="select"
            aria-label="Morph to feeling"
            value={morphTo}
            onChange={(e) => setMorphTo(e.target.value as FeelingName)}
          >
            {FEELING_NAMES.map((f) => (
              <option key={f} value={f}>
                To: {f}
              </option>
            ))}
          </select>
        </div>

        <div className="sheet-grid-5">
          {morphSteps.map((step, i) => (
            <button
              key={i}
              type="button"
              className="sheet-cell"
              onClick={() => onFeelPad(step.pad)}
            >
              <div className="sheet-frame">
                <Thumbnail
                  spec={{
                    head: character.head,
                    body: character.body,
                    feeling: step.pad,
                    spikiness: character.spikiness,
                    colours: character.colours,
                    params: character.params,
                    size: 84,
                  }}
                  alt={`Blend ${Math.round(step.t * 100)}%`}
                />
              </div>
              <span className="sheet-caption">{Math.round(step.t * 100)}%</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
