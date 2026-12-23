import { useEffect, useRef, useState } from "react";
import {
  ArrowDownUp,
  ChevronDown,
  CircleDot,
  Crosshair,
  Download,
  Film,
  Pause,
  Play,
  RotateCcw,
  Smile,
  Waypoints,
  Zap,
} from "lucide-react";
import type { AccentName, Activity, FeelingName, Form } from "visi-react";
import { FEELING_META, FEELING_NAMES } from "../data/catalog.ts";
import type { CharacterProfile, TabId } from "../types.ts";
import { Thumbnail } from "./Thumbnail.tsx";

type TransportBarProps = {
  character: CharacterProfile;
  activeTab: TabId;
  activity: Activity;
  feelingLabel: string;
  activeFeelingName: FeelingName;
  isAtRestingMood: boolean;
  form: Form;
  still: boolean;
  clipName: string;
  clipPlaying: boolean;
  clipTime: number;
  clipDuration: number;
  holdRemainingSec: number | null;
  holdTotalSec: number;
  onSelectTab: (tab: TabId) => void;
  onTogglePlayOrStill: () => void;
  onStopAll: () => void;
  onQuickFeel: (feeling: FeelingName | null) => void;
  onQuickAccent: (kind: AccentName) => void;
  onToggleBall: () => void;
};

export function TransportBar({
  character,
  activeTab,
  activity,
  feelingLabel,
  activeFeelingName,
  isAtRestingMood,
  form,
  still,
  clipName,
  clipPlaying,
  clipTime,
  clipDuration,
  holdRemainingSec,
  holdTotalSec,
  onSelectTab,
  onTogglePlayOrStill,
  onStopAll,
  onQuickFeel,
  onQuickAccent,
  onToggleBall,
}: TransportBarProps) {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const popRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!popoverOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPopoverOpen(false);
    };
    window.addEventListener("mousedown", onOutside);
    window.addEventListener("keydown", onEscape);
    return () => {
      window.removeEventListener("mousedown", onOutside);
      window.removeEventListener("keydown", onEscape);
    };
  }, [popoverOpen]);

  const progressPct = clipPlaying
    ? clipDuration > 0
      ? Math.min(100, (clipTime / clipDuration) * 100)
      : 0
    : holdRemainingSec !== null && holdTotalSec > 0
      ? Math.min(100, (holdRemainingSec / holdTotalSec) * 100)
      : still
        ? 0
        : 100;

  const dotClass = still
    ? "status-dot still"
    : activity === "working" || form === "ball"
      ? "status-dot working"
      : "status-dot";

  return (
    <div style={{ flexShrink: 0 }}>
      <div className="transport-bar" ref={popRef}>
        {popoverOpen && (
          <div className="feeling-popover" role="dialog" aria-label="Quick feeling picker">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong style={{ fontSize: 13 }}>Held feeling</strong>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  onQuickFeel(null);
                  setPopoverOpen(false);
                }}
              >
                Resting
              </button>
            </div>
            <div className="feeling-popover-grid">
              {FEELING_NAMES.map((name) => (
                <button
                  key={name}
                  type="button"
                  className={`feeling-pop-item ${!isAtRestingMood && activeFeelingName === name ? "active" : ""}`}
                  onClick={() => {
                    onQuickFeel(name);
                    setPopoverOpen(false);
                  }}
                >
                  <span
                    className="feeling-swatch-dot"
                    style={{ background: FEELING_META[name].stops[1] }}
                  />
                  <span>{name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Row 1: Activity -> Feeling / Clip + time + progress bar */}
        <div className="transport-row-top">
          <div className="transport-crumbs">
            <span className={dotClass} />
            <button
              type="button"
              className="transport-crumb"
              onClick={() => onSelectTab("actions")}
              title="Jump to Actions tab"
            >
              {activity}
            </button>
            <span style={{ color: "var(--ink-muted)" }}>→</span>
            <button
              type="button"
              className="transport-crumb"
              onClick={() => onSelectTab(clipPlaying ? "timeline" : "feelings")}
              title={clipPlaying ? "Jump to Timeline tab" : "Jump to Feelings tab"}
            >
              {clipPlaying ? clipName : feelingLabel}
            </button>
          </div>

          <span className="transport-time">
            {clipPlaying
              ? `${clipTime.toFixed(1)} s / ${clipDuration.toFixed(1)} s`
              : holdRemainingSec !== null
                ? `${holdRemainingSec.toFixed(1)} s left`
                : still
                  ? "still"
                  : form}
          </span>
        </div>

        <div className="transport-progress">
          <div className="transport-progress-fill" style={{ width: `${progressPct}%` }} />
        </div>

        {/* Row 2: Play/Pause, Stop, Held Feeling Popover, Quick Reactions */}
        <div className="transport-row-controls">
          <div className="transport-left">
            <button
              id="transport-play-btn"
              type="button"
              className="transport-play"
              title={clipPlaying ? "Pause clip" : still ? "Resume live animation" : "Freeze still frame"}
              aria-label={clipPlaying ? "Pause clip" : still ? "Resume live animation" : "Freeze still frame"}
              onClick={onTogglePlayOrStill}
            >
              {clipPlaying || !still ? <Pause size={15} /> : <Play size={15} />}
            </button>
            <button
              id="transport-stop-btn"
              type="button"
              className="transport-icon-btn"
              title="Reset to idle, figure form, and resting mood"
              aria-label="Reset the avatar"
              onClick={onStopAll}
            >
              <RotateCcw size={14} />
            </button>
            <span className="transport-divider" />
            <button
              id="transport-feeling-popover-btn"
              type="button"
              className="held-feeling-btn"
              aria-expanded={popoverOpen}
              onClick={() => setPopoverOpen((o) => !o)}
              title="Switch held feeling quickly"
            >
              <span
                className="feeling-swatch-dot"
                style={{ background: FEELING_META[activeFeelingName].stops[1] }}
              />
              <span>{isAtRestingMood ? "Resting" : activeFeelingName}</span>
              <ChevronDown size={13} />
            </button>
          </div>

          <div className="transport-right">
            <button
              type="button"
              className="reaction-btn"
              title="Quick soft-nod accent"
              onClick={() => onQuickAccent("soft-nod")}
            >
              <ArrowDownUp size={13} />
              <span>nod</span>
            </button>
            <button
              type="button"
              className="reaction-btn"
              title="Quick head tilt accent"
              onClick={() => onQuickAccent("tilt")}
            >
              <Waypoints size={13} />
              <span>tilt</span>
            </button>
            <button
              type="button"
              className={`reaction-btn ${form === "ball" ? "active" : ""}`}
              title="Toggle between figure and ball form"
              onClick={onToggleBall}
            >
              <CircleDot size={13} />
              <span>ball</span>
            </button>
          </div>
        </div>
      </div>

      {/* Bottom 6-Tab Navigation */}
      <nav className="tab-bar" aria-label="Editing mode">
        <button
          id="tab-character"
          type="button"
          className={`tab-btn ${activeTab === "character" ? "active" : ""}`}
          aria-current={activeTab === "character" ? "page" : undefined}
          onClick={() => onSelectTab("character")}
        >
          <span className="tab-char-mini">
            <Thumbnail
              spec={{
                head: character.head,
                body: character.body,
                feeling: activeFeelingName,
                framing: "face",
                colours: character.colours,
                size: 48,
              }}
              alt={character.name}
            />
          </span>
          <span style={{ maxWidth: 64, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {character.name}
          </span>
        </button>

        <button
          id="tab-gaze"
          type="button"
          className={`tab-btn ${activeTab === "gaze" ? "active" : ""}`}
          aria-current={activeTab === "gaze" ? "page" : undefined}
          onClick={() => onSelectTab("gaze")}
        >
          <Crosshair size={18} />
          <span>Gaze</span>
        </button>

        <button
          id="tab-feelings"
          type="button"
          className={`tab-btn ${activeTab === "feelings" ? "active" : ""}`}
          aria-current={activeTab === "feelings" ? "page" : undefined}
          onClick={() => onSelectTab("feelings")}
        >
          <Smile size={18} />
          <span>Feelings</span>
        </button>

        <button
          id="tab-actions"
          type="button"
          className={`tab-btn ${activeTab === "actions" ? "active" : ""}`}
          aria-current={activeTab === "actions" ? "page" : undefined}
          onClick={() => onSelectTab("actions")}
        >
          <Zap size={18} />
          <span>Actions</span>
        </button>

        <button
          id="tab-timeline"
          type="button"
          className={`tab-btn ${activeTab === "timeline" ? "active" : ""}`}
          aria-current={activeTab === "timeline" ? "page" : undefined}
          onClick={() => onSelectTab("timeline")}
        >
          <Film size={18} />
          <span>Clips</span>
        </button>

        <button
          id="tab-export"
          type="button"
          className={`tab-btn ${activeTab === "export" ? "active" : ""}`}
          aria-current={activeTab === "export" ? "page" : undefined}
          onClick={() => onSelectTab("export")}
        >
          <Download size={18} />
          <span>Export</span>
        </button>
      </nav>
    </div>
  );
}
