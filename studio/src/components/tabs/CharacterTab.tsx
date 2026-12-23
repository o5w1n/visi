import { useRef, useState } from "react";
import { ArrowLeft, Copy, Grid3X3, Palette, Pencil, Plus, RotateCcw, Save, Sliders, Sparkles, Trash2, Upload } from "lucide-react";
import type { BodyName, Colours, FeelingName, FigureName, Form, HeadName, Vec } from "visi-react";
import { allowed, figureName } from "@visi-core/parts/figure.ts";
import { DEFAULTS, type Params } from "@visi-core/data.ts";
import {
  BODIES,
  BODY_NAMES,
  FEELING_META,
  FEELING_NAMES,
  FIGURE_NAMES,
  FIGURES,
  GAZE_ANGLES,
  HEAD_NAMES,
  HEADS,
  PARAM_FIELDS,
  defaultFeelingStops,
} from "../../data/catalog.ts";
import type { CharacterProfile, Framing } from "../../types.ts";
import { readJsonFile } from "../../engine/urlHash.ts";
import { ScrubInput } from "../ScrubInput.tsx";
import { Thumbnail } from "../Thumbnail.tsx";

type CharacterTabProps = {
  characters: CharacterProfile[];
  activeCharacter: CharacterProfile;
  activeFeeling: FeelingName;
  activeFraming: Framing;
  activeForm: Form;
  onSelectCharacter: (id: string) => void;
  onUpdateActiveCharacter: (patch: Partial<CharacterProfile>) => void;
  onSaveCharacter: (profile: CharacterProfile, asNew?: boolean) => void;
  onDeleteCharacter: (id: string) => void;
  onImportCharacter: (profile: CharacterProfile) => void;
  onRandomize: () => void;
  onPreviewAngle: (gaze: Vec | null, framing: Framing, form: Form) => void;
  onPreviewFeeling: (feeling: FeelingName) => void;
  onToast: (msg: string) => void;
};

export function CharacterTab({
  characters,
  activeCharacter,
  activeFeeling,
  activeFraming,
  activeForm,
  onSelectCharacter,
  onUpdateActiveCharacter,
  onSaveCharacter,
  onDeleteCharacter,
  onImportCharacter,
  onRandomize,
  onPreviewAngle,
  onPreviewFeeling,
  onToast,
}: CharacterTabProps) {
  const [editing, setEditing] = useState(false);
  const [showCast, setShowCast] = useState(false);
  const [showShaderLook, setShowShaderLook] = useState(false);
  const [colourFeeling, setColourFeeling] = useState<FeelingName>("calm");
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const currentFigure = figureName({ head: activeCharacter.head, body: activeCharacter.body });

  const handleImportFile = async (file: File) => {
    try {
      const data = await readJsonFile<Partial<CharacterProfile>>(file);
      if (!data.head || !data.body || !(HEAD_NAMES as readonly string[]).includes(data.head) || !(BODY_NAMES as readonly string[]).includes(data.body)) {
        onToast("Invalid .visi.json file: missing valid head and body.");
        return;
      }
      const imported: CharacterProfile = {
        id: `custom-${Date.now()}`,
        name: typeof data.name === "string" && data.name.trim() ? data.name.trim() : "Imported Visi",
        head: data.head as HeadName,
        body: data.body as BodyName,
        spikiness: typeof data.spikiness === "number" ? Math.min(1, Math.max(0, data.spikiness)) : 0.3,
        restingMood: data.restingMood ?? "calm",
        colours: data.colours,
        params: data.params,
      };
      onImportCharacter(imported);
      onToast(`Imported "${imported.name}"`);
    } catch {
      onToast("Could not parse JSON file.");
    }
  };

  const updateColours = (patch: Partial<Colours>) => {
    const prev = activeCharacter.colours ?? {};
    const next: Colours = { ...prev, ...patch };
    if (next.turn === 0) delete next.turn;
    if (!next.tint) delete next.tint;
    if (next.feelings && Object.keys(next.feelings).length === 0) delete next.feelings;
    const isEmpty = next.turn === undefined && !next.tint && (!next.feelings || Object.keys(next.feelings).length === 0);
    onUpdateActiveCharacter({ colours: isEmpty ? undefined : next });
  };

  const feelingStops = (activeCharacter.colours?.feelings?.[colourFeeling] as [string, string, string] | undefined) ?? defaultFeelingStops(colourFeeling);

  const setFeelingStop = (index: 0 | 1 | 2, hex: string) => {
    const nextStops: [string, string, string] = [...feelingStops];
    nextStops[index] = hex;
    updateColours({
      feelings: {
        ...(activeCharacter.colours?.feelings ?? {}),
        [colourFeeling]: nextStops,
      },
    });
  };

  const resetFeelingStops = () => {
    const prev = { ...(activeCharacter.colours?.feelings ?? {}) };
    delete prev[colourFeeling];
    updateColours({ feelings: Object.keys(prev).length ? prev : undefined });
  };

  const updateParam = (key: keyof Params, value: number) => {
    const next = { ...(activeCharacter.params ?? {}), [key]: value };
    onUpdateActiveCharacter({ params: next });
  };

  if (editing) {
    return (
      <div className="drawer-stack">
        <div className="card">
          <div className="btn-row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
            <button type="button" className="btn btn-sm" onClick={() => setEditing(false)}>
              <ArrowLeft size={14} />
              Back to studio
            </button>
            <span className="card-meta">
              {currentFigure ? `Figure: ${currentFigure}` : `${activeCharacter.head} + ${activeCharacter.body}`}
            </span>
          </div>

          <label htmlFor="char-name-input" className="section-label" style={{ display: "block", marginTop: 0 }}>
            Character name
          </label>
          <input
            id="char-name-input"
            type="text"
            className="input"
            value={activeCharacter.name}
            onChange={(e) => onUpdateActiveCharacter({ name: e.target.value })}
            placeholder="Name your character"
          />
        </div>

        {/* Silhouette: Figure / Head / Body / Spikes */}
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Silhouette &amp; proportions</h2>
            <span className="card-meta">8 heads × 7 bodies = 56</span>
          </div>

          <div className="section-label" style={{ marginTop: 4 }}>
            Named figures
          </div>
          <div className="chip-grid" style={{ marginBottom: 10 }}>
            {FIGURE_NAMES.map((fig: FigureName) => (
              <button
                key={fig}
                type="button"
                className={`chip ${currentFigure === fig ? "active" : ""}`}
                onClick={() =>
                  onUpdateActiveCharacter({
                    figure: fig,
                    head: FIGURES[fig].head,
                    body: FIGURES[fig].body,
                  })
                }
              >
                {fig}
              </button>
            ))}
          </div>

          <div className="section-label">Head ({HEADS[activeCharacter.head].name})</div>
          <div className="chip-grid" style={{ marginBottom: 10 }}>
            {HEAD_NAMES.map((h) => {
              const ok = allowed(h, activeCharacter.body);
              return (
                <button
                  key={h}
                  type="button"
                  disabled={!ok}
                  className={`chip ${activeCharacter.head === h ? "active" : ""}`}
                  onClick={() => onUpdateActiveCharacter({ head: h, figure: figureName({ head: h, body: activeCharacter.body }) ?? undefined })}
                  title={ok ? `Use ${HEADS[h].name} head` : "Neck of current body is too wide for this head"}
                >
                  {h}
                </button>
              );
            })}
          </div>

          <div className="section-label">Body ({BODIES[activeCharacter.body].name})</div>
          <div className="chip-grid" style={{ marginBottom: 12 }}>
            {BODY_NAMES.map((b) => {
              const ok = allowed(activeCharacter.head, b);
              return (
                <button
                  key={b}
                  type="button"
                  disabled={!ok}
                  className={`chip ${activeCharacter.body === b ? "active" : ""}`}
                  onClick={() => onUpdateActiveCharacter({ body: b, figure: figureName({ head: activeCharacter.head, body: b }) ?? undefined })}
                  title={ok ? `Use ${BODIES[b].name} body` : "Neck is too wide for the current head"}
                >
                  {b}
                </button>
              );
            })}
          </div>

          <div className="scrub-grid">
            <ScrubInput
              id="builder-spikiness"
              label="Spikiness"
              value={activeCharacter.spikiness}
              min={0}
              max={1}
              step={0.02}
              onChange={(v) => onUpdateActiveCharacter({ spikiness: v })}
            />
          </div>

          <div className="section-label">Resting mood</div>
          <select
            className="select"
            value={typeof activeCharacter.restingMood === "string" ? activeCharacter.restingMood : "neutral"}
            onChange={(e) => onUpdateActiveCharacter({ restingMood: e.target.value as FeelingName })}
          >
            {FEELING_NAMES.map((name) => (
              <option key={name} value={name}>
                {FEELING_META[name].label} — {FEELING_META[name].summary}
              </option>
            ))}
          </select>
        </div>

        {/* Colours: turn, tint, per-feeling stops */}
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">
              <Palette size={15} style={{ verticalAlign: "-2px", marginRight: 6 }} />
              Colours
            </h2>
            {activeCharacter.colours && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onUpdateActiveCharacter({ colours: undefined })}
              >
                <RotateCcw size={12} />
                Reset
              </button>
            )}
          </div>
          <p className="card-subtitle">
            Maps directly to <code>createVisi({"{ colours }"})</code>. Feeling stops apply first, then wheel turn, then global tint.
          </p>

          <div className="scrub-grid" style={{ marginBottom: 10 }}>
            <ScrubInput
              id="builder-colour-turn"
              label="Colour wheel"
              value={activeCharacter.colours?.turn ?? 0}
              min={-180}
              max={180}
              step={1}
              precision={0}
              unit="°"
              onChange={(v) => updateColours({ turn: v })}
            />
          </div>

          <div className="switch-row">
            <div className="switch-label">
              <strong>Global tint</strong>
              <span>Blends 35% of every feeling towards a brand colour</span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(activeCharacter.colours?.tint)}
              className="switch"
              onClick={() =>
                updateColours({
                  tint: activeCharacter.colours?.tint ? undefined : "#3b6cff",
                })
              }
            />
          </div>

          {activeCharacter.colours?.tint && (
            <div className="color-row" style={{ marginTop: 6, marginBottom: 10 }}>
              <span style={{ fontSize: 12.5, fontWeight: 600 }}>Tint hex</span>
              <div className="color-input-group">
                <input
                  type="color"
                  className="color-swatch"
                  value={activeCharacter.colours.tint}
                  onChange={(e) => updateColours({ tint: e.target.value })}
                />
                <input
                  type="text"
                  className="color-hex"
                  value={activeCharacter.colours.tint}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (/^#[0-9a-fA-F]{6}$/.test(v)) updateColours({ tint: v });
                  }}
                />
              </div>
            </div>
          )}

          <div className="section-label" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>Custom feeling gradient</span>
            {activeCharacter.colours?.feelings?.[colourFeeling] && (
              <button type="button" className="btn btn-sm" onClick={resetFeelingStops}>
                Reset {colourFeeling}
              </button>
            )}
          </div>
          <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
            <select
              className="select"
              value={colourFeeling}
              onChange={(e) => {
                const next = e.target.value as FeelingName;
                setColourFeeling(next);
                onPreviewFeeling(next);
              }}
            >
              {FEELING_NAMES.map((f) => (
                <option key={f} value={f}>
                  {FEELING_META[f].label}
                  {activeCharacter.colours?.feelings?.[f] ? " (custom)" : ""}
                </option>
              ))}
            </select>
          </div>
          <div className="scrub-grid">
            {(["Crown", "Mid-face", "Body base"] as const).map((stopLabel, idx) => (
              <div key={stopLabel} className="color-row">
                <span style={{ fontSize: 12.5, fontWeight: 600 }}>{stopLabel}</span>
                <div className="color-input-group">
                  <input
                    type="color"
                    className="color-swatch"
                    value={feelingStops[idx]}
                    onChange={(e) => setFeelingStop(idx as 0 | 1 | 2, e.target.value)}
                  />
                  <input
                    type="text"
                    className="color-hex"
                    value={feelingStops[idx]}
                    onChange={(e) => {
                      const v = e.target.value;
                      if (/^#[0-9a-fA-F]{6}$/.test(v)) setFeelingStop(idx as 0 | 1 | 2, v);
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Advanced Shader Look Params */}
        <div className="card">
          <div className="card-header" style={{ marginBottom: showShaderLook ? 8 : 0 }}>
            <button
              type="button"
              style={{
                border: "none",
                background: "transparent",
                padding: 0,
                display: "flex",
                alignItems: "center",
                gap: 6,
                cursor: "pointer",
                fontWeight: 700,
                fontSize: 14.5,
                color: "var(--ink)",
              }}
              onClick={() => setShowShaderLook((s) => !s)}
            >
              <Sliders size={15} />
              Shader look fine-tuning ({showShaderLook ? "hide" : "expand"})
            </button>
            {activeCharacter.params && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onUpdateActiveCharacter({ params: undefined })}
              >
                Defaults
              </button>
            )}
          </div>
          {showShaderLook && (
            <>
              <p className="card-subtitle">
                Live WebGL uniforms from <code>src/core/data.ts</code> for studio exploration and Photo Mode renders.
              </p>
              <div className="scrub-grid">
                {PARAM_FIELDS.map((field) => (
                  <ScrubInput
                    key={field.key}
                    label={field.label}
                    value={activeCharacter.params?.[field.key] ?? DEFAULTS[field.key]}
                    min={field.min}
                    max={field.max}
                    step={field.step}
                    onChange={(v) => updateParam(field.key, v)}
                  />
                ))}
              </div>
            </>
          )}
        </div>

        {/* Sticky Builder Action Footer */}
        <div className="card" style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
          <div className="btn-row">
            {!activeCharacter.builtIn && (
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  onDeleteCharacter(activeCharacter.id);
                  setEditing(false);
                }}
              >
                <Trash2 size={14} />
                Delete
              </button>
            )}
            <button
              type="button"
              className="btn"
              onClick={() => {
                onSaveCharacter(
                  {
                    ...activeCharacter,
                    id: `custom-${Date.now()}`,
                    builtIn: false,
                    name: `${activeCharacter.name} copy`,
                  },
                  true,
                );
                onToast("Duplicated character");
              }}
            >
              <Copy size={14} />
              Duplicate
            </button>
          </div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              onSaveCharacter(activeCharacter, activeCharacter.builtIn);
              setEditing(false);
              onToast(`Saved "${activeCharacter.name}"`);
            }}
          >
            <Save size={14} />
            Save
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="drawer-stack">
      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.visi.json"
        style={{ display: "none" }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImportFile(f);
          e.target.value = "";
        }}
      />

      {/* Character Picker */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Choose a character</h2>
          <span className="card-meta">Double-click to edit · {characters.length}</span>
        </div>

        <div className="char-grid" style={{ marginBottom: 12 }}>
          {characters.map((ch) => {
            const active = ch.id === activeCharacter.id;
            return (
              <button
                key={ch.id}
                type="button"
                className={`char-tile ${active ? "active" : ""}`}
                onClick={() => onSelectCharacter(ch.id)}
                onDoubleClick={() => {
                  onSelectCharacter(ch.id);
                  setEditing(true);
                }}
              >
                <div className="char-tile-thumb">
                  <Thumbnail
                    spec={{
                      head: ch.head,
                      body: ch.body,
                      feeling: ch.restingMood,
                      spikiness: ch.spikiness,
                      colours: ch.colours,
                      params: ch.params,
                      size: 112,
                    }}
                    alt={ch.name}
                  />
                </div>
                <span className="char-tile-name">{ch.name}</span>
                <span className="char-tile-sub">
                  {ch.head}/{ch.body}
                </span>
              </button>
            );
          })}

          <button
            id="add-character-btn"
            type="button"
            className="char-tile char-tile-add"
            onClick={() => {
              const fresh: CharacterProfile = {
                id: `custom-${Date.now()}`,
                name: "Custom Visi",
                head: activeCharacter.head,
                body: activeCharacter.body,
                spikiness: activeCharacter.spikiness,
                restingMood: "warm",
                colours: activeCharacter.colours,
              };
              onSaveCharacter(fresh, true);
              setEditing(true);
            }}
          >
            <Plus size={20} />
            <span className="char-tile-name">New avatar</span>
          </button>
        </div>

        <div className="btn-row">
          <button id="edit-character-btn" type="button" className="btn btn-primary btn-sm" onClick={() => setEditing(true)}>
            <Pencil size={13} />
            Edit
          </button>
          <button type="button" className="btn btn-sm" onClick={() => fileInputRef.current?.click()}>
            <Upload size={13} />
            Import .visi.json
          </button>
          <button type="button" className="btn btn-sm" onClick={onRandomize}>
            <Sparkles size={13} />
            Random
          </button>
          <button
            id="toggle-cast-matrix-btn"
            type="button"
            className={`btn btn-sm ${showCast ? "btn-accent" : ""}`}
            onClick={() => setShowCast((v) => !v)}
          >
            <Grid3X3 size={13} />
            All 56
          </button>
        </div>
      </div>

      {/* Expandable 56-Character Cast Matrix */}
      {showCast && (
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Complete 56-Character Cast</h2>
            <span className="card-meta">8 heads × 7 bodies</span>
          </div>
          <p className="card-subtitle">
            Every valid head + body combination in <code>visi-react</code>. Click any silhouette to morph live.
          </p>
          <div className="cast-matrix-wrap">
            <div className="cast-matrix">
              <div />
              {HEAD_NAMES.map((h) => (
                <div key={h} className="cast-head-label">
                  {h}
                </div>
              ))}
              {BODY_NAMES.map((b) => (
                <div key={b} style={{ display: "contents" }}>
                  <div className="cast-body-label">{b}</div>
                  {HEAD_NAMES.map((h) => {
                    const isSelected = activeCharacter.head === h && activeCharacter.body === b;
                    const fig = figureName({ head: h, body: b });
                    return (
                      <button
                        key={`${h}-${b}`}
                        type="button"
                        className={`cast-cell ${isSelected ? "active" : ""}`}
                        title={fig ? `${fig} (${h} on ${b})` : `${h} on ${b}`}
                        onClick={() =>
                          onUpdateActiveCharacter({
                            head: h,
                            body: b,
                            figure: fig ?? undefined,
                          })
                        }
                      >
                        <Thumbnail
                          spec={{
                            head: h,
                            body: b,
                            feeling: activeFeeling,
                            spikiness: activeCharacter.spikiness,
                            colours: activeCharacter.colours,
                            size: 80,
                          }}
                          alt={`${h} on ${b}`}
                        />
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Character Sheet (Angles, Framing, Ball, and 11 Feelings) */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Character Sheet</h2>
          <span className="card-meta">Click any frame to apply</span>
        </div>
        <p className="card-subtitle">
          The dashed square shows the avatar&apos;s view frame. Inspect gaze turns, close face crop, working ball, and all 11 feelings.
        </p>

        <div className="section-label" style={{ marginTop: 4 }}>
          Turns, framing &amp; form
        </div>
        <div className="sheet-grid-4">
          {GAZE_ANGLES.slice(0, 7).map((angle) => (
            <button
              key={angle.label}
              type="button"
              className="sheet-cell"
              onClick={() => onPreviewAngle({ x: angle.x, y: angle.y }, "bust", "figure")}
            >
              <div className="sheet-frame dashed">
                <Thumbnail
                  spec={{
                    head: activeCharacter.head,
                    body: activeCharacter.body,
                    feeling: activeFeeling,
                    spikiness: activeCharacter.spikiness,
                    target: { x: angle.x, y: angle.y },
                    colours: activeCharacter.colours,
                    params: activeCharacter.params,
                    size: 112,
                  }}
                  alt={angle.label}
                />
              </div>
              <span className="sheet-caption">{angle.label}</span>
            </button>
          ))}
          <button
            type="button"
            className={`sheet-cell ${activeFraming === "face" && activeForm === "figure" ? "active" : ""}`}
            onClick={() => onPreviewAngle(null, "face", "figure")}
          >
            <div className="sheet-frame dashed">
              <Thumbnail
                spec={{
                  head: activeCharacter.head,
                  body: activeCharacter.body,
                  feeling: activeFeeling,
                  spikiness: activeCharacter.spikiness,
                  framing: "face",
                  colours: activeCharacter.colours,
                  params: activeCharacter.params,
                  size: 112,
                }}
                alt="Face framing"
              />
            </div>
            <span className="sheet-caption">Face crop</span>
          </button>
          <button
            type="button"
            className={`sheet-cell ${activeForm === "ball" ? "active" : ""}`}
            onClick={() => onPreviewAngle(null, "bust", "ball")}
          >
            <div className="sheet-frame dashed">
              <Thumbnail
                spec={{
                  head: activeCharacter.head,
                  body: activeCharacter.body,
                  feeling: activeFeeling,
                  spikiness: activeCharacter.spikiness,
                  form: "ball",
                  colours: activeCharacter.colours,
                  params: activeCharacter.params,
                  size: 112,
                }}
                alt="Working ball form"
              />
            </div>
            <span className="sheet-caption">Ball form</span>
          </button>
        </div>

        <div className="section-label">All 11 feelings</div>
        <div className="sheet-grid-5">
          {FEELING_NAMES.map((name) => (
            <button
              key={name}
              type="button"
              className={`sheet-cell ${activeFeeling === name ? "active" : ""}`}
              onClick={() => onPreviewFeeling(name)}
            >
              <div className="sheet-frame">
                <Thumbnail
                  spec={{
                    head: activeCharacter.head,
                    body: activeCharacter.body,
                    feeling: name,
                    spikiness: activeCharacter.spikiness,
                    colours: activeCharacter.colours,
                    params: activeCharacter.params,
                    size: 96,
                  }}
                  alt={name}
                />
              </div>
              <span className="sheet-caption">{name}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
