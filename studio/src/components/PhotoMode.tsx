import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from "react";
import { ArrowLeft, Camera, Dices, RotateCcw, Video } from "lucide-react";
import type { Activity, FeelingName, Form, Pad, Vec, VisiStore } from "visi-react";
import { mount, type Mounted } from "@visi-core/render.ts";
import { FEELING_META, FEELING_NAMES, PHOTO_PALETTES } from "../data/catalog.ts";
import type { CharacterProfile, PhotoBgStyle, PhotoSettings } from "../types.ts";
import { captureHighResPhoto, recordPhotoWebM } from "../engine/snapshots.ts";
import { downloadBlob } from "../engine/urlHash.ts";
import { ScrubInput } from "./ScrubInput.tsx";

type PhotoModeProps = {
  visi: VisiStore;
  character: CharacterProfile;
  currentPad: Pad;
  activeFeelingName: FeelingName;
  activity: Activity;
  form: Form;
  gaze: Vec | null;
  still: boolean;
  settings: PhotoSettings;
  onSettingsChange: (patch: Partial<PhotoSettings>) => void;
  onGazeChange: (next: Vec | null) => void;
  onFeelNamed: (name: FeelingName) => void;
  onFormChange: (form: Form) => void;
  onSpikinessChange: (spikiness: number) => void;
  onStillChange: (still: boolean) => void;
  onExit: () => void;
  onToast: (msg: string) => void;
};

export function PhotoMode({
  visi,
  character,
  currentPad,
  activeFeelingName,
  activity,
  form,
  gaze,
  still,
  settings,
  onSettingsChange,
  onGazeChange,
  onFeelNamed,
  onFormChange,
  onSpikinessChange,
  onStillChange,
  onExit,
  onToast,
}: PhotoModeProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mountedRef = useRef<Mounted | null>(null);
  const dragRef = useRef<{ startX: number; startY: number; ox: number; oy: number } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.getContext("webgl", { antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true });
    mountedRef.current = mount(canvas, visi, {
      framing: settings.framing,
      still,
      target: gaze,
      params: character.params,
    });
    return () => {
      mountedRef.current?.destroy();
      mountedRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visi]);

  useEffect(() => {
    mountedRef.current?.update({
      framing: settings.framing,
      still,
      target: gaze,
      params: character.params,
    });
  }, [settings.framing, still, gaze, character.params]);

  const bgCss = (): string | undefined => {
    if (settings.bgStyle === "transparent") return undefined;
    if (settings.bgStyle === "solid") return settings.bgColor1;
    if (settings.bgStyle === "linear") {
      return `linear-gradient(${settings.bgAngle}deg, ${settings.bgColor1}, ${settings.bgColor2})`;
    }
    return `radial-gradient(circle at 50% 45%, ${settings.bgColor1}, ${settings.bgColor2})`;
  };

  const onFramePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      ox: settings.offsetX,
      oy: settings.offsetY,
    };
  };

  const onFramePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const box = e.currentTarget.getBoundingClientRect();
    const dxPct = ((e.clientX - dragRef.current.startX) / box.width) * 100;
    const dyPct = ((e.clientY - dragRef.current.startY) / box.height) * 100;
    onSettingsChange({
      offsetX: Math.max(-50, Math.min(50, Number((dragRef.current.ox + dxPct).toFixed(1)))),
      offsetY: Math.max(-50, Math.min(50, Number((dragRef.current.oy + dyPct).toFixed(1)))),
    });
  };

  const onFramePointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const onFrameWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? -6 : 6;
    onSettingsChange({
      zoom: Math.max(40, Math.min(220, Math.round(settings.zoom + delta))),
    });
  };

  const handleCapture = async () => {
    if (busy) return;
    setBusy(true);
    const slug = character.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "visi";
    try {
      if (settings.format === "webm") {
        const canvas = canvasRef.current;
        if (!canvas) throw new Error("Canvas not ready");
        onToast("Recording 3s WebM clip...");
        const blob = await recordPhotoWebM(canvas, settings, 3000);
        downloadBlob(`${slug}-${activeFeelingName}.webm`, blob);
        onToast("Saved 3s animated WebM!");
      } else {
        const blob = await captureHighResPhoto(
          {
            head: character.head,
            body: character.body,
            feeling: currentPad,
            activity,
            form,
            spikiness: character.spikiness,
            target: gaze,
            colours: character.colours,
            params: character.params,
          },
          settings,
        );
        downloadBlob(`${slug}-${activeFeelingName}-${settings.resolution}px.${settings.format}`, blob);
        onToast(`Captured ${settings.resolution}px ${settings.format.toUpperCase()}!`);
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : "Export failed");
    } finally {
      setBusy(false);
    }
  };

  const randomizeBg = () => {
    const pick = PHOTO_PALETTES[Math.floor(Math.random() * PHOTO_PALETTES.length)];
    onSettingsChange({
      bgStyle: pick.style,
      bgColor1: pick.c1,
      bgColor2: pick.c2,
      bgAngle: pick.angle,
    });
  };

  return (
    <div className="studio-shell">
      {/* Left Dark Photo Capture Stage */}
      <section className="stage-pane" aria-label="Photo Mode preview frame">
        <header className="stage-topbar">
          <div className="brand-mark">
            <button
              id="photo-exit-top-btn"
              type="button"
              className="stage-pill-btn"
              style={{ background: "rgba(255,255,255,0.08)", border: "1px solid var(--stage-border)" }}
              onClick={onExit}
            >
              <ArrowLeft size={14} />
              <span>Back to Studio</span>
            </button>
          </div>
          <span className="stage-status-kicker" style={{ fontSize: 11.5 }}>
            PHOTO MODE · {settings.resolution}×{settings.resolution} · {settings.format.toUpperCase()}
          </span>
        </header>

        <div className="photo-stage-frame-wrap">
          <div
            className={`photo-frame ${settings.bgStyle === "transparent" ? "photo-checkerboard" : ""}`}
            style={{
              borderRadius: `${settings.radius}%`,
              background: bgCss(),
            }}
            title="Drag to pan framing; scroll wheel to zoom"
            onPointerDown={onFramePointerDown}
            onPointerMove={onFramePointerMove}
            onPointerUp={onFramePointerUp}
            onPointerCancel={onFramePointerUp}
            onWheel={onFrameWheel}
          >
            <div
              className="photo-canvas-transform"
              style={{
                transform: `translate(${settings.offsetX}%, ${settings.offsetY}%) scale(${settings.zoom / 100})`,
              }}
            >
              <canvas
                ref={canvasRef}
                role="img"
                aria-label="Photo mode avatar preview"
                style={{ width: "100%", height: "100%", display: "block" }}
              />
            </div>
          </div>
        </div>

        <div className="stage-bottom-bar">
          <div className="stage-cta-row">
            <button type="button" className="stage-secondary-btn" onClick={onExit}>
              <ArrowLeft size={15} />
              <span>Exit</span>
            </button>
            <button
              id="photo-capture-stage-btn"
              type="button"
              className="photo-mode-btn"
              disabled={busy}
              onClick={handleCapture}
            >
              {settings.format === "webm" ? <Video size={17} /> : <Camera size={17} />}
              <span>
                {busy
                  ? settings.format === "webm"
                    ? "Recording..."
                    : "Rendering..."
                  : settings.format === "webm"
                    ? "Record 3s clip"
                    : "Take a picture"}
              </span>
            </button>
          </div>
          <footer className="stage-footer">
            <span>Drag frame to reposition · scroll wheel to zoom</span>
          </footer>
        </div>
      </section>

      {/* Right Photo Controls Drawer */}
      <aside className="drawer-pane" aria-label="Photo Mode settings">
        <div className="drawer-scroll">
          <div className="drawer-header">
            <div>
              <div className="drawer-eyebrow">{character.name}</div>
              <div className="drawer-title-row">
                <h1 className="drawer-title">Photo Mode</h1>
              </div>
            </div>
            <button type="button" className="btn btn-sm" onClick={onExit}>
              Done
            </button>
          </div>

          <div className="drawer-stack">
            {/* Gaze & Pose */}
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Pose &amp; expression</h2>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onGazeChange({ x: 0, y: 0 })}
                >
                  <RotateCcw size={12} />
                  Center
                </button>
              </div>

              <div className="scrub-grid" style={{ marginBottom: 10 }}>
                <ScrubInput
                  label="Gaze X"
                  value={gaze?.x ?? 0}
                  min={-1}
                  max={1}
                  step={0.05}
                  onChange={(x) => onGazeChange({ x, y: gaze?.y ?? 0 })}
                />
                <ScrubInput
                  label="Gaze Y"
                  value={gaze?.y ?? 0}
                  min={-1}
                  max={1}
                  step={0.05}
                  onChange={(y) => onGazeChange({ x: gaze?.x ?? 0, y })}
                />
                <ScrubInput
                  label="Spikiness"
                  value={character.spikiness}
                  min={0}
                  max={1}
                  step={0.02}
                  onChange={onSpikinessChange}
                />
              </div>

              <div className="segmented full" style={{ marginBottom: 10 }}>
                <button
                  type="button"
                  className={`segmented-btn ${form === "figure" ? "active" : ""}`}
                  onClick={() => onFormChange("figure")}
                >
                  Figure
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${form === "ball" ? "active" : ""}`}
                  onClick={() => onFormChange("ball")}
                >
                  Ball
                </button>
              </div>

              <div className="switch-row">
                <div className="switch-label">
                  <strong>Freeze live motion (still)</strong>
                  <span>Pause blinking and colour drift for exact framing</span>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={still}
                  className="switch"
                  onClick={() => onStillChange(!still)}
                />
              </div>
            </div>

            {/* Framing */}
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Framing</h2>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => onSettingsChange({ offsetX: 0, offsetY: 0, zoom: 100, radius: 14, framing: "bust" })}
                >
                  Reset framing
                </button>
              </div>

              <div className="segmented full" style={{ marginBottom: 10 }}>
                <button
                  type="button"
                  className={`segmented-btn ${settings.framing === "bust" ? "active" : ""}`}
                  onClick={() => onSettingsChange({ framing: "bust" })}
                >
                  Bust
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${settings.framing === "face" ? "active" : ""}`}
                  onClick={() => onSettingsChange({ framing: "face" })}
                >
                  Face crop
                </button>
              </div>

              <div className="scrub-grid">
                <ScrubInput
                  label="X position"
                  value={settings.offsetX}
                  min={-50}
                  max={50}
                  step={1}
                  precision={0}
                  unit="%"
                  onChange={(offsetX) => onSettingsChange({ offsetX })}
                />
                <ScrubInput
                  label="Y position"
                  value={settings.offsetY}
                  min={-50}
                  max={50}
                  step={1}
                  precision={0}
                  unit="%"
                  onChange={(offsetY) => onSettingsChange({ offsetY })}
                />
                <ScrubInput
                  label="Zoom"
                  value={settings.zoom}
                  min={40}
                  max={220}
                  step={2}
                  precision={0}
                  unit="%"
                  onChange={(zoom) => onSettingsChange({ zoom })}
                />
                <ScrubInput
                  label="Rounded corners"
                  value={settings.radius}
                  min={0}
                  max={50}
                  step={1}
                  precision={0}
                  unit="%"
                  onChange={(radius) => onSettingsChange({ radius })}
                />
              </div>
            </div>

            {/* Feeling Quick Chips */}
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Feeling</h2>
              </div>
              <div className="chip-grid">
                {FEELING_NAMES.map((name) => (
                  <button
                    key={name}
                    type="button"
                    className={`chip ${activeFeelingName === name ? "active" : ""}`}
                    onClick={() => onFeelNamed(name)}
                  >
                    <span
                      className="feeling-swatch-dot"
                      style={{ background: FEELING_META[name].stops[1] }}
                    />
                    {name}
                  </button>
                ))}
              </div>
            </div>

            {/* Background */}
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Background</h2>
                <button type="button" className="btn btn-sm" onClick={randomizeBg}>
                  <Dices size={13} />
                  Random
                </button>
              </div>

              <select
                className="select"
                style={{ marginBottom: 10 }}
                value={settings.bgStyle}
                onChange={(e) => onSettingsChange({ bgStyle: e.target.value as PhotoBgStyle })}
              >
                <option value="transparent">Transparent</option>
                <option value="solid">Solid colour</option>
                <option value="linear">Linear gradient</option>
                <option value="radial">Radial gradient</option>
              </select>

              {settings.bgStyle !== "transparent" && (
                <div className="scrub-grid">
                  <div className="color-row">
                    <span style={{ fontSize: 12.5, fontWeight: 600 }}>
                      {settings.bgStyle === "solid" ? "Colour" : "Start colour"}
                    </span>
                    <div className="color-input-group">
                      <input
                        type="color"
                        className="color-swatch"
                        value={settings.bgColor1}
                        onChange={(e) => onSettingsChange({ bgColor1: e.target.value })}
                      />
                      <input
                        type="text"
                        className="color-hex"
                        value={settings.bgColor1}
                        onChange={(e) => {
                          if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) onSettingsChange({ bgColor1: e.target.value });
                        }}
                      />
                    </div>
                  </div>

                  {(settings.bgStyle === "linear" || settings.bgStyle === "radial") && (
                    <div className="color-row">
                      <span style={{ fontSize: 12.5, fontWeight: 600 }}>End colour</span>
                      <div className="color-input-group">
                        <input
                          type="color"
                          className="color-swatch"
                          value={settings.bgColor2}
                          onChange={(e) => onSettingsChange({ bgColor2: e.target.value })}
                        />
                        <input
                          type="text"
                          className="color-hex"
                          value={settings.bgColor2}
                          onChange={(e) => {
                            if (/^#[0-9a-fA-F]{6}$/.test(e.target.value)) onSettingsChange({ bgColor2: e.target.value });
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {settings.bgStyle === "linear" && (
                    <ScrubInput
                      label="Angle"
                      value={settings.bgAngle}
                      min={0}
                      max={360}
                      step={5}
                      precision={0}
                      unit="°"
                      onChange={(bgAngle) => onSettingsChange({ bgAngle })}
                    />
                  )}
                </div>
              )}
            </div>

            {/* Format & Resolution */}
            <div className="card">
              <div className="card-header">
                <h2 className="card-title">Export format &amp; resolution</h2>
              </div>

              <div className="segmented full" style={{ marginBottom: 10 }}>
                {(["png", "webp", "webm"] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    className={`segmented-btn ${settings.format === fmt ? "active" : ""}`}
                    onClick={() => onSettingsChange({ format: fmt })}
                  >
                    {fmt === "webm" ? "WebM (3s)" : fmt.toUpperCase()}
                  </button>
                ))}
              </div>

              <div className="segmented full" style={{ marginBottom: 14 }}>
                {([512, 1024, 2048] as const).map((res) => (
                  <button
                    key={res}
                    type="button"
                    className={`segmented-btn ${settings.resolution === res ? "active" : ""}`}
                    onClick={() => onSettingsChange({ resolution: res })}
                  >
                    {res} px
                  </button>
                ))}
              </div>

              <button
                id="photo-capture-drawer-btn"
                type="button"
                className="btn btn-primary btn-block"
                disabled={busy}
                onClick={handleCapture}
              >
                {settings.format === "webm" ? <Video size={16} /> : <Camera size={16} />}
                {busy
                  ? settings.format === "webm"
                    ? "Recording 3s WebM..."
                    : "Rendering..."
                  : settings.format === "webm"
                    ? "Record 3s clip (WebM)"
                    : `Take a picture (${settings.format.toUpperCase()})`}
              </button>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
