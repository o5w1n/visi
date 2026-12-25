import { useRef, type PointerEvent as ReactPointerEvent } from "react";
import { CircleDot, Crosshair, Eye, RotateCcw } from "lucide-react";
import type { FeelingName, Form, Vec } from "visi-react";
import { GAZE_ANGLES } from "../../data/catalog.ts";
import type { CharacterProfile, Framing } from "../../types.ts";
import { DOM_TARGET_ITEMS } from "../Stage.tsx";
import { ScrubInput } from "../ScrubInput.tsx";
import { Thumbnail } from "../Thumbnail.tsx";

type GazeTabProps = {
  character: CharacterProfile;
  activeFeeling: FeelingName;
  gaze: Vec | null;
  followPointer: boolean;
  showDomTargets: boolean;
  activeDomTarget: string | null;
  framing: Framing;
  form: Form;
  still: boolean;
  onGazeChange: (next: Vec | null) => void;
  onFollowPointerChange: (next: boolean) => void;
  onShowDomTargetsChange: (next: boolean) => void;
  onSelectDomTarget: (id: string | null) => void;
  onFramingChange: (next: Framing) => void;
  onFormChange: (next: Form) => void;
  onStillChange: (next: boolean) => void;
  onResetPose: () => void;
};

export function GazeTab({
  character,
  activeFeeling,
  gaze,
  followPointer,
  showDomTargets,
  activeDomTarget,
  framing,
  form,
  still,
  onGazeChange,
  onFollowPointerChange,
  onShowDomTargetsChange,
  onSelectDomTarget,
  onFramingChange,
  onFormChange,
  onStillChange,
  onResetPose,
}: GazeTabProps) {
  const padDragging = useRef(false);

  const handlePadPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * 2 - 1;
    const y = -(((e.clientY - box.top) / box.height) * 2 - 1);
    onSelectDomTarget(null);
    onGazeChange({
      x: Number(Math.max(-1, Math.min(1, x)).toFixed(2)),
      y: Number(Math.max(-1, Math.min(1, y)).toFixed(2)),
    });
  };

  const gx = gaze?.x ?? 0;
  const gy = gaze?.y ?? 0;

  return (
    <div className="drawer-stack">
      {/* Direct Gaze Target Card */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Head &amp; eye gaze target</h2>
          <button type="button" className="btn btn-sm" onClick={onResetPose}>
            <RotateCcw size={12} />
            Reset
          </button>
        </div>
        <p className="card-subtitle">
          Drag the pad below (or drag directly on the stage) to pass exact <code>target=&#123;&#123; x, y &#125;&#125;</code> coordinates from −1 to 1.
        </p>

        <div
          id="gaze-target-pad"
          className="gaze-pad"
          onPointerDown={(e) => {
            padDragging.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            handlePadPointer(e);
          }}
          onPointerMove={(e) => {
            if (padDragging.current) handlePadPointer(e);
          }}
          onPointerUp={(e) => {
            padDragging.current = false;
            try {
              e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {
              // ignore
            }
          }}
          onPointerCancel={() => {
            padDragging.current = false;
          }}
        >
          <div className="gaze-pad-cross-x" />
          <div className="gaze-pad-cross-y" />
          <div
            className="gaze-pad-dot"
            style={{
              left: `${((gx + 1) / 2) * 100}%`,
              top: `${((1 - gy) / 2) * 100}%`,
              opacity: gaze ? 1 : 0.45,
            }}
          />
          <span className="gaze-pad-hint">
            {gaze ? `Pinned target · x: ${gx.toFixed(2)}, y: ${gy.toFixed(2)}` : "Live pointer mode — click or drag to pin"}
          </span>
        </div>

        <div className="scrub-grid" style={{ marginBottom: 10 }}>
          <ScrubInput
            id="gaze-x-input"
            label="Turn X (left / right)"
            value={gx}
            min={-1}
            max={1}
            step={0.05}
            onChange={(x) => {
              onSelectDomTarget(null);
              onGazeChange({ x, y: gy });
            }}
          />
          <ScrubInput
            id="gaze-y-input"
            label="Pitch Y (down / up)"
            value={gy}
            min={-1}
            max={1}
            step={0.05}
            onChange={(y) => {
              onSelectDomTarget(null);
              onGazeChange({ x: gx, y });
            }}
          />
        </div>

        <div className="btn-row">
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              onSelectDomTarget(null);
              onGazeChange({ x: 0, y: 0 });
            }}
          >
            Center (0, 0)
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={gaze === null && activeDomTarget === null}
            onClick={() => {
              onGazeChange(null);
              onSelectDomTarget(null);
            }}
          >
            Release to pointer
          </button>
        </div>
      </div>

      {/* Pointer Tracking & React Ref DOM Targets */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Attention &amp; DOM ref targeting</h2>
        </div>

        <div className="switch-row">
          <div className="switch-label">
            <strong>Follows the pointer</strong>
            <span>Cursor speed builds interest; eyes lead, head &amp; shoulders follow</span>
          </div>
          <button
            id="follow-pointer-switch"
            type="button"
            role="switch"
            aria-checked={followPointer}
            className="switch"
            onClick={() => onFollowPointerChange(!followPointer)}
          />
        </div>

        <div className="switch-row">
          <div className="switch-label">
            <strong>Show interactive DOM targets on stage</strong>
            <span>Test React ref gaze tracking (<code>&lt;Visi target=&#123;btnRef&#125; /&gt;</code>)</span>
          </div>
          <button
            id="dom-targets-switch"
            type="button"
            role="switch"
            aria-checked={showDomTargets}
            className="switch"
            onClick={() => {
              const next = !showDomTargets;
              onShowDomTargetsChange(next);
              if (!next) onSelectDomTarget(null);
            }}
          />
        </div>

        {showDomTargets && (
          <div className="chip-grid" style={{ marginTop: 8 }}>
            {DOM_TARGET_ITEMS.map((item) => {
              const active = activeDomTarget === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`chip ${active ? "active" : ""}`}
                  onClick={() => {
                    onGazeChange(null);
                    onSelectDomTarget(active ? null : item.id);
                  }}
                >
                  <Crosshair size={12} />
                  {item.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Framing, Form & Still */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Framing, form &amp; playback</h2>
        </div>

        <div className="section-label" style={{ marginTop: 2 }}>
          Framing prop
        </div>
        <div className="segmented full" style={{ marginBottom: 12 }}>
          <button
            id="framing-bust-btn"
            type="button"
            className={`segmented-btn ${framing === "bust" ? "active" : ""}`}
            aria-pressed={framing === "bust"}
            onClick={() => onFramingChange("bust")}
          >
            Bust (default)
          </button>
          <button
            id="framing-face-btn"
            type="button"
            className={`segmented-btn ${framing === "face" ? "active" : ""}`}
            aria-pressed={framing === "face"}
            onClick={() => onFramingChange("face")}
          >
            Face (close crop)
          </button>
        </div>

        <div className="section-label">Form (visi.form)</div>
        <div className="segmented full" style={{ marginBottom: 12 }}>
          <button
            id="form-figure-btn"
            type="button"
            className={`segmented-btn ${form === "figure" ? "active" : ""}`}
            aria-pressed={form === "figure"}
            onClick={() => onFormChange("figure")}
          >
            <Eye size={14} />
            Figure
          </button>
          <button
            id="form-ball-btn"
            type="button"
            className={`segmented-btn ${form === "ball" ? "active" : ""}`}
            aria-pressed={form === "ball"}
            onClick={() => onFormChange("ball")}
          >
            <CircleDot size={14} />
            Ball
          </button>
        </div>

        <div className="switch-row">
          <div className="switch-label">
            <strong>Still frame mode (still)</strong>
            <span>Disables blinking, pointer springs &amp; easing (reduced motion preview)</span>
          </div>
          <button
            id="still-mode-switch"
            type="button"
            role="switch"
            aria-checked={still}
            className="switch"
            onClick={() => onStillChange(!still)}
          />
        </div>
      </div>

      {/* Turn Angles Strip */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Turn angles reference</h2>
          <span className="card-meta">Click to snap</span>
        </div>
        <div className="sheet-grid-4">
          {GAZE_ANGLES.map((angle) => {
            const active = gaze !== null && Math.abs(gaze.x - angle.x) < 0.05 && Math.abs(gaze.y - angle.y) < 0.05;
            return (
              <button
                key={angle.label}
                type="button"
                className={`sheet-cell ${active ? "active" : ""}`}
                onClick={() => {
                  onSelectDomTarget(null);
                  onGazeChange({ x: angle.x, y: angle.y });
                }}
              >
                <div className="sheet-frame">
                  <Thumbnail
                    spec={{
                      head: character.head,
                      body: character.body,
                      feeling: activeFeeling,
                      spikiness: character.spikiness,
                      target: { x: angle.x, y: angle.y },
                      framing,
                      form,
                      colours: character.colours,
                      params: character.params,
                      size: 96,
                    }}
                    alt={angle.label}
                  />
                </div>
                <span className="sheet-caption">
                  {angle.label} (
                  {angle.y !== 0
                    ? `y ${angle.y > 0 ? "+" : ""}${angle.y}`
                    : `${angle.x > 0 ? "+" : ""}${angle.x}`}
                  )
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
