import { z } from "zod";
import { allowed } from "@visi-core/parts/figure.ts";
import { EYE_RANGE, HEAD_RANGE, OWN_EYES } from "@visi-core/parts/heads.ts";
import {
  ACCENT_NAMES,
  ACTIVITY_NAMES,
  BODY_NAMES,
  DEFAULTS,
  FEELING_NAMES,
  FIGURE_NAMES,
  FIGURES,
  HEAD_NAMES,
  SPIKINESS,
} from "../data/catalog.ts";
import { SHARED_ID, type CharacterProfile, type ChoreographyClip, type Moment, type NamedPreset, type SharePayload } from "../types.ts";

const clampTo = (min: number, max: number) => (v: number) => Math.min(max, Math.max(min, v));
const unit = z.number().transform(clampTo(0, 1));
const signedUnit = z.number().transform(clampTo(-1, 1));

// Colour inputs only take six digits, so "#abc" is widened on the way in.
const hex = z
  .string()
  .regex(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i)
  .transform((v) => (v.length === 4 ? `#${[...v.slice(1)].map((d) => d + d).join("")}` : v));

const pad = z.object({ pleasure: signedUnit, arousal: signedUnit, dominance: signedUnit });
const mood = z.union([z.enum(FEELING_NAMES), pad]);
const gaze = z.object({ x: signedUnit, y: signedUnit });
const activity = z.enum(ACTIVITY_NAMES);
const form = z.enum(["figure", "ball"]);

const colours = z.object({
  turn: z.number().optional(),
  tint: hex.optional(),
  feelings: z.partialRecord(z.enum(FEELING_NAMES), z.array(hex).min(2)).optional(),
});

const params = z
  .record(z.string(), z.unknown())
  .transform((given) => Object.fromEntries(Object.entries(given).filter(([name, v]) => name in DEFAULTS && Number.isFinite(v))));

// The silhouette has to be right. Anything else that is wrong falls back, so one bad field does not cost the whole avatar.
const profile = z
  .object({
    name: z.string().trim().min(1).catch("Custom Visi"),
    figure: z.enum(FIGURE_NAMES).optional().catch(undefined),
    head: z.enum(HEAD_NAMES),
    body: z.enum(BODY_NAMES),
    spikiness: unit.catch(SPIKINESS),
    restingMood: mood.catch("calm"),
    colours: colours.optional().catch(undefined),
    params: params.optional().catch(undefined),
  })
  .refine((c) => allowed(c.head, c.body), "That head does not fit that body");

const within = ([least, most]: readonly [number, number]) => z.number().transform(clampTo(least, most));
const shape = { width: within(HEAD_RANGE.width), height: within(HEAD_RANGE.height), roundness: within(HEAD_RANGE.roundness) };
const eyes = { size: within(EYE_RANGE.size), spacing: within(EYE_RANGE.spacing), colour: hex };
const customHead = z.object({ from: z.enum(HEAD_NAMES), ...shape }).partial({ width: true, height: true, roundness: true });

const preset = z
  .object({
    feeling: mood.optional(),
    hold: z.number().min(0).optional(),
    activity: activity.optional(),
    spikiness: unit.optional(),
    figure: z.enum(FIGURE_NAMES).optional(),
    head: z.union([z.enum(HEAD_NAMES), customHead]).optional(),
    eyes: z.object(eyes).partial().optional(),
    expressiveness: unit.optional(),
    body: z.enum(BODY_NAMES).optional(),
  })
  .refine((p) => p.hold === undefined || p.feeling !== undefined, "hold needs a feeling")
  .refine((p) => {
    const named = p.figure && FIGURES[p.figure];
    const head = (typeof p.head === "object" ? p.head.from : p.head) ?? named?.head;
    const body = p.body ?? named?.body;
    return !head || !body || allowed(head, body);
  }, "That head does not fit that body")
  .refine((p) => Object.values(p).some((v) => v !== undefined), "The preset is empty");

const held = pad.extend({ until: z.number().nullable() });

// The parts with a default are missing from a state copied before visi-react 0.3.
const wholeState = z
  .object({
    head: z.enum(HEAD_NAMES),
    headShape: z.object(shape).nullable().default(null),
    eyes: z.object(eyes).default(OWN_EYES),
    expressiveness: unit.default(1),
    body: z.enum(BODY_NAMES),
    restingMood: pad,
    feeling: held.nullable(),
    activity,
    form,
    spikiness: unit,
  })
  .refine((s) => allowed(s.head, s.body), "That head does not fit that body");

// The whole state goes first. As a preset it would pass with its extra parts taken off.
// The time a held feeling ends at has passed by the time a preset is used, and the library would then skip the feeling.
const loadable = z.union([
  wholeState.transform((s) => ({ ...s, feeling: s.feeling && { ...s.feeling, until: null } })),
  preset,
]);

const moment = z.object({
  feeling: held.nullable(),
  activity,
  form,
  gaze: gaze.nullable(),
  clipId: z.string().nullable(),
});

const keyframe = z.object({
  id: z.string(),
  time: z.number().min(0),
  track: z.enum(["feeling", "activity", "accent", "form", "spikiness", "gaze"]),
  feeling: mood.nullable().optional(),
  feelingOver: z.number().optional(),
  activity: activity.optional(),
  accent: z.enum(ACCENT_NAMES).optional(),
  accentSettings: z
    .object({
      size: z.number().min(0).optional(),
      speed: z.number().positive().optional(),
      side: z.enum(["left", "right"]).optional(),
      lead: z.number().min(0).optional(),
    })
    .optional(),
  form: form.optional(),
  spikiness: unit.optional(),
  gaze: gaze.nullable().optional(),
});

const clip = z.object({
  // An emptied name is still the user's clip.
  name: z.string().transform((name) => name.trim() || "Untitled clip"),
  description: z.string().optional().catch(undefined),
  duration: z.number().positive().max(600),
  keyframes: z.array(keyframe),
});

const share = z.object({
  v: z.literal(1),
  character: profile,
  feeling: mood.nullable().optional().catch(undefined),
  activity: activity.optional().catch(undefined),
  form: form.optional().catch(undefined),
  framing: z.enum(["bust", "face"]).optional().catch(undefined),
  gaze: gaze.nullable().optional().catch(undefined),
  clip: clip.optional().catch(undefined),
});

const presetEntry = z.object({
  name: z.string().trim().min(1),
  description: z.string().optional().catch(undefined),
  preset: loadable,
});

let made = 0;
export const newId = (kind: "custom" | "preset" | "clip" | "kf") => `${kind}-${Date.now()}-${(made++).toString(36)}`;

function idOf(raw: unknown, kind: "custom" | "preset" | "clip"): string {
  const id = raw !== null && typeof raw === "object" && "id" in raw ? raw.id : undefined;
  return typeof id === "string" && id ? id : newId(kind);
}

export function parseCharacter(raw: unknown): CharacterProfile | null {
  const result = profile.safeParse(raw);
  return result.success ? { ...result.data, id: idOf(raw, "custom"), builtIn: false } : null;
}

export function parseClip(raw: unknown): ChoreographyClip | null {
  const result = clip.safeParse(raw);
  return result.success ? { ...result.data, id: idOf(raw, "clip"), builtIn: false } : null;
}

export function parseNamedPreset(raw: unknown): NamedPreset | null {
  const result = presetEntry.safeParse(raw);
  return result.success ? { ...result.data, id: idOf(raw, "preset"), builtIn: false } : null;
}

/** A preset file holds either a named preset or the bare preset object. */
export function parsePresetFile(raw: unknown, fallbackName: string): NamedPreset | null {
  const named = parseNamedPreset(raw);
  if (named) return { ...named, id: newId("preset") };
  const bare = loadable.safeParse(raw);
  return bare.success ? { id: newId("preset"), name: fallbackName, preset: bare.data } : null;
}

export function parseMoment(raw: unknown): Moment | null {
  const result = moment.safeParse(raw);
  return result.success ? result.data : null;
}

export function parseShare(raw: unknown): SharePayload | null {
  const result = share.safeParse(raw);
  if (!result.success) return null;
  const { clip: sharedClip, ...rest } = result.data;
  return { ...rest, clip: sharedClip && { ...sharedClip, id: SHARED_ID } };
}

const listOf = <T,>(raw: unknown, parse: (item: unknown) => T | null): T[] =>
  Array.isArray(raw) ? raw.map(parse).filter((item): item is NonNullable<typeof item> => item !== null) : [];

export type Library = { characters: CharacterProfile[]; presets: NamedPreset[]; clips: ChoreographyClip[] };

/** Reads a studio library file. Every item gets a fresh id, so importing never overwrites what is here. */
export function parseLibrary(raw: unknown): Library | null {
  if (raw === null || typeof raw !== "object") return null;
  const given = raw as Record<string, unknown>;
  const library: Library = {
    characters: listOf(given.characters, parseCharacter).map((c) => ({ ...c, id: newId("custom") })),
    presets: listOf(given.presets, parseNamedPreset).map((p) => ({ ...p, id: newId("preset") })),
    clips: listOf(given.clips, parseClip).map((c) => ({ ...c, id: newId("clip") })),
  };
  return library.characters.length + library.presets.length + library.clips.length > 0 ? library : null;
}
