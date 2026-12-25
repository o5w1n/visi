import { useEffect, useRef, useState, type RefObject } from "react";
import { Bot, Download, Mic, MicOff, Play, Plus, Radio, Sparkles, Trash2, Upload, Volume2, Zap } from "lucide-react";
import {
  expressTool,
  type AccentName,
  type AccentSettings,
  type Activity,
  type Form,
  type VisiStore,
} from "visi-react";
import { ACCENT_META, ACCENT_NAMES, ACTIVITY_META, ACTIVITY_NAMES } from "../../data/catalog.ts";
import type { NamedPreset } from "../../types.ts";
import { parsePresetFile } from "../../engine/schema.ts";
import { downloadJson, readJsonFile } from "../../engine/urlHash.ts";
import { ScrubInput } from "../ScrubInput.tsx";

export type VoiceMode = "auto" | "manual" | "synth" | "mic";

type ActionsTabProps = {
  visi: VisiStore;
  activity: Activity;
  form: Form;
  ballWhileWorking: boolean;
  voiceMode: VoiceMode;
  /** The level set by hand in manual mode. */
  voiceLevel: number;
  /** The level sent on the latest frame, whatever its source. */
  voiceNow: RefObject<number>;
  presets: NamedPreset[];
  onSetActivity: (act: Activity) => void;
  onBallWhileWorkingChange: (v: boolean) => void;
  onFormChange: (form: Form) => void;
  onVoiceModeChange: (mode: VoiceMode) => void;
  onVoiceLevelChange: (level: number) => void;
  onTriggerAccent: (kind?: AccentName, settings?: AccentSettings, autoSwitch?: boolean) => void;
  onLoadPreset: (preset: NamedPreset) => void;
  onSaveCurrentPreset: (name: string) => void;
  onDeletePreset: (id: string) => void;
  onImportPreset: (preset: NamedPreset) => void;
  onToast: (msg: string) => void;
};

const AGENT_EXAMPLES = [
  {
    label: "Curious + tilt",
    json: JSON.stringify({ pleasure: 0.85, arousal: 0.65, dominance: -0.5, gesture: "tilt" }, null, 2),
  },
  {
    label: "Delighted (3s)",
    json: JSON.stringify({ pleasure: 1, arousal: 0.9, dominance: 0.8, hold: 3, gesture: "up-nod" }, null, 2),
  },
  {
    label: "Empathetic nod",
    json: JSON.stringify({ pleasure: 0.5, arousal: -0.1, dominance: 0.2, gesture: "soft-nod" }, null, 2),
  },
  {
    label: "Startled burst",
    json: JSON.stringify({ pleasure: -0.9, arousal: 1, dominance: -0.8, hold: 2.5, gesture: "take" }, null, 2),
  },
];

/** Moves once a frame, so it writes to the DOM itself and leaves the rest of the studio alone. */
function VoiceMeter({ level }: { level: RefObject<number> }) {
  const fill = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      if (fill.current) fill.current.style.width = `${Math.round(level.current * 100)}%`;
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [level]);

  return (
    <div className="voice-meter" aria-hidden="true">
      <div ref={fill} className="voice-meter-fill" />
    </div>
  );
}

const VOICE_LABEL: Record<VoiceMode, string> = {
  auto: "Built-in rhythm",
  manual: "Set by hand",
  synth: "Simulated speech",
  mic: "Listening to your mic",
};

export function ActionsTab({
  visi,
  activity,
  form,
  ballWhileWorking,
  voiceMode,
  voiceLevel,
  voiceNow,
  presets,
  onSetActivity,
  onBallWhileWorkingChange,
  onFormChange,
  onVoiceModeChange,
  onVoiceLevelChange,
  onTriggerAccent,
  onLoadPreset,
  onSaveCurrentPreset,
  onDeletePreset,
  onImportPreset,
  onToast,
}: ActionsTabProps) {
  const [autoSwitchAccent, setAutoSwitchAccent] = useState(true);
  const [accentSize, setAccentSize] = useState(1.1);
  const [accentSpeed, setAccentSpeed] = useState(1.0);
  const [accentSide, setAccentSide] = useState<"auto" | "left" | "right">("auto");
  const [accentLead, setAccentLead] = useState(0);

  const [newPresetName, setNewPresetName] = useState("");
  const [toolInput, setToolInput] = useState(AGENT_EXAMPLES[0].json);
  const [toolOutput, setToolOutput] = useState<string | null>(null);
  const [showSchema, setShowSchema] = useState(false);

  const presetFileRef = useRef<HTMLInputElement | null>(null);

  const currentAccentSettings = (): AccentSettings => {
    const settings: AccentSettings = {};
    if (Math.abs(accentSize - 1) > 0.01) settings.size = accentSize;
    if (Math.abs(accentSpeed - 1) > 0.01) settings.speed = accentSpeed;
    if (accentSide !== "auto") settings.side = accentSide;
    if (accentLead > 0.01) settings.lead = accentLead;
    return settings;
  };

  const runAgentTool = () => {
    const tool = expressTool(visi);
    const result = tool.run(toolInput);
    setToolOutput(result);
  };

  const handleImportPreset = async (file: File) => {
    const item = parsePresetFile(await readJsonFile(file), file.name.replace(/(\.preset)?\.json$/i, ""));
    if (!item) {
      onToast("That file is not a valid preset.");
      return;
    }
    onImportPreset(item);
    onToast(`Imported preset "${item.name}"`);
  };

  const tool = expressTool(visi);

  return (
    <div className="drawer-stack">
      <input
        ref={presetFileRef}
        type="file"
        accept=".json"
        style={{ display: "none" }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImportPreset(f);
          e.target.value = "";
        }}
      />

      {/* Activities Card */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Activities (agent state)</h2>
          <span className="card-meta">{activity}</span>
        </div>
        <p className="card-subtitle">
          Activities layer independently over feelings — an avatar can be <strong>thinking</strong> and <strong>curious</strong> at the same time.
        </p>

        <div className="activity-grid">
          {ACTIVITY_NAMES.map((act) => {
            const active = activity === act;
            return (
              <button
                key={act}
                id={`activity-btn-${act}`}
                type="button"
                className={`chip ${active ? "active" : ""}`}
                aria-pressed={active}
                style={{
                  justifyContent: "space-between",
                  padding: "9px 11px",
                  flexDirection: "column",
                  alignItems: "flex-start",
                  gap: 2,
                }}
                onClick={() => onSetActivity(act)}
              >
                <span style={{ fontSize: 13 }}>{ACTIVITY_META[act].label}</span>
                <span style={{ fontSize: 10.5, opacity: active ? 0.8 : 0.65, fontWeight: 500, textAlign: "left" }}>
                  {ACTIVITY_META[act].summary}
                </span>
              </button>
            );
          })}
        </div>

        <div className="switch-row">
          <div className="switch-label">
            <strong>Ball while working (ballWhileWorking)</strong>
            <span>Gathers into the spiky ball after 0.6 s of working</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={ballWhileWorking}
            className="switch"
            onClick={() => onBallWhileWorkingChange(!ballWhileWorking)}
          />
        </div>

        <div className="btn-row" style={{ marginTop: 8 }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => onFormChange(form === "ball" ? "figure" : "ball")}
          >
            Switch form to {form === "ball" ? "figure" : "ball"}
          </button>
        </div>
      </div>

      {/* Speech & Voice Volume Driver */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Volume2 size={15} style={{ verticalAlign: "-2px", marginRight: 6 }} />
            Speech &amp; voice volume
          </h2>
          <span className="card-meta">{VOICE_LABEL[voiceMode]}</span>
        </div>
        <p className="card-subtitle">
          Drives <code>visi.voice(level)</code> while speaking so spikes and head beats move with audio loudness.
        </p>

        <div className="segmented full" style={{ marginBottom: 10 }}>
          <button
            type="button"
            className={`segmented-btn ${voiceMode === "auto" ? "active" : ""}`}
            aria-pressed={voiceMode === "auto"}
            onClick={() => onVoiceModeChange("auto")}
          >
            Auto
          </button>
          <button
            type="button"
            className={`segmented-btn ${voiceMode === "manual" ? "active" : ""}`}
            aria-pressed={voiceMode === "manual"}
            onClick={() => {
              if (activity !== "speaking") onSetActivity("speaking");
              onVoiceModeChange("manual");
            }}
          >
            Manual
          </button>
          <button
            type="button"
            className={`segmented-btn ${voiceMode === "synth" ? "active" : ""}`}
            aria-pressed={voiceMode === "synth"}
            onClick={() => {
              if (activity !== "speaking") onSetActivity("speaking");
              onVoiceModeChange("synth");
            }}
          >
            <Radio size={13} />
            Synth
          </button>
          <button
            type="button"
            className={`segmented-btn ${voiceMode === "mic" ? "active" : ""}`}
            aria-pressed={voiceMode === "mic"}
            onClick={() => {
              if (activity !== "speaking") onSetActivity("speaking");
              onVoiceModeChange(voiceMode === "mic" ? "auto" : "mic");
            }}
          >
            {voiceMode === "mic" ? <MicOff size={13} /> : <Mic size={13} />}
            Mic
          </button>
        </div>

        {voiceMode !== "auto" && <VoiceMeter level={voiceNow} />}

        {voiceMode === "manual" && (
          <ScrubInput
            id="voice-level-input"
            label="Voice level"
            value={voiceLevel}
            min={0}
            max={1}
            step={0.02}
            onChange={onVoiceLevelChange}
          />
        )}
      </div>

      {/* Accents / Gestures Card */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Zap size={15} style={{ verticalAlign: "-2px", marginRight: 6 }} />
            Accents &amp; gestures (15)
          </h2>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => onTriggerAccent(undefined, currentAccentSettings(), autoSwitchAccent)}
          >
            <Sparkles size={12} />
            Random accent()
          </button>
        </div>

        <div className="switch-row" style={{ marginBottom: 8 }}>
          <div className="switch-label">
            <strong>Auto-switch to speaking / listening</strong>
            <span>Automatically enters an accent-ready activity when clicking a gesture</span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoSwitchAccent}
            className="switch"
            onClick={() => setAutoSwitchAccent((v) => !v)}
          />
        </div>

        <div className="chip-grid" style={{ marginBottom: 12 }}>
          {ACCENT_NAMES.map((name) => {
            const meta = ACCENT_META[name];
            const disabled =
              !autoSwitchAccent &&
              (form !== "figure" || (activity !== "speaking" && !(activity === "listening" && meta.listening)));
            return (
              <button
                key={name}
                id={`accent-btn-${name}`}
                type="button"
                disabled={disabled}
                className={`chip ${meta.listening ? "accent-listening" : ""}`}
                title={`${meta.summary}${meta.listening ? " (also works while listening)" : " (speaking only)"}`}
                onClick={() => onTriggerAccent(name, currentAccentSettings(), autoSwitchAccent)}
              >
                {name}
              </button>
            );
          })}
        </div>

        <div className="section-label">Accent settings</div>
        <div className="scrub-grid" style={{ marginBottom: 8 }}>
          <ScrubInput label="Size" value={accentSize} min={0} max={3} step={0.1} onChange={setAccentSize} />
          <ScrubInput label="Speed" value={accentSpeed} min={0.25} max={4} step={0.05} onChange={setAccentSpeed} />
          <ScrubInput label="Lead wind-up" value={accentLead} min={0} max={2} step={0.05} unit="s" onChange={setAccentLead} />
        </div>
        <div className="segmented full">
          {(["auto", "left", "right"] as const).map((side) => (
            <button
              key={side}
              type="button"
              className={`segmented-btn ${accentSide === side ? "active" : ""}`}
              aria-pressed={accentSide === side}
              onClick={() => setAccentSide(side)}
            >
              Side: {side}
            </button>
          ))}
        </div>
      </div>

      {/* Presets Manager */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Presets (visi.load)</h2>
          <button type="button" className="btn btn-sm" onClick={() => presetFileRef.current?.click()}>
            <Upload size={12} />
            Import
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 12 }}>
          {presets.map((item) => (
            <div
              key={item.id}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8,
                padding: "8px 10px",
                borderRadius: 10,
                background: "var(--card-subtle)",
                border: "1px solid var(--border)",
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 650, color: "var(--ink)" }}>{item.name}</div>
                <div style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>
                  {item.description ??
                    [
                      item.preset.feeling && typeof item.preset.feeling === "string" ? item.preset.feeling : null,
                      item.preset.activity,
                      item.preset.spikiness !== undefined ? `spikes ${item.preset.spikiness}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                </div>
              </div>
              <div className="btn-row" style={{ flexShrink: 0 }}>
                <button type="button" className="btn btn-sm btn-primary" onClick={() => onLoadPreset(item)}>
                  <Play size={11} />
                  Load
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  title="Download preset JSON"
                  onClick={() => downloadJson(`${item.name.toLowerCase().replace(/\s+/g, "-")}.preset.json`, item)}
                >
                  <Download size={12} />
                </button>
                {!item.builtIn && (
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    title="Delete preset"
                    onClick={() => onDeletePreset(item.id)}
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", gap: 8 }}>
          <input
            type="text"
            className="input"
            placeholder="Save current state as preset..."
            value={newPresetName}
            onChange={(e) => setNewPresetName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && newPresetName.trim()) {
                onSaveCurrentPreset(newPresetName.trim());
                setNewPresetName("");
              }
            }}
          />
          <button
            type="button"
            className="btn btn-accent"
            disabled={!newPresetName.trim()}
            onClick={() => {
              onSaveCurrentPreset(newPresetName.trim());
              setNewPresetName("");
            }}
          >
            <Plus size={14} />
            Save
          </button>
        </div>
      </div>

      {/* Interactive AI Agent expressTool Simulator */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Bot size={15} style={{ verticalAlign: "-2px", marginRight: 6 }} />
            AI Agent <code>expressTool</code> Simulator
          </h2>
          <button type="button" className="btn btn-sm" onClick={() => setShowSchema((s) => !s)}>
            {showSchema ? "Hide schema" : "View schema"}
          </button>
        </div>
        <p className="card-subtitle">
          Test live LLM tool calls against <code>expressTool(visi).run(input)</code>. Safe by design — never throws and returns model feedback.
        </p>

        <div className="chip-grid" style={{ marginBottom: 8 }}>
          {AGENT_EXAMPLES.map((ex) => (
            <button key={ex.label} type="button" className="chip" onClick={() => setToolInput(ex.json)}>
              {ex.label}
            </button>
          ))}
        </div>

        <textarea
          id="agent-tool-input"
          className="textarea"
          rows={5}
          value={toolInput}
          onChange={(e) => setToolInput(e.target.value)}
        />

        <div className="btn-row" style={{ marginTop: 8, marginBottom: toolOutput ? 10 : 0 }}>
          <button id="run-express-tool-btn" type="button" className="btn btn-primary" onClick={runAgentTool}>
            <Play size={13} />
            Run express.run(input)
          </button>
        </div>

        {toolOutput && (
          <div className="tool-result-box" role="status">
            <strong>Tool result →</strong> {toolOutput}
          </div>
        )}

        {showSchema && (
          <pre className="code-block" style={{ maxHeight: 240, overflowY: "auto" }}>
            {JSON.stringify({ name: tool.name, description: tool.description, schema: tool.schema }, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}
