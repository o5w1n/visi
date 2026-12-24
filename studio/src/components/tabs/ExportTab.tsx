import { useRef, useState } from "react";
import { BookOpen, Camera, Check, Copy, Download, Github, Link2, Sparkles, Upload } from "lucide-react";
import type { Activity, FeelingName, Form, Pad, Vec, VisiState } from "visi-react";
import type { CharacterProfile, ChoreographyClip, Framing, NamedPreset } from "../../types.ts";
import {
  generateAgentToolSnippet,
  generateAiInstructions,
  generateNextJsSnippet,
  generateReactSnippet,
} from "../../engine/codegen.ts";
import { LIBRARY_VERSION } from "../../data/catalog.ts";
import { parseLibrary, type Library } from "../../engine/schema.ts";
import { copyToClipboard, downloadJson, readJsonFile } from "../../engine/urlHash.ts";

type ExportTabProps = {
  character: CharacterProfile;
  characters: CharacterProfile[];
  presets: NamedPreset[];
  clips: ChoreographyClip[];
  liveState: VisiState;
  feeling: FeelingName | Pad | null;
  activity: Activity;
  form: Form;
  framing: Framing;
  followPointer: boolean;
  ballWhileWorking: boolean;
  gaze: Vec | null;
  still: boolean;
  onCopyShareUrl: () => void;
  onLoadStateJson: (jsonText: string) => void;
  onImportLibrary: (library: Library) => void;
  onOpenPhotoMode: () => void;
  onOpenDocs: () => void;
  onToast: (msg: string) => void;
};

export function ExportTab({
  character,
  characters,
  presets,
  clips,
  liveState,
  feeling,
  activity,
  form,
  framing,
  followPointer,
  ballWhileWorking,
  gaze,
  still,
  onCopyShareUrl,
  onLoadStateJson,
  onImportLibrary,
  onOpenPhotoMode,
  onOpenDocs,
  onToast,
}: ExportTabProps) {
  const [framework, setFramework] = useState<"react" | "nextjs" | "agent">("react");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copiedTimer = useRef(0);
  const [showStateEditor, setShowStateEditor] = useState(false);
  const [stateDraft, setStateDraft] = useState("");
  const libraryFileRef = useRef<HTMLInputElement | null>(null);

  const slug = character.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "visi";

  const codegenInput = {
    character,
    feeling,
    activity,
    form,
    framing,
    followPointer,
    ballWhileWorking,
    gaze,
    still,
    presets,
  };

  const snippet =
    framework === "react"
      ? generateReactSnippet(codegenInput)
      : framework === "nextjs"
        ? generateNextJsSnippet(codegenInput)
        : generateAgentToolSnippet(codegenInput);

  const copyText = async (id: string, text: string, label: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedId(id);
      onToast(`Copied ${label}`);
      clearTimeout(copiedTimer.current);
      copiedTimer.current = window.setTimeout(() => setCopiedId(null), 2000);
    } else {
      onToast("Clipboard permission unavailable.");
    }
  };

  const customChars = characters.filter((c) => !c.builtIn);
  const customPresets = presets.filter((p) => !p.builtIn);
  const customClips = clips.filter((c) => !c.builtIn);

  const importLibrary = async (file: File) => {
    const library = parseLibrary(await readJsonFile(file));
    if (library) onImportLibrary(library);
    else onToast("That file is not a studio library.");
  };

  return (
    <div className="drawer-stack">
      <input
        ref={libraryFileRef}
        type="file"
        accept=".json"
        style={{ display: "none" }}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) importLibrary(file);
          e.target.value = "";
        }}
      />

      {/* Character Export Card */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Character</h2>
          <span className="card-meta">{character.head} / {character.body}</span>
        </div>
        <p className="card-subtitle">
          Exports the silhouette, colours, resting mood, spikiness, and shader look settings as JSON — or copy a live URL hash link.
        </p>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <button
            id="download-character-json-btn"
            type="button"
            className="btn btn-primary btn-block"
            onClick={() => {
              downloadJson(`${slug}.visi.json`, {
                name: character.name,
                figure: character.figure,
                head: character.head,
                body: character.body,
                spikiness: character.spikiness,
                restingMood: character.restingMood,
                colours: character.colours,
                params: character.params,
              });
              onToast(`Downloaded ${slug}.visi.json`);
            }}
          >
            <Download size={15} />
            Download {slug}.visi.json
          </button>
          <button type="button" className="btn btn-block" onClick={onCopyShareUrl}>
            <Link2 size={15} />
            Copy shareable studio link (#visi=...)
          </button>
        </div>
      </div>

      {/* Studio Library & Live State JSON */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Library &amp; live state</h2>
          <span className="card-meta">
            {customChars.length} chars · {customPresets.length} presets · {customClips.length} clips
          </span>
        </div>
        <p className="card-subtitle">
          Bundle all studio creations into one portable JSON archive, or inspect &amp; restore <code>visi.state</code> directly.
        </p>

        <div className="btn-row" style={{ marginBottom: 10 }}>
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => {
              downloadJson("visi-studio-library.json", {
                version: 1,
                characters: customChars,
                presets: customPresets,
                clips: customClips,
              });
              onToast("Downloaded visi-studio-library.json");
            }}
          >
            <Download size={13} />
            Download library
          </button>
          <button type="button" className="btn btn-sm" onClick={() => libraryFileRef.current?.click()}>
            <Upload size={13} />
            Import library
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => copyText("state-json", JSON.stringify(liveState, null, 2), "visi.state JSON")}
          >
            {copiedId === "state-json" ? <Check size={13} /> : <Copy size={13} />}
            Copy visi.state
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              setStateDraft(JSON.stringify(liveState, null, 2));
              setShowStateEditor((s) => !s);
            }}
          >
            <Upload size={13} />
            {showStateEditor ? "Hide JSON" : "Inspect / Load"}
          </button>
        </div>

        {showStateEditor && (
          <div>
            <textarea
              className="textarea"
              rows={8}
              value={stateDraft}
              onChange={(e) => setStateDraft(e.target.value)}
            />
            <div className="btn-row" style={{ marginTop: 8 }}>
              <button
                type="button"
                className="btn btn-sm btn-accent"
                onClick={() => onLoadStateJson(stateDraft)}
              >
                Apply via visi.load(state)
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Integration Code Generator Card */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Integration</h2>
          <span className="card-meta">visi-react v{LIBRARY_VERSION}</span>
        </div>

        <div className="segmented full" style={{ marginBottom: 10 }}>
          <button
            id="export-tab-react"
            type="button"
            className={`segmented-btn ${framework === "react" ? "active" : ""}`}
            aria-pressed={framework === "react"}
            onClick={() => setFramework("react")}
          >
            React
          </button>
          <button
            id="export-tab-nextjs"
            type="button"
            className={`segmented-btn ${framework === "nextjs" ? "active" : ""}`}
            aria-pressed={framework === "nextjs"}
            onClick={() => setFramework("nextjs")}
          >
            Next.js
          </button>
          <button
            id="export-tab-agent"
            type="button"
            className={`segmented-btn ${framework === "agent" ? "active" : ""}`}
            aria-pressed={framework === "agent"}
            onClick={() => setFramework("agent")}
          >
            Agent Tool
          </button>
        </div>

        <div className="code-block" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px" }}>
          <span>npm install visi-react</span>
          <button
            type="button"
            className="btn btn-sm"
            style={{ height: 24, padding: "0 8px", fontSize: 11 }}
            onClick={() => copyText("install", "npm install visi-react", "install command")}
          >
            {copiedId === "install" ? <Check size={12} /> : <Copy size={12} />}
            {copiedId === "install" ? "Copied" : "Copy"}
          </button>
        </div>

        <pre className="code-block">{snippet}</pre>

        {character.params && Object.keys(character.params).length > 0 && (
          <p className="card-subtitle">
            Shader look settings only show in the studio and Photo Mode. <code>visi-react</code> has no prop for them, so this
            code draws the avatar without them.
          </p>
        )}

        <div className="btn-row">
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => copyText("snippet", snippet, `${framework} snippet`)}
          >
            {copiedId === "snippet" ? <Check size={13} /> : <Copy size={13} />}
            {copiedId === "snippet" ? "Copied" : "Copy code"}
          </button>
          <button
            id="copy-ai-instructions-btn"
            type="button"
            className="btn btn-sm"
            onClick={() => copyText("ai", generateAiInstructions(codegenInput), "instructions for AI")}
          >
            <Sparkles size={13} />
            {copiedId === "ai" ? "Copied" : "Copy instructions for AI"}
          </button>
          <button type="button" className="btn btn-sm" onClick={onOpenDocs}>
            <BookOpen size={13} />
            Full API guide
          </button>
        </div>
      </div>

      {/* Picture & Video Capture Card */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">Picture &amp; video</h2>
          <span className="card-meta">PNG · WebP · WebM</span>
        </div>
        <p className="card-subtitle">
          Frame your avatar with custom backgrounds, rounded corners, and exact gaze in Photo Mode — export up to 2048 px or record a live WebM loop.
        </p>
        <button type="button" className="btn btn-primary btn-block" onClick={onOpenPhotoMode}>
          <Camera size={15} />
          Open Photo Mode
        </button>
      </div>

      {/* Repository Card */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">About this repository</h2>
        </div>
        <p className="card-subtitle">
          <code>visi-react</code> renders procedural WebGL avatars with 11 feelings, continuous PAD blending, 5 activities, 15 accents, gaze tracking, and an LLM <code>expressTool</code>.
        </p>
        <div className="btn-row">
          <a
            href="https://github.com/o5w1n/visi"
            target="_blank"
            rel="noreferrer"
            className="btn btn-sm"
            style={{ textDecoration: "none" }}
          >
            <Github size={13} />
            o5w1n/visi
          </a>
          <button type="button" className="btn btn-sm" onClick={onOpenDocs}>
            <BookOpen size={13} />
            Explore API reference
          </button>
        </div>
      </div>
    </div>
  );
}
