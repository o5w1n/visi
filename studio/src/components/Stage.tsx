import { useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { BookOpen, Camera, Crosshair, Github, RotateCcw, Sparkles } from "lucide-react";
import type { Activity, Form, Vec, VisiStore } from "visi-react";
import { mount, type Mounted } from "@visi-core/render.ts";
import type { Params } from "@visi-core/data.ts";
import type { Framing, TabId } from "../types.ts";

export const DOM_TARGET_ITEMS = [
  { id: "train", label: "09:40 to Brighton", pos: { top: "14%", left: "6%" } },
  { id: "confirm", label: "Deploy release", pos: { top: "14%", right: "6%" } },
  { id: "inspect", label: "Inspect logs", pos: { bottom: "16%", left: "6%" } },
  { id: "reply", label: "Draft reply", pos: { bottom: "16%", right: "6%" } },
] as const;

type StageProps = {
  visi: VisiStore;
  activeTab: TabId;
  framing: Framing;
  still: boolean;
  activity: Activity;
  feelingLabel: string;
  form: Form;
  params?: Partial<Params>;
  gaze: Vec | null;
  activeDomTarget: string | null;
  showDomTargets: boolean;
  isSequencePlaying: boolean;
  sequenceName?: string;
  canvasRefOut: RefObject<HTMLCanvasElement | null>;
  onGazeChange: (next: Vec | null) => void;
  onSelectDomTarget: (id: string | null) => void;
  onOpenPhotoMode: () => void;
  onOpenDocs: () => void;
  onRandomizeCharacter: () => void;
};

export function Stage({
  visi,
  activeTab,
  framing,
  still,
  activity,
  feelingLabel,
  form,
  params,
  gaze,
  activeDomTarget,
  showDomTargets,
  isSequencePlaying,
  sequenceName,
  canvasRefOut,
  onGazeChange,
  onSelectDomTarget,
  onOpenPhotoMode,
  onOpenDocs,
  onRandomizeCharacter,
}: StageProps) {
  const internalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mountedRef = useRef<Mounted | null>(null);
  const draggingRef = useRef(false);
  const domTargetRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const activeElementRef = useRef<Element | null>(null);

  activeElementRef.current = activeDomTarget ? (domTargetRefs.current[activeDomTarget] ?? null) : null;

  const targetProp = activeDomTarget ? activeElementRef : gaze;

  useEffect(() => {
    const canvas = internalCanvasRef.current;
    if (!canvas) return;
    (canvasRefOut as { current: HTMLCanvasElement | null }).current = canvas;
    // Initialize WebGL context with preserveDrawingBuffer so WebM/photo capture always succeeds.
    canvas.getContext("webgl", { antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true });
    try {
      mountedRef.current = mount(canvas, visi, {
        framing,
        still,
        target: targetProp,
        params,
      });
    } catch (err) {
      console.error("Failed to mount Visi WebGL stage:", err);
      return;
    }
    return () => {
      mountedRef.current?.destroy();
      mountedRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visi]);

  useEffect(() => {
    mountedRef.current?.update({
      framing,
      still,
      target: targetProp,
      params,
    });
  }, [framing, still, targetProp, params, activeDomTarget]);

  const updateGazeFromPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - box.left) / box.width) * 2 - 1;
    const ny = -(((e.clientY - box.top) / box.height) * 2 - 1);
    onSelectDomTarget(null);
    onGazeChange({
      x: Number(Math.max(-1, Math.min(1, nx)).toFixed(2)),
      y: Number(Math.max(-1, Math.min(1, ny)).toFixed(2)),
    });
  };

  const onStagePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateGazeFromPointer(e);
  };

  const onStagePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    updateGazeFromPointer(e);
  };

  const onStagePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const showGizmo = activeTab === "gaze";
  const statusDotClass = still ? "status-dot still" : activity === "working" || form === "ball" ? "status-dot working" : "status-dot";
  const statusKicker = still ? "STILL" : isSequencePlaying ? "PLAYING CLIP" : "LIVE";
  const statusMain = isSequencePlaying && sequenceName ? `${sequenceName} · ${feelingLabel}` : `${activity} · ${feelingLabel}${form === "ball" ? " · ball" : ""}`;

  return (
    <section className="stage-pane" aria-label="Avatar preview stage">
      <header className="stage-topbar">
        <div className="brand-mark">
          <div className="brand-orb" aria-hidden="true">
            <div className="brand-eyes">
              <span />
              <span />
            </div>
          </div>
          <div className="brand-title">
            <strong>visi</strong>
            <span>Avatar Studio</span>
          </div>
        </div>

        <div className="stage-toolbar-pill">
          <button
            id="stage-docs-btn"
            type="button"
            className="stage-pill-btn"
            onClick={onOpenDocs}
            aria-label="API Docs"
            title="View visi-react repository overview & API reference"
          >
            <BookOpen size={14} />
            <span className="stage-pill-label">API Docs</span>
          </button>
          <span className="stage-pill-divider" />
          <a
            id="stage-github-link"
            href="https://github.com/o5w1n/visi"
            target="_blank"
            rel="noreferrer"
            className="stage-pill-btn"
            aria-label="GitHub"
            title="Open o5w1n/visi on GitHub"
          >
            <Github size={14} />
            <span className="stage-pill-label">GitHub</span>
          </a>
        </div>
      </header>

      <div className="stage-center">
        <div className="stage-status-pill" aria-live="polite">
          <span className={statusDotClass} />
          <div className="stage-status-text">
            <span className="stage-status-kicker">{statusKicker}</span>
            <span className="stage-status-main">{statusMain}</span>
          </div>
        </div>

        {(gaze !== null || activeDomTarget !== null) && (
          <div className="stage-gaze-badge">
            <Crosshair size={13} />
            <span>
              {activeDomTarget
                ? `Looking at "${DOM_TARGET_ITEMS.find((i) => i.id === activeDomTarget)?.label}"`
                : `Gaze pinned (${gaze!.x.toFixed(2)}, ${gaze!.y.toFixed(2)})`}
            </span>
            <button
              type="button"
              className="stage-gaze-release"
              onClick={() => {
                onGazeChange(null);
                onSelectDomTarget(null);
              }}
            >
              Release
            </button>
          </div>
        )}

        {showDomTargets && (
          <div className="dom-targets-layer">
            {DOM_TARGET_ITEMS.map((item) => {
              const active = activeDomTarget === item.id;
              return (
                <button
                  key={item.id}
                  ref={(el) => {
                    domTargetRefs.current[item.id] = el;
                  }}
                  type="button"
                  className={`dom-target-chip ${active ? "active" : ""}`}
                  style={item.pos}
                  aria-pressed={active}
                  onClick={() => {
                    onGazeChange(null);
                    onSelectDomTarget(active ? null : item.id);
                  }}
                >
                  <Crosshair size={12} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        )}

        <div
          className={`avatar-stage-box ${framing === "face" ? "face-framing" : ""}`}
          title="Drag anywhere on the avatar to aim its gaze directly"
          onPointerDown={onStagePointerDown}
          onPointerMove={onStagePointerMove}
          onPointerUp={onStagePointerUp}
          onPointerCancel={onStagePointerUp}
        >
          <canvas
            ref={internalCanvasRef}
            role="img"
            aria-label={`Live visi avatar showing ${feelingLabel} while ${activity}`}
            style={{ display: "block", width: "100%", height: "100%", touchAction: "none" }}
          />

          {showGizmo && (
            <div className="stage-gizmo" aria-hidden="true">
              <div className="gizmo-ring" />
              <div className="gizmo-axis-x" />
              <div className="gizmo-axis-y" />
              <div
                className="gizmo-reticle"
                style={{
                  left: `${(((gaze?.x ?? 0) + 1) / 2) * 100}%`,
                  top: `${((1 - (gaze?.y ?? 0)) / 2) * 100}%`,
                }}
              />
            </div>
          )}
        </div>

        {showGizmo && (
          <div className="gizmo-legend">
            <span>
              <i className="gizmo-dot-x" /> X {(gaze?.x ?? 0).toFixed(2)}
            </span>
            <span>
              <i className="gizmo-dot-y" /> Y {(gaze?.y ?? 0).toFixed(2)}
            </span>
            {gaze && (
              <button
                type="button"
                className="stage-gaze-release"
                onClick={() => onGazeChange(null)}
                title="Reset gaze to follow pointer"
              >
                <RotateCcw size={11} />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="stage-bottom-bar">
        <div className="stage-cta-row">
          <button
            id="open-photo-mode-btn"
            type="button"
            className="photo-mode-btn"
            onClick={onOpenPhotoMode}
            aria-label="Photo Mode"
            title="Open Photo Mode to capture PNG, WebP, or animated WebM"
          >
            <Camera size={17} />
            <span>Photo Mode</span>
          </button>
          <button
            id="stage-randomize-btn"
            type="button"
            className="stage-secondary-btn"
            onClick={onRandomizeCharacter}
            aria-label="Surprise me"
            title="Randomize character silhouette and feeling"
          >
            <Sparkles size={15} />
            <span className="stage-pill-label">Surprise me</span>
          </button>
        </div>

        <footer className="stage-footer">
          <span>Interactive studio for</span>
          <a href="https://github.com/o5w1n/visi" target="_blank" rel="noreferrer">
            visi-react
          </a>
          <span>· drag avatar to aim gaze</span>
        </footer>
      </div>
    </section>
  );
}
