import type { Activity, Colours, FeelingName, Form, Pad, Preset, Vec, VisiState } from "visi-react";
import { figureName } from "@visi-core/parts/figure.ts";
import { SPIKINESS } from "@visi-core/data.ts";
import { OWN_EYES } from "@visi-core/parts/heads.ts";
import type { CharacterProfile, Framing, NamedPreset } from "../types.ts";

function formatPadOrName(val: FeelingName | Pad): string {
  if (typeof val === "string") return `'${val}'`;
  const r = (n: number) => Number(n.toFixed(2));
  return `{ pleasure: ${r(val.pleasure)}, arousal: ${r(val.arousal)}, dominance: ${r(val.dominance)} }`;
}

function formatColours(colours?: Colours): string | null {
  if (!colours) return null;
  const parts: string[] = [];
  if (colours.turn !== undefined && colours.turn !== 0) parts.push(`    turn: ${Math.round(colours.turn)},`);
  if (colours.tint) parts.push(`    tint: '${colours.tint}',`);
  if (colours.feelings && Object.keys(colours.feelings).length > 0) {
    const entries = Object.entries(colours.feelings)
      .filter(([, stops]) => stops && stops.length >= 2)
      .map(([k, stops]) => `      ${k}: [${stops!.map((hex) => `'${hex}'`).join(", ")}],`);
    if (entries.length > 0) {
      parts.push(`    feelings: {\n${entries.join("\n")}\n    },`);
    }
  }
  if (parts.length === 0) return null;
  return `  colours: {\n${parts.join("\n")}\n  },`;
}

/** `createVisi` takes presets and not whole states. The resting mood stands in for a feeling, so the face looks the same. */
function asPreset(given: Preset | VisiState): Preset {
  if (!("restingMood" in given)) return given;
  const { head, headShape, body, eyes, activity, spikiness, expressiveness } = given;
  const { pleasure, arousal, dominance } = given.feeling ?? given.restingMood;
  const ownEyes = eyes.size === OWN_EYES.size && eyes.spacing === OWN_EYES.spacing && eyes.colour === OWN_EYES.colour;
  return {
    feeling: { pleasure, arousal, dominance },
    activity,
    spikiness,
    head: headShape ? { from: head, ...headShape } : head,
    body,
    ...(!ownEyes && { eyes }),
    ...(expressiveness !== 1 && { expressiveness }),
  };
}

function formatCreateVisiOptions(
  character: CharacterProfile,
  followPointer: boolean,
  ballWhileWorking: boolean,
  presets: NamedPreset[],
): string {
  const lines: string[] = [];
  const fig = figureName({ head: character.head, body: character.body });
  if (fig) {
    lines.push(`  figure: '${fig}',`);
  } else {
    lines.push(`  head: '${character.head}',`);
    lines.push(`  body: '${character.body}',`);
  }

  if (character.restingMood !== "neutral") {
    lines.push(`  restingMood: ${formatPadOrName(character.restingMood)},`);
  }
  if (Math.abs(character.spikiness - SPIKINESS) > 0.005) {
    lines.push(`  spikiness: ${Number(character.spikiness.toFixed(2))},`);
  }
  if (!followPointer) lines.push(`  followPointer: false,`);
  if (!ballWhileWorking) lines.push(`  ballWhileWorking: false,`);

  const colourBlock = formatColours(character.colours);
  if (colourBlock) lines.push(colourBlock);

  const customPresets = presets.filter((p) => !p.builtIn);
  if (customPresets.length > 0) {
    const presetLines = customPresets.map((p) => {
      const key = /^[a-zA-Z_$][\w$]*$/.test(p.name) ? p.name : JSON.stringify(p.name);
      // Working gathers into the ball by itself. Any other ball has to be asked for.
      const ball = "form" in p.preset && p.preset.form === "ball" && p.preset.activity !== "working";
      return `    ${key}: ${JSON.stringify(asPreset(p.preset))},${ball ? " // then visi.form('ball')" : ""}`;
    });
    lines.push(`  presets: {\n${presetLines.join("\n")}\n  },`);
  }

  return `{\n${lines.join("\n")}\n}`;
}

export type CodegenInput = {
  character: CharacterProfile;
  feeling: FeelingName | Pad | null;
  activity: Activity;
  form: Form;
  framing: Framing;
  followPointer: boolean;
  ballWhileWorking: boolean;
  gaze: Vec | null;
  still: boolean;
  presets: NamedPreset[];
};

export function generateReactSnippet(input: CodegenInput): string {
  const opts = formatCreateVisiOptions(input.character, input.followPointer, input.ballWhileWorking, input.presets);
  const visiProps: string[] = ["visi={visi}"];
  if (input.framing === "face") visiProps.push('framing="face"');
  if (input.still) visiProps.push("still");
  if (input.gaze) {
    visiProps.push(`target={{ x: ${Number(input.gaze.x.toFixed(2))}, y: ${Number(input.gaze.y.toFixed(2))} }}`);
  }

  const initCalls: string[] = [];
  if (input.feeling) initCalls.push(`    store.feel(${formatPadOrName(input.feeling)})`);
  if (input.activity !== "idle") {
    const method =
      input.activity === "listening"
        ? "listen"
        : input.activity === "thinking"
          ? "think"
          : input.activity === "speaking"
            ? "speak"
            : "work";
    initCalls.push(`    store.${method}()`);
  }
  if (input.form === "ball") initCalls.push(`    store.form('ball')`);

  const storeSetup =
    initCalls.length > 0
      ? `  const [visi] = useState(() => {\n    const store = createVisi(${opts.replace(/\n/g, "\n    ")})\n${initCalls.join("\n")}\n    return store\n  })`
      : `  const [visi] = useState(() => createVisi(${opts.replace(/\n/g, "\n  ")}))`;

  return `import { useState } from 'react'
import { Visi, createVisi } from 'visi-react'

export function AgentAvatar() {
${storeSetup}

  return (
    <div style={{ width: ${input.framing === "face" ? 96 : 320}, height: ${input.framing === "face" ? 96 : 320} }}>
      <Visi ${visiProps.join(" ")} />
    </div>
  )
}`;
}

export function generateNextJsSnippet(input: CodegenInput): string {
  const opts = formatCreateVisiOptions(input.character, input.followPointer, input.ballWhileWorking, input.presets);
  const framingProp = input.framing === "face" ? ' framing="face"' : "";
  return `'use client'

import { useRef, useState } from 'react'
import { Visi, createVisi, useVisi } from 'visi-react'

export function AgentFace() {
  const [visi] = useState(() => createVisi(${opts.replace(/\n/g, "\n  ")}))
  const state = useVisi(visi)
  const ctaRef = useRef<HTMLButtonElement>(null)
  const [looking, setLooking] = useState(false)

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <div style={{ width: 200, height: 200 }}>
        <Visi visi={visi}${framingProp} target={looking ? ctaRef : null} />
      </div>
      <button
        ref={ctaRef}
        type="button"
        onClick={() => {
          setLooking((v) => !v)
          visi.listen()
          visi.feel('warm', { hold: 2.5 })
          visi.accent('soft-nod')
        }}
      >
        Acknowledge ({state.activity})
      </button>
    </div>
  )
}`;
}

export function generateAgentToolSnippet(input: CodegenInput): string {
  const opts = formatCreateVisiOptions(input.character, input.followPointer, input.ballWhileWorking, input.presets);
  return `import { createVisi, expressTool } from 'visi-react'

export const visi = createVisi(${opts})
export const express = expressTool(visi)

// 1. Register express.name, express.description & express.schema with your LLM
// 2. When the model calls the "express" tool:
//    const result = express.run(toolCall.arguments)
//    -> "Showing pleasure 0.8, arousal 0.6, dominance -0.4, nearest to curious."
//
// 3. Drive activities from your conversation lifecycle:
//    visi.listen()  // user speaking
//    visi.think()   // awaiting model
//    visi.speak()   // audio playback (feed volume via visi.voice(0..1))
//    visi.work()    // running tools (gathers into ball after 0.6s)
//    visi.idle()    // turn complete`;
}

export function generateAiInstructions(input: CodegenInput): string {
  const reactCode = generateReactSnippet(input);
  const agentCode = generateAgentToolSnippet(input);
  return `# Integrate visi-react Avatar (${input.character.name})

Install the package (requires React 18 or 19 and WebGL in the browser):
\`\`\`sh
npm install visi-react
\`\`\`

## Configured Avatar Component
\`\`\`tsx
${reactCode}
\`\`\`

## Driving Emotions, Activities & LLM Tool Calling
- Create the store once with \`createVisi(...)\` (in a \`'use client'\` component for Next.js App Router).
- Drive agent lifecycle with \`visi.listen()\`, \`visi.think()\`, \`visi.speak()\`, \`visi.work()\`, and \`visi.idle()\`.
- Trigger feelings with \`visi.feel('curious', { over: 0.5, hold: 3, settleMotion: true })\` or continuous PAD coordinates \`{ pleasure, arousal, dominance }\` in \`[-1, 1]\`.
- Trigger speech/listening gestures with \`visi.accent('soft-nod')\` (listening allows \`soft-nod\`, \`tilt\`, \`shake\`, \`glance\`; speaking allows all 15 accents) and live audio volume with \`visi.voice(level)\`.
- Use \`expressTool(visi)\` to let an LLM control facial expressions directly:

\`\`\`ts
${agentCode}
\`\`\`
`;
}

export function serializePresetSnippet(preset: Preset): string {
  return JSON.stringify(preset, null, 2);
}
