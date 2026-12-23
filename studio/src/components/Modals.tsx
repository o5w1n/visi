import { useState } from "react";
import { Github, X } from "lucide-react";
import { ACCENT_NAMES, ACTIVITY_NAMES, BODY_NAMES, FEELING_NAMES, FIGURE_NAMES, HEAD_NAMES } from "../data/catalog.ts";
import type { TabId } from "../types.ts";

const PIPELINE: { id: TabId; title: string; summary: string; details: string }[] = [
  {
    id: "character",
    title: "1. Character",
    summary: "Pick one of 7 figures or combine any of 8 heads × 7 bodies (56 silhouettes).",
    details:
      "Customize spikiness, resting mood, global colour wheel turn, brand tint, per-feeling colour gradients, and shader uniforms. Inspect the full Character Sheet across turns, close face crop, working ball, and all 11 feelings.",
  },
  {
    id: "gaze",
    title: "2. Gaze",
    summary: "Control where the eyes, head, and shoulders look.",
    details:
      "Drag directly on the stage or 2D pad for exact { x, y } targets, toggle pointer tracking, or turn on interactive DOM target buttons to watch <Visi target={ref} /> lead with its eyes before the head and shoulders follow.",
  },
  {
    id: "feelings",
    title: "3. Feelings",
    summary: "11 designed feelings + continuous Pleasure / Arousal / Dominance blending.",
    details:
      "Trigger named feelings with custom ease duration (over), auto-return hold timer, and settleMotion. Explore the 3-axis PAD emotional cube, verify 40px/24px legibility, and inspect morph strips between any two feelings.",
  },
  {
    id: "actions",
    title: "4. Actions",
    summary: "Drive activities, voice loudness, 15 accents, presets, and the LLM expressTool.",
    details:
      "Layer listening, thinking, speaking, or working (which gathers into the spiky ball) over any feeling. Test live voice volume or microphone input, fire all 15 speech/listening accents, load presets, and test raw JSON calls against expressTool(visi).",
  },
  {
    id: "timeline",
    title: "5. Clips",
    summary: "Choreograph multi-track sequences with keyframes.",
    details:
      "Compose, loop, scrub, and export multi-track choreography across Feeling, Activity, Accent, Form, Spikiness, and Gaze. Share drafts directly via URL hash (#visi=...) or preview them as an 8-frame strip.",
  },
  {
    id: "export",
    title: "6. Export",
    summary: "Take your avatar straight into React, Next.js, or an AI agent.",
    details:
      "Download .visi.json or studio libraries, inspect live visi.state JSON, copy ready-to-paste code or AI integration prompts, or open Photo Mode to capture transparent PNG/WebP stills up to 2048px and 3s animated WebM clips.",
  },
];

export function HelpModal({ activeTab, onSelectTab, onClose }: { activeTab: TabId; onSelectTab: (t: TabId) => void; onClose: () => void }) {
  const [step, setStep] = useState<TabId>(activeTab);
  const current = PIPELINE.find((p) => p.id === step) ?? PIPELINE[0];

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="What is Visi Avatar Studio?" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>How Visi Avatar Studio works</h2>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>
        <div className="modal-body">
          <div className="pipeline-steps">
            {PIPELINE.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`chip ${step === item.id ? "active" : ""}`}
                onClick={() => setStep(item.id)}
              >
                {item.title}
              </button>
            ))}
          </div>

          <h3 style={{ margin: "6px 0", color: "var(--ink)", fontSize: 16 }}>{current.title}</h3>
          <p style={{ margin: "0 0 8px", fontWeight: 600, color: "var(--ink)" }}>{current.summary}</p>
          <p style={{ margin: "0 0 16px" }}>{current.details}</p>

          <div className="btn-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                onSelectTab(current.id);
                onClose();
              }}
            >
              Open {current.title.split(". ")[1]} tab
            </button>
            <button type="button" className="btn" onClick={onClose}>
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DocsModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="visi-react API Reference" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>visi-react · Repository &amp; API Reference</h2>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>
        <div className="modal-body">
          <p style={{ marginTop: 0 }}>
            <strong>visi</strong> (<code>visi-react</code> v0.2.0) is a live WebGL React avatar for AI agents with real-time feelings,
            activities, gaze tracking, speech accents, and an LLM tool helper.
          </p>

          <div className="btn-row" style={{ marginBottom: 14 }}>
            <a
              href="https://github.com/o5w1n/visi"
              target="_blank"
              rel="noreferrer"
              className="btn btn-primary btn-sm"
              style={{ textDecoration: "none" }}
            >
              <Github size={13} />
              View o5w1n/visi on GitHub
            </a>
          </div>

          <h3 style={{ margin: "12px 0 6px", color: "var(--ink)", fontSize: 14 }}>Package exports (10 values)</h3>
          <pre className="code-block">{`Visi, useVisi, createVisi, expressTool,
FEELING_NAMES (${FEELING_NAMES.length}), ACTIVITY_NAMES (${ACTIVITY_NAMES.length}), ACCENT_NAMES (${ACCENT_NAMES.length}),
FIGURE_NAMES (${FIGURE_NAMES.length}), HEAD_NAMES (${HEAD_NAMES.length}), BODY_NAMES (${BODY_NAMES.length})`}</pre>

          <h3 style={{ margin: "12px 0 6px", color: "var(--ink)", fontSize: 14 }}>Store methods</h3>
          <ul style={{ margin: "0 0 12px", paddingLeft: 18 }}>
            <li><code>visi.feel(feeling | pad | null, &#123; over, hold, settleMotion &#125;)</code> — ease into any feeling or PAD point</li>
            <li><code>visi.setRestingMood(mood)</code> — baseline feeling returned to when held feelings expire</li>
            <li><code>visi.idle() / listen() / think() / speak() / work()</code> — independent activity layers</li>
            <li><code>visi.accent(kind?, &#123; size, speed, side, lead &#125;)</code> — 15 speaking gestures, 4 listening gestures</li>
            <li><code>visi.voice(0..1 | null)</code> — real-time speaking loudness modulation</li>
            <li><code>visi.form(&apos;figure&apos; | &apos;ball&apos;)</code> — manual morph between figure and spiky ball</li>
            <li><code>visi.character(&#123; figure, head, body &#125;)</code> &amp; <code>visi.setSpikiness(0..1)</code></li>
            <li><code>visi.load(presetName | presetObject | visiState)</code> — atomic multi-field update</li>
          </ul>

          <h3 style={{ margin: "12px 0 6px", color: "var(--ink)", fontSize: 14 }}>&lt;Visi /&gt; Props</h3>
          <p style={{ margin: 0 }}>
            <code>visi</code>, <code>target</code> (React Ref or <code>&#123; x, y &#125;</code>), <code>framing</code> (<code>&quot;bust&quot; | &quot;face&quot;</code>), <code>still</code>, <code>className</code>, <code>style</code>, <code>label</code>.
          </p>
        </div>
      </div>
    </div>
  );
}

const SHORTCUTS: [string, string][] = [
  ["Space", "Play / pause clip"],
  ["← / →", "Step 0.1 s back / forward"],
  ["Shift + ← / →", "Step 1.0 s back / forward"],
  [", / .", "Previous / next keyframe"],
  ["Home / End", "Jump to start / end"],
  ["L", "Toggle loop"],
  ["K", "Add keyframe at playhead"],
  ["Delete", "Delete selected keyframe"],
  ["Ctrl+Z / Ctrl+Shift+Z", "Undo / redo clip edit"],
  ["?", "Show shortcuts help"],
];

export function ShortcutsModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Timeline keyboard shortcuts" onClick={onClose}>
      <div className="modal-panel" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>Timeline keyboard shortcuts</h2>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close">
            <X size={15} />
          </button>
        </div>
        <div className="modal-body">
          <div className="shortcut-list">
            {SHORTCUTS.map(([keys, desc]) => (
              <div key={keys} className="shortcut-item">
                <span>{desc}</span>
                <kbd>{keys}</kbd>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
