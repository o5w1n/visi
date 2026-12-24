import {
  ACCENT_NAMES,
  ACTIVITY_NAMES,
  BODY_NAMES,
  FEELING_NAMES,
  FIGURE_NAMES,
  HEAD_NAMES,
  type AccentName,
  type Activity,
  type BodyName,
  type FeelingName,
  type FigureName,
  type HeadName,
} from "visi-react";
import { FIGURES } from "@visi-core/parts/figure.ts";
import { HEADS } from "@visi-core/parts/heads.ts";
import { BODIES } from "@visi-core/parts/bodies.ts";
import { FEELINGS } from "@visi-core/feelings.ts";
import { PAD_POINTS } from "@visi-core/pad.ts";
import { LISTENING_ACCENTS } from "@visi-core/accents.ts";
import { DEFAULTS, SPIKINESS, type Params } from "@visi-core/data.ts";
import { version } from "../../../package.json";
import type { CharacterProfile, ChoreographyClip, NamedPreset, TrackKind } from "../types.ts";

/** The version of `visi-react` this studio is built from. */
export const LIBRARY_VERSION = version;

export {
  ACCENT_NAMES,
  ACTIVITY_NAMES,
  BODY_NAMES,
  BODIES,
  DEFAULTS,
  FEELING_NAMES,
  FEELINGS,
  FIGURE_NAMES,
  FIGURES,
  HEAD_NAMES,
  HEADS,
  LISTENING_ACCENTS,
  PAD_POINTS,
  SPIKINESS,
};

function rgbToHex(r: number, g: number, b: number): string {
  const hex = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255).toString(16).padStart(2, "0");
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

/** Extract 3 representative hex stops (crown, mid, chin/base) for a feeling's built-in colours. */
export function defaultFeelingStops(name: FeelingName): [string, string, string] {
  const f = FEELINGS[name];
  const crown = rgbToHex(f.ramp[0], f.ramp[1], f.ramp[2]);
  const midIdx = Math.floor((f.ramp.length / 3) / 2) * 3;
  const mid = rgbToHex(f.ramp[midIdx], f.ramp[midIdx + 1], f.ramp[midIdx + 2]);
  const baseIdx = f.body.length - 3;
  const base = rgbToHex(f.body[baseIdx], f.body[baseIdx + 1], f.body[baseIdx + 2]);
  return [crown, mid, base];
}

export const FEELING_META: Record<
  FeelingName,
  { label: string; summary: string; stops: [string, string, string] }
> = {
  calm: { label: "Calm", summary: "At rest, steady and peaceful", stops: defaultFeelingStops("calm") },
  warm: { label: "Warm", summary: "Fond, friendly, gentle smile", stops: defaultFeelingStops("warm") },
  curious: { label: "Curious", summary: "Interested, head tilted, wide-eyed", stops: defaultFeelingStops("curious") },
  unsure: { label: "Unsure", summary: "Doubtful, hesitant, darting gaze", stops: defaultFeelingStops("unsure") },
  delighted: { label: "Delighted", summary: "Very pleased, buoyant bounce", stops: defaultFeelingStops("delighted") },
  startled: { label: "Startled", summary: "Caught by sudden surprise", stops: defaultFeelingStops("startled") },
  angry: { label: "Angry", summary: "Cross, intense, spiky and tense", stops: defaultFeelingStops("angry") },
  deflated: { label: "Deflated", summary: "Let down, sorry, drooping", stops: defaultFeelingStops("deflated") },
  docile: { label: "Docile", summary: "Meek, receptive and willing", stops: defaultFeelingStops("docile") },
  disdainful: { label: "Disdainful", summary: "Cool, aloof and unimpressed", stops: defaultFeelingStops("disdainful") },
  neutral: { label: "Neutral", summary: "Plain baseline, resting expression", stops: defaultFeelingStops("neutral") },
};

export const ACTIVITY_META: Record<Activity, { label: string; summary: string; hint: string }> = {
  idle: {
    label: "Idle",
    summary: "At rest between turns",
    hint: "No activity layer; follows pointer or gaze target.",
  },
  listening: {
    label: "Listening",
    summary: "Attentive while user speaks",
    hint: "Leans in with tall eyes; accepts soft-nod, tilt, shake & glance.",
  },
  thinking: {
    label: "Thinking",
    summary: "Processing a request",
    hint: "Eyes look up & aside; colours quicken and swirl.",
  },
  speaking: {
    label: "Speaking",
    summary: "Delivering a response",
    hint: "Voice level reactive; all 15 accents available.",
  },
  working: {
    label: "Working",
    summary: "Running a tool or search",
    hint: "Gathers into the spiky ball after 0.6 s (if enabled).",
  },
};

export const ACCENT_META: Record<AccentName, { label: string; summary: string; listening: boolean }> = {
  "up-nod": { label: "Up nod", summary: "Bright lift of the head, asking", listening: false },
  "hard-nod": { label: "Hard nod", summary: "Firm nod on a stressed word", listening: false },
  "soft-nod": { label: "Soft nod", summary: "Gentle nod, agreeing or thoughtful", listening: true },
  "small-beat": { label: "Small beat", summary: "Small nod on a lesser stress", listening: false },
  "eye-lead": { label: "Eye lead", summary: "Eyes drop then head follows, new thought", listening: false },
  "body-lift": { label: "Body lift", summary: "Breath in before an excited word", listening: false },
  reverse: { label: "Reverse", summary: "Lean to one side, change of mind", listening: false },
  gap: { label: "Gap", summary: "Short freeze before an important word", listening: false },
  hold: { label: "Hold", summary: "Stillness after a line that matters", listening: false },
  take: { label: "Take", summary: "Sharp start of surprise", listening: false },
  shake: { label: "Shake", summary: "Head shake — no or not at all", listening: true },
  tilt: { label: "Tilt", summary: "Head tilt — question, doubt or fondness", listening: true },
  "look-away": { label: "Look away", summary: "Brief glance aside while thinking", listening: false },
  glance: { label: "Glance", summary: "Quick sideways look — this or that", listening: true },
  "lean-in": { label: "Lean in", summary: "Forward lean — interest or care", listening: false },
};

export const BUILT_IN_CHARACTERS: CharacterProfile[] = FIGURE_NAMES.map((figure) => ({
  id: `builtin-${figure}`,
  name: figure.charAt(0).toUpperCase() + figure.slice(1),
  builtIn: true,
  figure,
  head: FIGURES[figure].head,
  body: FIGURES[figure].body,
  spikiness: SPIKINESS,
  restingMood: "calm",
}));

export const BUILT_IN_PRESETS: NamedPreset[] = [
  {
    id: "preset-greeting",
    name: "Greeting",
    description: "Delighted flash for 2.5s while listening",
    builtIn: true,
    preset: { feeling: "delighted", hold: 2.5, activity: "listening", spikiness: 0.35 },
  },
  {
    id: "preset-searching",
    name: "Deep Search",
    description: "Working ball form with heightened spikes",
    builtIn: true,
    preset: { feeling: "curious", activity: "working", spikiness: 0.72 },
  },
  {
    id: "preset-empathetic",
    name: "Empathetic Listen",
    description: "Warm and calm, soft smooth silhouette",
    builtIn: true,
    preset: { feeling: "warm", activity: "listening", spikiness: 0.12 },
  },
  {
    id: "preset-alert",
    name: "Error / Alert",
    description: "Startled spike burst during speaking",
    builtIn: true,
    preset: { feeling: "startled", hold: 3, activity: "speaking", spikiness: 0.85 },
  },
  {
    id: "preset-pondering",
    name: "Pondering",
    description: "Curious thinking with subtle spikes",
    builtIn: true,
    preset: { feeling: "curious", activity: "thinking", spikiness: 0.4 },
  },
  {
    id: "preset-cooldown",
    name: "Calm Rest",
    description: "Returns smoothly to calm idle baseline",
    builtIn: true,
    preset: { feeling: "calm", activity: "idle", spikiness: 0.25 },
  },
];

export const BUILT_IN_CLIPS: ChoreographyClip[] = [
  {
    id: "clip-greeting",
    name: "Agent Greeting",
    description: "Notices user, warms up, nods while listening, then delivers a bright hello",
    builtIn: true,
    duration: 7.5,
    keyframes: [
      { id: "g1", time: 0.0, track: "activity", activity: "idle" },
      { id: "g2", time: 0.0, track: "feeling", feeling: "calm", feelingOver: 0.5 },
      { id: "g3", time: 0.0, track: "gaze", gaze: { x: 0, y: 0 } },
      { id: "g4", time: 0.9, track: "activity", activity: "listening" },
      { id: "g5", time: 1.0, track: "feeling", feeling: "warm", feelingOver: 0.6 },
      { id: "g6", time: 1.6, track: "accent", accent: "soft-nod", accentSettings: { size: 1.1 } },
      { id: "g7", time: 2.8, track: "feeling", feeling: "delighted", feelingOver: 0.45 },
      { id: "g8", time: 3.0, track: "activity", activity: "speaking" },
      { id: "g9", time: 3.3, track: "accent", accent: "up-nod", accentSettings: { size: 1.2 } },
      { id: "g10", time: 4.5, track: "accent", accent: "lean-in", accentSettings: { size: 1.15 } },
      { id: "g11", time: 5.8, track: "activity", activity: "idle" },
      { id: "g12", time: 6.0, track: "feeling", feeling: "warm", feelingOver: 0.8 },
    ],
  },
  {
    id: "clip-research",
    name: "Think & Tool Call",
    description: "Listens, ponders, gathers into the working ball with tall spikes, then returns with an answer",
    builtIn: true,
    duration: 9.0,
    keyframes: [
      { id: "r1", time: 0.0, track: "activity", activity: "listening" },
      { id: "r2", time: 0.0, track: "feeling", feeling: "curious", feelingOver: 0.5 },
      { id: "r3", time: 0.0, track: "spikiness", spikiness: 0.3 },
      { id: "r4", time: 0.8, track: "accent", accent: "tilt", accentSettings: { size: 1.2, side: "right" } },
      { id: "r5", time: 1.8, track: "activity", activity: "thinking" },
      { id: "r6", time: 2.0, track: "gaze", gaze: { x: 0.55, y: 0.35 } },
      { id: "r7", time: 3.2, track: "activity", activity: "working" },
      { id: "r8", time: 3.2, track: "form", form: "ball" },
      { id: "r9", time: 3.4, track: "spikiness", spikiness: 0.78 },
      { id: "r10", time: 5.8, track: "form", form: "figure" },
      { id: "r11", time: 6.0, track: "activity", activity: "speaking" },
      { id: "r12", time: 6.0, track: "feeling", feeling: "delighted", feelingOver: 0.4 },
      { id: "r13", time: 6.0, track: "spikiness", spikiness: 0.35 },
      { id: "r14", time: 6.0, track: "gaze", gaze: { x: 0, y: 0 } },
      { id: "r15", time: 6.7, track: "accent", accent: "hard-nod", accentSettings: { size: 1.25 } },
      { id: "r16", time: 8.2, track: "activity", activity: "idle" },
    ],
  },
  {
    id: "clip-speaking",
    name: "Expressive Speech",
    description: "Showcases layered speaking accents: body-lift, hard-nod, glance, gap, reverse, and hold",
    builtIn: true,
    duration: 8.0,
    keyframes: [
      { id: "s1", time: 0.0, track: "activity", activity: "speaking" },
      { id: "s2", time: 0.0, track: "feeling", feeling: "warm", feelingOver: 0.5 },
      { id: "s3", time: 0.5, track: "accent", accent: "body-lift", accentSettings: { size: 1.2 } },
      { id: "s4", time: 1.6, track: "accent", accent: "hard-nod", accentSettings: { size: 1.3 } },
      { id: "s5", time: 2.7, track: "feeling", feeling: "curious", feelingOver: 0.45 },
      { id: "s6", time: 2.9, track: "accent", accent: "glance", accentSettings: { size: 1.25, side: "left" } },
      { id: "s7", time: 4.1, track: "accent", accent: "gap", accentSettings: { size: 1.1 } },
      { id: "s8", time: 5.0, track: "accent", accent: "reverse", accentSettings: { size: 1.2, side: "right" } },
      { id: "s9", time: 6.2, track: "feeling", feeling: "delighted", feelingOver: 0.5 },
      { id: "s10", time: 6.4, track: "accent", accent: "hold", accentSettings: { size: 1.0 } },
    ],
  },
  {
    id: "clip-emotions",
    name: "Emotion Tour",
    description: "Sweeps smoothly across feelings, gaze turns, and spikiness",
    builtIn: true,
    duration: 11.0,
    keyframes: [
      { id: "e1", time: 0.0, track: "activity", activity: "idle" },
      { id: "e2", time: 0.0, track: "feeling", feeling: "calm", feelingOver: 0.6 },
      { id: "e3", time: 0.0, track: "gaze", gaze: { x: 0, y: 0 } },
      { id: "e4", time: 1.5, track: "feeling", feeling: "warm", feelingOver: 0.7 },
      { id: "e5", time: 3.0, track: "feeling", feeling: "curious", feelingOver: 0.6 },
      { id: "e6", time: 3.0, track: "gaze", gaze: { x: 0.5, y: 0.15 } },
      { id: "e7", time: 4.5, track: "feeling", feeling: "delighted", feelingOver: 0.45 },
      { id: "e8", time: 4.5, track: "gaze", gaze: { x: 0, y: 0.1 } },
      { id: "e9", time: 6.0, track: "feeling", feeling: "startled", feelingOver: 0.25 },
      { id: "e10", time: 6.0, track: "spikiness", spikiness: 0.75 },
      { id: "e11", time: 7.5, track: "feeling", feeling: "angry", feelingOver: 0.4 },
      { id: "e12", time: 7.5, track: "gaze", gaze: { x: -0.45, y: 0 } },
      { id: "e13", time: 9.0, track: "feeling", feeling: "deflated", feelingOver: 0.8 },
      { id: "e14", time: 9.0, track: "spikiness", spikiness: 0.15 },
      { id: "e15", time: 9.0, track: "gaze", gaze: { x: 0, y: -0.35 } },
      { id: "e16", time: 10.3, track: "feeling", feeling: "calm", feelingOver: 0.7 },
      { id: "e17", time: 10.3, track: "spikiness", spikiness: 0.3 },
      { id: "e18", time: 10.3, track: "gaze", gaze: { x: 0, y: 0 } },
    ],
  },
];

export const TRACK_META: Record<TrackKind, { label: string; color: string; short: string }> = {
  feeling: { label: "Feeling", color: "#2563eb", short: "Feel" },
  activity: { label: "Activity", color: "#0d9488", short: "Act" },
  accent: { label: "Accent", color: "#d97706", short: "Acc" },
  form: { label: "Form", color: "#0284c7", short: "Form" },
  spikiness: { label: "Spikiness", color: "#e11d48", short: "Spike" },
  gaze: { label: "Gaze", color: "#4f46e5", short: "Gaze" },
};

export const PARAM_FIELDS: {
  key: keyof Params;
  label: string;
  min: number;
  max: number;
  step: number;
  hint: string;
}[] = [
  { key: "glow", label: "Eye glow", min: 0, max: 1.5, step: 0.05, hint: "Luminosity around the glowing eyes" },
  { key: "flow", label: "Colour flow", min: 0, max: 1.5, step: 0.05, hint: "Speed of internal colour drift" },
  { key: "fur", label: "Spike scale", min: 0, max: 1.2, step: 0.05, hint: "Base fur/spike extrusion multiplier" },
  { key: "spikeSize", label: "Spike spacing", min: 0.5, max: 2.5, step: 0.05, hint: "Gap between neighbouring spikes" },
  { key: "waveLength", label: "Wave trail", min: 0.2, max: 1.5, step: 0.05, hint: "How long spikes stay raised behind a wave" },
  { key: "ballSize", label: "Ball size", min: 0.4, max: 1.2, step: 0.05, hint: "Radius scale when gathered into a ball" },
  { key: "spins", label: "Ball spins", min: 0, max: 4, step: 0.25, hint: "Full turns made while melting into a ball" },
  { key: "chin", label: "Chin fullness", min: 0, max: 1, step: 0.05, hint: "0.45 is the head as drawn; 1 is fullest jaw" },
  { key: "soft", label: "Edge softness", min: 0.1, max: 1.5, step: 0.05, hint: "Silhouette edge feathering" },
];

export const GAZE_ANGLES = [
  { label: "Far left", x: -1, y: 0 },
  { label: "3/4 left", x: -0.65, y: 0 },
  { label: "Slight left", x: -0.3, y: 0 },
  { label: "Front", x: 0, y: 0 },
  { label: "Slight right", x: 0.3, y: 0 },
  { label: "3/4 right", x: 0.65, y: 0 },
  { label: "Far right", x: 1, y: 0 },
  { label: "Looking up", x: 0, y: 0.75 },
  { label: "Looking down", x: 0, y: -0.75 },
] as const;

export const PHOTO_PALETTES: { name: string; style: "solid" | "linear" | "radial"; c1: string; c2: string; angle: number }[] = [
  { name: "Obsidian Radial", style: "radial", c1: "#182235", c2: "#090d14", angle: 135 },
  { name: "Deep Slate", style: "solid", c1: "#0f172a", c2: "#0f172a", angle: 135 },
  { name: "Warm Ivory", style: "radial", c1: "#ffffff", c2: "#eceae4", angle: 135 },
  { name: "Ocean Mist", style: "linear", c1: "#0c4a6e", c2: "#0f172a", angle: 145 },
  { name: "Sunset Ember", style: "linear", c1: "#f97316", c2: "#be123c", angle: 135 },
  { name: "Mint Horizon", style: "linear", c1: "#ccfbf1", c2: "#dbeafe", angle: 160 },
  { name: "Amber Dusk", style: "radial", c1: "#3b2314", c2: "#120c09", angle: 135 },
  { name: "Clean Studio", style: "solid", c1: "#f4f6f9", c2: "#f4f6f9", angle: 135 },
];
