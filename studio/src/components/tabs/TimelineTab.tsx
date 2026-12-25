import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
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
import { SHARED_ID } from "../../types.ts";
import { isOnSlider, isTyping } from "../../engine/keyboard.ts";
import { newId, parseClip } from "../../engine/schema.ts";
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
  onCreateClip: (clip: ChoreographyClip, how?: { keepPlayhead?: boolean; replacesShared?: boolean }) => void;
  onDeleteClip: (id: string) => void;
  isShared: boolean;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onToggleLoop: () => void;
  onSpeedChange: (speed: number) => void;
  onCopyDraftLink: () => void;
  onOpenShortcuts: () => void;
  onToast: (msg: string) => void;
};

function defaultKeyframe(track: TrackKind, time: number): ClipKeyframe {
  const id = newId("kf");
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
  isShared,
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
  const lastEdit = useRef({ field: "", at: 0 });
  const [drag, setDrag] = useState<{ id: string; startX: number; time: number; moved: boolean } | null>(null);
  const [seekNext, setSeekNext] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const isEditable = !activeClip.builtIn;
  const sortedKfs = [...activeClip.keyframes].sort((a, b) => a.time - b.time);
  const selectedKf = sortedKfs.find((k) => k.id === selectedKfId) ?? null;

  // The history belongs to one clip. Kept across a switch, undo would write the old clip's edits behind the user's back.
  useEffect(() => {
    setUndoStack([]);
    setRedoStack([]);
    lastEdit.current = { field: "", at: 0 };
  }, [activeClip.id]);

  const handleUndo = () => {
    const prev = undoStack.at(-1);
    if (!prev) return;
    lastEdit.current.field = "";
    setUndoStack((all) => all.slice(0, -1));
    setRedoStack((all) => [...all, activeClip]);
    onUpdateClip(prev);
  };

  const handleRedo = () => {
    const next = redoStack.at(-1);
    if (!next) return;
    lastEdit.current.field = "";
    setRedoStack((all) => all.slice(0, -1));
    setUndoStack((all) => [...all, activeClip]);
    onUpdateClip(next);
  };

  const duplicateToEdit = () => {
    const copy = {
      ...activeClip,
      id: newId("clip"),
      name: isShared ? activeClip.name : `${activeClip.name} (Edit)`,
      builtIn: false,
      keyframes: activeClip.keyframes.map((k) => ({ ...k, id: newId("kf") })),
    };
    onCreateClip(copy, { replacesShared: isShared });
    onToast(isShared ? `Saved "${activeClip.name}"` : "Duplicated clip for editing");
  };

  const createNewClip = () => {
    const fresh: ChoreographyClip = {
      id: newId("clip"),
      name: "New Choreography",
      description: "Custom choreography sequence",
      builtIn: false,
      duration: 6.0,
      keyframes: [
        { id: newId("kf"), time: 0, track: "activity", activity: "listening" },
        { id: newId("kf"), time: 0, track: "feeling", feeling: "curious", feelingOver: 0.5 },
        { id: newId("kf"), time: 1.5, track: "accent", accent: "soft-nod", accentSettings: { size: 1.15 } },
        { id: newId("kf"), time: 3.0, track: "feeling", feeling: "delighted", feelingOver: 0.5 },
      ],
    };
    onCreateClip(fresh);
    setSelectedKfId(fresh.keyframes[0].id);
  };

  /** Changes the clip. Quick changes to the same `field`, such as a slider being dragged, are undone as one. */
  const editClip = (field: string, fn: (clip: ChoreographyClip) => ChoreographyClip) => {
    if (!isEditable) {
      // The original stays in the list, so an edit made by accident costs nothing.
      onCreateClip(fn({ ...activeClip, id: newId("clip"), name: `${activeClip.name} (Custom)`, builtIn: false }), { keepPlayhead: true });
      onToast("Editing your own copy of this clip");
      return;
    }
    const now = Date.now();
    const continues = field !== "" && field === lastEdit.current.field && now - lastEdit.current.at < 800;
    lastEdit.current = { field, at: now };
    if (!continues) setUndoStack((all) => [...all.slice(-49), activeClip]);
    setRedoStack([]);
    onUpdateClip(fn(activeClip));
  };

  const addKeyframeOnTrack = (track: TrackKind, atTime: number) => {
    const kf = defaultKeyframe(track, Math.max(0, Math.min(activeClip.duration, atTime)));
    editClip("", (clip) => ({ ...clip, keyframes: [...clip.keyframes, kf] }));
    setSelectedKfId(kf.id);
  };

  const updateKeyframe = (id: string, patch: Partial<ClipKeyframe>) =>
    editClip(`${id}:${Object.keys(patch).join()}`, (clip) => ({
      ...clip,
      keyframes: clip.keyframes.map((k) => (k.id === id ? { ...k, ...patch } : k)),
    }));

  const updateSelectedKf = (patch: Partial<ClipKeyframe>) => {
    if (selectedKf) updateKeyframe(selectedKf.id, patch);
  };

  const deleteSelectedKf = () => {
    if (!selectedKf) return;
    const idx = sortedKfs.indexOf(selectedKf);
    editClip("", (clip) => ({ ...clip, keyframes: clip.keyframes.filter((k) => k.id !== selectedKf.id) }));
    setSelectedKfId((sortedKfs[idx - 1] ?? sortedKfs[idx + 1])?.id ?? null);
  };

  const timeAt = (e: { clientX: number }, lane: Element) => {
    const box = lane.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)) * activeClip.duration;
  };

  const onKeyframeMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!drag) return;
    const lane = e.currentTarget.parentElement;
    if (!lane || (!drag.moved && Math.abs(e.clientX - drag.startX) < 4)) return;
    setDrag({ ...drag, moved: true, time: Number((Math.round(timeAt(e, lane) / 0.05) * 0.05).toFixed(2)) });
  };

  const onKeyframeUp = (kf: ClipKeyframe) => {
    if (!drag) return;
    setDrag(null);
    if (drag.moved && drag.time !== kf.time) updateKeyframe(kf.id, { time: drag.time });
    setSeekNext(drag.moved ? drag.time : kf.time);
  };

  // `onSeek` reads the clip it was made with, so a seek that follows an edit waits for the edited clip.
  useEffect(() => {
    if (seekNext === null) return;
    setSeekNext(null);
    onSeek(seekNext);
  }, [seekNext, onSeek]);

  // Keyboard shortcuts when Timeline tab is active
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e) || e.altKey) return;
      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() !== "z") return;
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if (e.code === "Space") {
        // Space on a focused button presses that button. A keyframe has nothing to press.
        const button = (e.target as HTMLElement).closest("button, a, input[type=color]");
        if (button && !button.classList.contains("timeline-keyframe")) return;
        e.preventDefault();
        onTogglePlay();
      } else if (isOnSlider(e) && (e.key.startsWith("Arrow") || e.key === "Home" || e.key === "End")) {
        return;
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        onSeek(currentTime - (e.shiftKey ? 1 : 0.1));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        onSeek(currentTime + (e.shiftKey ? 1 : 0.1));
      } else if (e.key === "Home") {
        onSeek(0);
      } else if (e.key === "End") {
        onSeek(activeClip.duration);
      } else if (e.key.toLowerCase() === "l") {
        onToggleLoop();
      } else if (e.key.toLowerCase() === "k") {
        addKeyframeOnTrack(selectedKf?.track ?? "feeling", currentTime);
      } else if (e.key === "," || e.key === ".") {
        const to =
          e.key === "."
            ? sortedKfs.find((k) => k.time > currentTime + 0.01)
            : sortedKfs.findLast((k) => k.time < currentTime - 0.01);
        if (to) {
          setSelectedKfId(to.id);
          onSeek(to.time);
        }
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedKf && isEditable) {
        e.preventDefault();
        deleteSelectedKf();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const handleImportClip = async (file: File) => {
    const imported = parseClip(await readJsonFile(file));
    if (!imported) {
      onToast("That file is not a valid clip.");
      return;
    }
    onCreateClip({ ...imported, id: newId("clip") });
    onToast(`Imported clip "${imported.name}"`);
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
              {c.name} ({c.duration.toFixed(1)} s{c.id === SHARED_ID ? " · from link" : c.builtIn ? " · built-in" : " · custom"})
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
            Export clip
          </button>
        </div>
      </div>

      {isShared && (
        <div className="draft-banner">
          <span>This clip came from a shared link and is not saved yet.</span>
          <button type="button" className="btn btn-sm btn-primary" onClick={duplicateToEdit}>
            Save a copy
          </button>
        </div>
      )}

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
              aria-label="Delete clip"
              onClick={() => onDeleteClip(activeClip.id)}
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
              onChange={(e) => {
                const name = e.target.value;
                editClip("name", (clip) => ({ ...clip, name }));
              }}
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
            onChange={(duration) => editClip("duration", (clip) => ({ ...clip, duration }))}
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
              aria-pressed={viewMode === "timeline"}
              onClick={() => setViewMode("timeline")}
            >
              Timeline
            </button>
            <button
              type="button"
              className={`segmented-btn ${viewMode === "frames" ? "active" : ""}`}
              aria-pressed={viewMode === "frames"}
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
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  onSeek(timeAt(e, e.currentTarget));
                }}
                onPointerMove={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) onSeek(timeAt(e, e.currentTarget));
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
                    <button
                      type="button"
                      className="timeline-track-label"
                      title={`Add a ${meta.label} keyframe at the playhead`}
                      aria-label={`Add a ${meta.label} keyframe at the playhead`}
                      onClick={() => addKeyframeOnTrack(track, currentTime)}
                    >
                      <span className="timeline-track-dot" style={{ background: meta.color }} />
                      <span>{meta.short}</span>
                      <Plus size={11} className="timeline-track-add" />
                    </button>
                    <div
                      className="timeline-track-lane"
                      title={`Double-click to add a ${meta.label} keyframe here`}
                      onClick={(e) => {
                        if (e.target === e.currentTarget) onSeek(timeAt(e, e.currentTarget));
                      }}
                      onDoubleClick={(e) => {
                        if (e.target === e.currentTarget) addKeyframeOnTrack(track, timeAt(e, e.currentTarget));
                      }}
                    >
                      <div className="timeline-playhead" style={{ left: `${playheadPct}%`, opacity: 0.45 }} />
                      {trackKfs.map((kf) => (
                        <button
                          key={kf.id}
                          type="button"
                          className={`timeline-keyframe ${selectedKfId === kf.id ? "selected" : ""} ${drag?.id === kf.id && drag.moved ? "dragging" : ""}`}
                          data-time={drag?.id === kf.id ? `${drag.time.toFixed(2)}s` : undefined}
                          aria-label={`${meta.label} at ${kf.time.toFixed(2)} seconds: ${summarizeKeyframe(kf)}`}
                          style={{
                            left: `${Math.min(100, ((drag?.id === kf.id ? drag.time : kf.time) / activeClip.duration) * 100)}%`,
                            background: meta.color,
                          }}
                          title={`${meta.label} @ ${kf.time.toFixed(2)}s: ${summarizeKeyframe(kf)}`}
                          onPointerDown={(e) => {
                            e.currentTarget.setPointerCapture(e.pointerId);
                            setSelectedKfId(kf.id);
                            setDrag({ id: kf.id, startX: e.clientX, time: kf.time, moved: false });
                          }}
                          onPointerMove={onKeyframeMove}
                          onPointerUp={() => onKeyframeUp(kf)}
                          onPointerCancel={() => setDrag(null)}
                          onClick={(e) => {
                            // A click with no pointer behind it came from the keyboard.
                            if (e.detail !== 0) return;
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
        {viewMode === "timeline" && (
          <p className="timeline-hint">Drag a diamond to move it. Double-click a lane, or press a track name, to add one.</p>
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
                  aria-pressed={selectedKf.form === f}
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
