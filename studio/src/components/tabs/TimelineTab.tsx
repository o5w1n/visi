import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Keyboard,
  Link2,
  Pause,
  Play,
  Plus,
  Redo2,
  Repeat,
  SkipBack,
  Trash2,
  Undo2,
  Upload,
} from "lucide-react";
import type { AccentName, Activity, FeelingName, Form } from "visi-react";
import { ACCENT_NAMES, ACTIVITY_NAMES, FEELING_NAMES, TRACK_META } from "../../data/catalog.ts";
import type { CharacterProfile, ChoreographyClip, ClipKeyframe, TrackKind } from "../../types.ts";
import { downloadJson, readJsonFile } from "../../engine/urlHash.ts";
import { ScrubInput } from "../ScrubInput.tsx";
import { Thumbnail } from "../Thumbnail.tsx";

const TRACKS: TrackKind[] = ["feeling", "activity", "accent", "form", "spikiness", "gaze"];
const SPEEDS = [0.25, 0.5, 1, 2] as const;

type TimelineTabProps = {
  character: CharacterProfile;
  clips: ChoreographyClip[];
  activeClip: ChoreographyClip;
  playing: boolean;
  loop: boolean;
  speed: number;
  currentTime: number;
  onSelectClip: (id: string) => void;
  onUpdateClip: (clip: ChoreographyClip) => void;
  onCreateClip: (clip: ChoreographyClip) => void;
  onDeleteClip: (id: string) => void;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onToggleLoop: () => void;
  onSpeedChange: (speed: number) => void;
  onCopyDraftLink: () => void;
  onOpenShortcuts: () => void;
  onToast: (msg: string) => void;
};

function defaultKeyframe(track: TrackKind, time: number): ClipKeyframe {
  const id = `kf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const t = Number(time.toFixed(2));
  switch (track) {
    case "feeling":
      return { id, time: t, track, feeling: "curious", feelingOver: 0.5 };
    case "activity":
      return { id, time: t, track, activity: "speaking" };
    case "accent":
      return { id, time: t, track, accent: "soft-nod", accentSettings: { size: 1.1 } };
    case "form":
      return { id, time: t, track, form: "ball" };
    case "spikiness":
      return { id, time: t, track, spikiness: 0.6 };
    case "gaze":
      return { id, time: t, track, gaze: { x: 0.4, y: 0 } };
  }
}

function summarizeKeyframe(kf: ClipKeyframe): string {
  switch (kf.track) {
    case "feeling":
      return typeof kf.feeling === "string" ? kf.feeling : kf.feeling === null ? "resting" : "PAD";
    case "activity":
      return kf.activity ?? "idle";
    case "accent":
      return kf.accent ?? "any";
    case "form":
      return kf.form ?? "figure";
    case "spikiness":
      return `${Math.round((kf.spikiness ?? 0.3) * 100)}%`;
    case "gaze":
      return kf.gaze ? `(${kf.gaze.x.toFixed(1)}, ${kf.gaze.y.toFixed(1)})` : "pointer";
  }
}

export function TimelineTab({
  character,
  clips,
  activeClip,
  playing,
  loop,
  speed,
  currentTime,
  onSelectClip,
  onUpdateClip,
  onCreateClip,
  onDeleteClip,
  onTogglePlay,
  onSeek,
  onToggleLoop,
  onSpeedChange,
  onCopyDraftLink,
  onOpenShortcuts,
  onToast,
}: TimelineTabProps) {
  const [viewMode, setViewMode] = useState<"timeline" | "frames">("timeline");
  const [zoom, setZoom] = useState(1);
  const [selectedKfId, setSelectedKfId] = useState<string | null>(activeClip.keyframes[0]?.id ?? null);
  const [undoStack, setUndoStack] = useState<ChoreographyClip[]>([]);
  const [redoStack, setRedoStack] = useState<ChoreographyClip[]>([]);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const isEditable = !activeClip.builtIn;
  const sortedKfs = [...activeClip.keyframes].sort((a, b) => a.time - b.time);
  const selectedKf = sortedKfs.find((k) => k.id === selectedKfId) ?? null;

  const commitClipEdit = (next: ChoreographyClip) => {
    setUndoStack((prev) => [...prev.slice(-24), activeClip]);
    setRedoStack([]);
    onUpdateClip(next);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, activeClip]);
    onUpdateClip(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, activeClip]);
    onUpdateClip(next);
  };

  const duplicateToEdit = () => {
    const copy: ChoreographyClip = {
      ...activeClip,
      id: `clip-${Date.now()}`,
      name: `${activeClip.name} (Edit)`,
      builtIn: false,
      keyframes: activeClip.keyframes.map((k) => ({ ...k, id: `kf-${Math.random().toString(36).slice(2, 8)}` })),
    };
    setUndoStack([]);
    setRedoStack([]);
    onCreateClip(copy);
    onToast("Duplicated clip for editing");
  };

  const createNewClip = () => {
    const fresh: ChoreographyClip = {
      id: `clip-${Date.now()}`,
      name: "New Choreography",
      description: "Custom choreography sequence",
      builtIn: false,
      duration: 6.0,
      keyframes: [
        { id: `kf-1-${Date.now()}`, time: 0, track: "activity", activity: "listening" },
        { id: `kf-2-${Date.now()}`, time: 0, track: "feeling", feeling: "curious", feelingOver: 0.5 },
        { id: `kf-3-${Date.now()}`, time: 1.5, track: "accent", accent: "soft-nod", accentSettings: { size: 1.15 } },
        { id: `kf-4-${Date.now()}`, time: 3.0, track: "feeling", feeling: "delighted", feelingOver: 0.5 },
      ],
    };
    setUndoStack([]);
    setRedoStack([]);
    onCreateClip(fresh);
    setSelectedKfId(fresh.keyframes[0].id);
  };

  const ensureEditableAndMutate = (fn: (clip: ChoreographyClip) => ChoreographyClip) => {
    if (activeClip.builtIn) {
      const copy: ChoreographyClip = {
        ...activeClip,
        id: `clip-${Date.now()}`,
        name: `${activeClip.name} (Custom)`,
        builtIn: false,
        keyframes: activeClip.keyframes.map((k) => ({ ...k })),
      };
      onCreateClip(fn(copy));
      onToast("Created editable draft copy");
      return;
    }
    commitClipEdit(fn(activeClip));
  };

  const addKeyframeOnTrack = (track: TrackKind, atTime: number) => {
    const clamped = Math.max(0, Math.min(activeClip.duration, Number(atTime.toFixed(2))));
    const kf = defaultKeyframe(track, clamped);
    ensureEditableAndMutate((clip) => ({
      ...clip,
      keyframes: [...clip.keyframes, kf].sort((a, b) => a.time - b.time),
    }));
    setSelectedKfId(kf.id);
  };

  const updateSelectedKf = (patch: Partial<ClipKeyframe>) => {
    if (!selectedKf) return;
    ensureEditableAndMutate((clip) => ({
      ...clip,
      keyframes: clip.keyframes
        .map((k) => (k.id === selectedKf.id ? { ...k, ...patch } : k))
        .sort((a, b) => a.time - b.time),
    }));
  };

  const deleteSelectedKf = () => {
    if (!selectedKf) return;
    const idx = sortedKfs.findIndex((k) => k.id === selectedKf.id);
    ensureEditableAndMutate((clip) => ({
      ...clip,
      keyframes: clip.keyframes.filter((k) => k.id !== selectedKf.id),
    }));
    const neighbor = sortedKfs[idx - 1] ?? sortedKfs[idx + 1] ?? null;
    setSelectedKfId(neighbor?.id ?? null);
  };

  // Keyboard shortcuts when Timeline tab is active
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if (e.code === "Space") {
        e.preventDefault();
        onTogglePlay();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        onSeek(Math.max(0, currentTime - (e.shiftKey ? 1 : 0.1)));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        onSeek(Math.min(activeClip.duration, currentTime + (e.shiftKey ? 1 : 0.1)));
      } else if (e.key === "Home") {
        onSeek(0);
      } else if (e.key === "End") {
        onSeek(activeClip.duration);
      } else if (e.key.toLowerCase() === "l") {
        onToggleLoop();
      } else if (e.key.toLowerCase() === "k") {
        addKeyframeOnTrack(selectedKf?.track ?? "feeling", currentTime);
      } else if (e.key === ",") {
        const prev = [...sortedKfs].reverse().find((k) => k.time < currentTime - 0.01);
        if (prev) {
          setSelectedKfId(prev.id);
          onSeek(prev.time);
        }
      } else if (e.key === ".") {
        const next = sortedKfs.find((k) => k.time > currentTime + 0.01);
        if (next) {
          setSelectedKfId(next.id);
          onSeek(next.time);
        }
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedKf && isEditable) {
        e.preventDefault();
        deleteSelectedKf();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if (e.key === "?") {
        onOpenShortcuts();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeClip, currentTime, selectedKfId, isEditable, undoStack.length, redoStack.length]);

  const handleImportClip = async (file: File) => {
    try {
      const data = await readJsonFile<ChoreographyClip>(file);
      if (!data.name || !Array.isArray(data.keyframes) || typeof data.duration !== "number") {
        onToast("Invalid .clip.json file.");
        return;
      }
      const imported: ChoreographyClip = {
        ...data,
        id: `clip-${Date.now()}`,
        builtIn: false,
      };
      onCreateClip(imported);
      onToast(`Imported clip "${imported.name}"`);
    } catch {
      onToast("Could not parse clip JSON.");
    }
  };

  // Sample 8 frames for the Frame Sheet view
  const sampleStateAt = (t: number) => {
    let feeling: FeelingName = typeof character.restingMood === "string" ? character.restingMood : "calm";
    let activity: Activity = "idle";
    let form: Form = "figure";
    let spikiness = character.spikiness;
    let gaze = null as { x: number; y: number } | null;

    for (const kf of sortedKfs) {
      if (kf.time > t + 0.001) break;
      if (kf.track === "feeling" && typeof kf.feeling === "string") feeling = kf.feeling;
      if (kf.track === "activity" && kf.activity) activity = kf.activity;
      if (kf.track === "form" && kf.form) form = kf.form;
      if (kf.track === "spikiness" && kf.spikiness !== undefined) spikiness = kf.spikiness;
      if (kf.track === "gaze") gaze = kf.gaze ?? null;
    }
    return { feeling, activity, form, spikiness, gaze };
  };

  const ticks = Array.from({ length: Math.ceil(activeClip.duration) + 1 }, (_, i) => i).filter((t) => t <= activeClip.duration);
  const playheadPct = activeClip.duration > 0 ? Math.min(100, (currentTime / activeClip.duration) * 100) : 0;

  return (
    <div className="drawer-stack">
      <input
        ref={fileRef}
        type="file"
        accept=".json"
        style={{ display: "none" }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImportClip(f);
          e.target.value = "";
        }}
      />

      {/* Clip Selector & Draft Bar */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Choreography Clip</h2>
          <span className="card-meta">{clips.length} clips</span>
        </div>

        <select
          id="clip-selector"
          className="select"
          style={{ marginBottom: 10 }}
          value={activeClip.id}
          onChange={(e) => {
            onSelectClip(e.target.value);
            setSelectedKfId(null);
          }}
        >
          {clips.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.duration.toFixed(1)} s{c.builtIn ? " · built-in" : " · custom"})
            </option>
          ))}
        </select>

        {activeClip.description && <p className="card-subtitle" style={{ marginBottom: 10 }}>{activeClip.description}</p>}

        <div className="btn-row">
          <button id="new-clip-btn" type="button" className="btn btn-sm btn-primary" onClick={createNewClip}>
            <Plus size={13} />
            New clip
          </button>
          <button type="button" className="btn btn-sm" onClick={duplicateToEdit}>
            <Copy size={13} />
            Duplicate to edit
          </button>
          <button type="button" className="btn btn-sm" onClick={() => fileRef.current?.click()}>
            <Upload size={13} />
            Import
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => downloadJson(`${activeClip.name.toLowerCase().replace(/\s+/g, "-")}.clip.json`, activeClip)}
          >
            <Download size={13} />
            Export
          </button>
        </div>
      </div>

      {/* Editable Draft Banner + Metadata */}
      {isEditable && (
        <div className="draft-banner">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span className="draft-badge">Custom</span>
            <span>Shareable via URL hash or JSON</span>
          </div>
          <div className="btn-row">
            <button type="button" className="btn btn-sm" onClick={onCopyDraftLink}>
              <Link2 size={12} />
              Copy link
            </button>
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => {
                onDeleteClip(activeClip.id);
                onToast("Deleted clip");
              }}
            >
              <Trash2 size={12} />
            </button>
          </div>
        </div>
      )}

      {isEditable && (
        <div className="card">
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10 }}>
            <input
              type="text"
              className="input"
              aria-label="Clip name"
              value={activeClip.name}
              onChange={(e) => commitClipEdit({ ...activeClip, name: e.target.value })}
            />
            <button type="button" className="btn btn-sm" disabled={undoStack.length === 0} onClick={handleUndo} title="Undo (Ctrl+Z)">
              <Undo2 size={13} />
            </button>
            <button type="button" className="btn btn-sm" disabled={redoStack.length === 0} onClick={handleRedo} title="Redo (Ctrl+Shift+Z)">
              <Redo2 size={13} />
            </button>
          </div>
          <ScrubInput
            label="Duration"
            value={activeClip.duration}
            min={1}
            max={30}
            step={0.5}
            precision={1}
            unit="s"
            onChange={(duration) => commitClipEdit({ ...activeClip, duration })}
          />
        </div>
      )}

      {/* Timeline / Frame Sheet Workspace */}
      <div className="card">
        <div className="card-header">
          <div className="segmented">
            <button
              type="button"
              className={`segmented-btn ${viewMode === "timeline" ? "active" : ""}`}
              onClick={() => setViewMode("timeline")}
            >
              Timeline
            </button>
            <button
              type="button"
              className={`segmented-btn ${viewMode === "frames" ? "active" : ""}`}
              onClick={() => setViewMode("frames")}
            >
              Frame sheet
            </button>
          </div>

          <button type="button" className="btn btn-sm" onClick={onOpenShortcuts} title="Timeline keyboard shortcuts (?)">
            <Keyboard size={13} />
            Shortcuts
          </button>
        </div>

        {/* Playback Toolbar */}
        <div className="timeline-toolbar">
          <div className="btn-row">
            <button id="timeline-play-btn" type="button" className="btn btn-sm btn-primary" onClick={onTogglePlay}>
              {playing ? <Pause size={13} /> : <Play size={13} />}
              {playing ? "Pause" : "Play"}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => onSeek(0)} title="Jump to start (Home)">
              <SkipBack size={13} />
            </button>
            <button
              type="button"
              className={`btn btn-sm ${loop ? "btn-accent" : ""}`}
              onClick={onToggleLoop}
              title="Toggle loop (L)"
            >
              <Repeat size={13} />
            </button>
          </div>

          <div className="btn-row">
            <span className="transport-time">
              {currentTime.toFixed(2)} s / {activeClip.duration.toFixed(1)} s
            </span>
            <select
              className="select"
              aria-label="Playback speed"
              style={{ width: 68, height: 28, fontSize: 11.5, padding: "0 6px" }}
              value={speed}
              onChange={(e) => onSpeedChange(Number(e.target.value))}
            >
              {SPEEDS.map((s) => (
                <option key={s} value={s}>
                  {s}×
                </option>
              ))}
            </select>
            {viewMode === "timeline" && (
              <select
                className="select"
                aria-label="Timeline zoom"
                style={{ width: 64, height: 28, fontSize: 11.5, padding: "0 6px" }}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
              >
                <option value={1}>100%</option>
                <option value={1.5}>150%</option>
                <option value={2}>200%</option>
              </select>
            )}
          </div>
        </div>

        {viewMode === "timeline" ? (
          <div className="timeline-canvas">
            <div className="timeline-inner" style={{ width: `${zoom * 100}%` }}>
              {/* Ruler */}
              <div
                className="timeline-ruler"
                onClick={(e) => {
                  const box = e.currentTarget.getBoundingClientRect();
                  const pct = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
                  onSeek(Number((pct * activeClip.duration).toFixed(2)));
                }}
              >
                {ticks.map((t) => (
                  <div
                    key={t}
                    className="timeline-tick"
                    style={{ left: `${(t / activeClip.duration) * 100}%` }}
                  >
                    {t}s
                  </div>
                ))}
                <div className="timeline-playhead" style={{ left: `${playheadPct}%` }} />
              </div>

              {/* 6 Keyframe Tracks */}
              {TRACKS.map((track) => {
                const trackKfs = sortedKfs.filter((k) => k.track === track);
                const meta = TRACK_META[track];
                return (
                  <div key={track} className="timeline-track">
                    <div className="timeline-track-label">
                      <span className="timeline-track-dot" style={{ background: meta.color }} />
                      <span>{meta.short}</span>
                    </div>
                    <div
                      className="timeline-track-lane"
                      title={`Click anywhere on ${meta.label} lane to add a keyframe`}
                      onClick={(e) => {
                        if ((e.target as HTMLElement).dataset.kf) return;
                        const box = e.currentTarget.getBoundingClientRect();
                        const pct = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width));
                        addKeyframeOnTrack(track, pct * activeClip.duration);
                      }}
                    >
                      <div className="timeline-playhead" style={{ left: `${playheadPct}%`, opacity: 0.45 }} />
                      {trackKfs.map((kf) => (
                        <button
                          key={kf.id}
                          type="button"
                          data-kf="true"
                          className={`timeline-keyframe ${selectedKfId === kf.id ? "selected" : ""}`}
                          style={{
                            left: `${Math.min(100, (kf.time / activeClip.duration) * 100)}%`,
                            background: meta.color,
                          }}
                          title={`${meta.label} @ ${kf.time.toFixed(2)}s: ${summarizeKeyframe(kf)}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedKfId(kf.id);
                            onSeek(kf.time);
                          }}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="sheet-grid-4">
            {Array.from({ length: 8 }, (_, idx) => {
              const t = (idx / 7) * activeClip.duration;
              const snap = sampleStateAt(t);
              return (
                <button key={idx} type="button" className="sheet-cell" onClick={() => onSeek(Number(t.toFixed(2)))}>
                  <div className="sheet-frame">
                    <Thumbnail
                      spec={{
                        head: character.head,
                        body: character.body,
                        feeling: snap.feeling,
                        activity: snap.activity,
                        form: snap.form,
                        spikiness: snap.spikiness,
                        target: snap.gaze,
                        colours: character.colours,
                        params: character.params,
                        size: 96,
                      }}
                      alt={`Frame at ${t.toFixed(1)}s`}
                    />
                  </div>
                  <span className="sheet-caption">
                    {t.toFixed(1)}s · {snap.feeling}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Keyframe Inspector */}
      {selectedKf && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              Keyframe: <span style={{ color: TRACK_META[selectedKf.track].color }}>{TRACK_META[selectedKf.track].label}</span>
            </h2>
            <div className="btn-row">
              <button
                type="button"
                className="btn btn-sm"
                title="Previous keyframe (,)"
                onClick={() => {
                  const idx = sortedKfs.findIndex((k) => k.id === selectedKf.id);
                  const prev = sortedKfs[idx - 1];
                  if (prev) {
                    setSelectedKfId(prev.id);
                    onSeek(prev.time);
                  }
                }}
              >
                <ChevronLeft size={13} />
              </button>
              <button
                type="button"
                className="btn btn-sm"
                title="Next keyframe (.)"
                onClick={() => {
                  const idx = sortedKfs.findIndex((k) => k.id === selectedKf.id);
                  const next = sortedKfs[idx + 1];
                  if (next) {
                    setSelectedKfId(next.id);
                    onSeek(next.time);
                  }
                }}
              >
                <ChevronRight size={13} />
              </button>
              <button type="button" className="btn btn-sm btn-danger" onClick={deleteSelectedKf} title="Delete keyframe">
                <Trash2 size={13} />
              </button>
            </div>
          </div>

          <div className="scrub-grid" style={{ marginBottom: 10 }}>
            <ScrubInput
              label="Time"
              value={selectedKf.time}
              min={0}
              max={activeClip.duration}
              step={0.1}
              unit="s"
              onChange={(time) => updateSelectedKf({ time })}
            />
          </div>

          {selectedKf.track === "feeling" && (
            <div className="scrub-grid">
              <select
                className="select"
                value={typeof selectedKf.feeling === "string" ? selectedKf.feeling : "calm"}
                onChange={(e) => updateSelectedKf({ feeling: e.target.value as FeelingName })}
              >
                {FEELING_NAMES.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
              <ScrubInput
                label="Ease (over)"
                value={selectedKf.feelingOver ?? 0.6}
                min={0.2}
                max={2}
                step={0.05}
                unit="s"
                onChange={(feelingOver) => updateSelectedKf({ feelingOver })}
              />
            </div>
          )}

          {selectedKf.track === "activity" && (
            <select
              className="select"
              value={selectedKf.activity ?? "idle"}
              onChange={(e) => updateSelectedKf({ activity: e.target.value as Activity })}
            >
              {ACTIVITY_NAMES.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          )}

          {selectedKf.track === "accent" && (
            <div className="scrub-grid">
              <select
                className="select"
                value={selectedKf.accent ?? "soft-nod"}
                onChange={(e) => updateSelectedKf({ accent: e.target.value as AccentName })}
              >
                {ACCENT_NAMES.map((acc) => (
                  <option key={acc} value={acc}>
                    {acc}
                  </option>
                ))}
              </select>
              <ScrubInput
                label="Size"
                value={selectedKf.accentSettings?.size ?? 1.1}
                min={0.2}
                max={3}
                step={0.1}
                onChange={(size) =>
                  updateSelectedKf({ accentSettings: { ...(selectedKf.accentSettings ?? {}), size } })
                }
              />
            </div>
          )}

          {selectedKf.track === "form" && (
            <div className="segmented full">
              {(["figure", "ball"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`segmented-btn ${selectedKf.form === f ? "active" : ""}`}
                  onClick={() => updateSelectedKf({ form: f })}
                >
                  {f}
                </button>
              ))}
            </div>
          )}

          {selectedKf.track === "spikiness" && (
            <ScrubInput
              label="Spikiness"
              value={selectedKf.spikiness ?? 0.3}
              min={0}
              max={1}
              step={0.02}
              onChange={(spikiness) => updateSelectedKf({ spikiness })}
            />
          )}

          {selectedKf.track === "gaze" && (
            <div className="scrub-grid">
              <ScrubInput
                label="Gaze X"
                value={selectedKf.gaze?.x ?? 0}
                min={-1}
                max={1}
                step={0.05}
                onChange={(x) => updateSelectedKf({ gaze: { x, y: selectedKf.gaze?.y ?? 0 } })}
              />
              <ScrubInput
                label="Gaze Y"
                value={selectedKf.gaze?.y ?? 0}
                min={-1}
                max={1}
                step={0.05}
                onChange={(y) => updateSelectedKf({ gaze: { x: selectedKf.gaze?.x ?? 0, y } })}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
