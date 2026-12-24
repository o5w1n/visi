// A figure: one head on one body, as the numbers the shader and the render
// loop read. Also which heads may sit on which bodies, and the pairs that have
// names. No React, no DOM.
import { rgbFrom } from "../colours.ts";
import type { Rgb } from "../types.ts";
import type { HeadOptions } from "./custom.ts";
import { BODIES, BODY_NAMES, withNeck, type Body, type BodyName } from "./bodies.ts";
import { HEADS, HEAD_NAMES, OWN_EYES, SAMPLES, designOf, headFor, type CustomHead, type EyeSettings, type Eyes, type Head, type HeadName } from "./heads.ts";

/** How far above the chin a body's top sits on a pair with no name, in units. A named figure has its own (`sink` in FIGURES). */
export const TUCK = 0.03;
/** How far above the window's middle a head's middle sits, in units. A head and the bust under it are then centred a little below the window's middle, whatever the head's height. */
export const HEAD_LIFT = 0.15;
/** How far the head can turn to either side, in degrees. */
export const TURN_RANGE = 38;
/** How far round the head from straight ahead its far eye may be carried by a turn, in degrees. Past this the eye is lost over the edge. */
const FAR_EYE = 63;
/** The least share of its resting width or height a head is squashed to by a feeling, counting the overshoot and the push on arriving. */
const SQUASH = 0.8;
/** The head's solid part stops at most this far inside its outline, in units. */
const EDGE = 0.004;

/**
 * How a level slice of the head sits front to back, as shares of the half
 * height: the slice is a little deeper towards the crown, and its middle
 * drifts back from jaw to crown. shader.ts reads the same numbers.
 */
export const SLICE = { deep: [0.96, 1.04], deepFrom: -0.64, deepTo: 0.43, driftFrom: -0.75, driftTo: 0.64 } as const;

const smooth = (from: number, to: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * The room round a head's turning point: the radius of the largest ball
 * centred there that stays inside the head however a feeling squashes it.
 * A neck narrower than this ends inside the head at every turn.
 */
export function roomOf(head: Head): number {
  let least = Infinity;
  for (let i = 0; i < SAMPLES; i++) {
    const y = -head.half + (2 * head.half * i) / (SAMPLES - 1);
    const share = y / head.half;
    const deep = head.depth * mix(SLICE.deep[0], SLICE.deep[1], smooth(SLICE.deepFrom, SLICE.deepTo, share));
    const back = head.drift * head.wide * mix(1, -1, smooth(SLICE.driftFrom, SLICE.driftTo, share));
    for (let k = 0; k < 32; k++) {
      const a = (2 * Math.PI * k) / 32;
      least = Math.min(least, Math.hypot(head.widths[i] * Math.cos(a), y - head.pivot, back + head.widths[i] * deep * Math.sin(a)));
    }
  }
  return least * SQUASH - EDGE;
}

/** A head may sit on a body when the body's neck is narrower than the room round the head's turning point. */
export function allowed(head: HeadName, body: BodyName): boolean {
  return BODIES[body].neck <= roomOf(HEADS[head]);
}

export type Pair = { head: HeadName; body: BodyName };

/** Every pair that may be shown. */
export const PAIRS: readonly Pair[] = HEAD_NAMES.flatMap((head) => BODY_NAMES.filter((body) => allowed(head, body)).map((body) => ({ head, body })));

/**
 * The named figures. Each is a head on a body, with how far above the chin the
 * top of the body sits.
 */
export const FIGURES = {
  keeper: { head: "small", body: "mountain", sink: 0.045 },
  visitor: { head: "capsule", body: "slight", sink: 0.03 },
  sprout: { head: "big", body: "slight", sink: 0.035 },
  sentinel: { head: "block", body: "square", sink: 0.01 },
  lantern: { head: "pebble", body: "column", sink: 0.03 },
  flame: { head: "drop", body: "taper", sink: 0.03 },
  warden: { head: "dome", body: "square", sink: 0.03 },
} as const satisfies Record<string, Pair & { sink: number }>;

export type FigureName = keyof typeof FIGURES;
export const FIGURE_NAMES = Object.keys(FIGURES) as FigureName[];

/** The name of the figure a pair makes, or null when it makes none. */
export function figureName(pair: Pair): FigureName | null {
  return FIGURE_NAMES.find((name) => FIGURES[name].head === pair.head && FIGURES[name].body === pair.body) ?? null;
}

/** A character as it is asked for: a figure, a head and a body, or a figure with one part replaced. */
export type Character = { figure: FigureName; head?: HeadName | HeadOptions; body?: BodyName } | { figure?: undefined; head: HeadName | HeadOptions; body: BodyName };

/** A pair picked at random that is not `now`. `random` returns 0 to 1. */
export function randomPair(now: Pair | null, random: () => number = Math.random): Pair {
  const others = PAIRS.filter((pair) => !now || pair.head !== now.head || pair.body !== now.body);
  return others[Math.min(others.length - 1, Math.floor(random() * others.length))] ?? PAIRS[0];
}

/** A figure as numbers only. Two figures can be blended number by number. */
export type Figure = {
  /** The head: widest half-width, half height, height of its turning point, depth as a share of width, drift of its slices. */
  wide: number;
  half: number;
  pivot: number;
  depth: number;
  drift: number;
  eyes: Eyes;
  /** The eyes' colour, and how much of their glow they give off. White eyes give all of it and dark eyes none. */
  eyeColour: Rgb;
  shine: number;
  /** The body in the head's frame: the heights its widths run between, its neck and its widest half-width. */
  top: number;
  base: number;
  neck: number;
  widest: number;
  /** Half-widths: the head chin to crown, the head with its fullest jaw, the body base to top. */
  head: Float32Array;
  full: Float32Array;
  body: Float32Array;
  /** How far the head turns to either side, in degrees. A head with wide-set eyes turns less: a full turn would carry its far eye over the edge. */
  turn: number;
  /** How far above the window's middle the head's middle sits, in units. A tall custom head sits lower. */
  lift: number;
  /** The tallest half height an eye may be drawn at, in units. A designed head's own eyes are never held by it. */
  eyeMost: number;
  /** 1 on a head whose slices widen as the body arrives in it. 0 on one whose whole surface swells. */
  widens: number;
  /**
   * How far towards the head's middle a sprout's root is drawn in at each of PLACES + 1 places round the head, from the crown
   * to the chin. 1 is not at all. A pointed crown is narrower than the oval the roots sit on. sprouts.ts reads it.
   */
  pulls: Float32Array;
};

/** The roots of what grows out of a head sit on an oval this share of its widest half-width across, and this share of its half height inside its top and bottom. */
export const OVAL_WIDE = 0.775;
export const INSET = 0.19;
/** A root is drawn in until it is this share of the way from the head's middle to its outline. */
const PULL = 0.88;
/** How many steps round half the head the pulls are worked out at. */
export const PLACES = 180;

/** Reads a list of even samples at a share `t` of the way along it. */
const read = (list: readonly number[] | Float32Array, t: number) => {
  const at = Math.min(1, Math.max(0, t)) * (list.length - 1);
  const low = Math.min(list.length - 2, Math.floor(at));
  return mix(list[low], list[low + 1], at - low);
};

/** How far each root is drawn in to stay inside a head at rest. */
function pullsFor(head: Float32Array, half: number, wide: number): Float32Array {
  const ovalX = OVAL_WIDE * wide;
  const ovalY = half - INSET * half;
  const pulls = new Float32Array(PLACES + 1);
  for (let k = 0; k <= PLACES; k++) {
    const place = (Math.PI * k) / PLACES;
    const x = Math.sin(place) * ovalX;
    const y = Math.cos(place) * ovalY;
    // How far along this line from the head's middle the outline is, as a share of the way to the oval.
    let inside = 0;
    let outside = 4;
    for (let step = 0; step < 24; step++) {
      const share = 0.5 * (inside + outside);
      const within = Math.abs(y * share) <= half && x * share <= read(head, (y * share + half) / (2 * half));
      if (within) inside = share;
      else outside = share;
    }
    pulls[k] = Math.min(1, PULL * inside);
  }
  return pulls;
}

/** How far a root at `place` round the head is drawn in, 1 for not at all. `place` is in radians from the crown. */
export function pullAt(figure: Pick<Figure, "pulls">, place: number): number {
  return read(figure.pulls, Math.abs(place - 2 * Math.PI * Math.round(place / (2 * Math.PI))) / Math.PI);
}

/** What a figure is built from: a designed head or a custom one, a body, and what is changed about the head's eyes. */
export type Build = { head: HeadName | CustomHead; body: BodyName; eyes?: EyeSettings };

/** The furthest out an eye may sit, as the sine of its angle round the head. The head still turns 20 degrees with its eyes there. */
const EYE_OUT = 0.68;
/** The steepest the face may lean away from the viewer at the top or bottom of an eye, in degrees. A head tipped back carries a steeper part over the crown. */
const EYE_STEEP = 55;
/** The highest and lowest an eye may reach from the head's middle, as a share of the half height. */
const EYE_HIGH = 0.85;
/** The share of the room above and below it that an eye may take at rest. The feelings have what is left. */
const EYE_REST = 0.75;
/** The clear skin outside an eye, as a share of the face's half-width there. */
const EYE_EDGE = 0.08;
/** The least an eye's middle may be from the middle line, in half-widths of the eye. A feeling has room to grow it. */
const EYE_APART = 1.4;

type Face = Pick<Figure, "head" | "half" | "depth">;

/** How far the face leans away from the viewer at a point on its front, in degrees. Above 0 it leans back towards the crown. */
export function faceLean(face: Face, x: number, y: number): number {
  const step = 0.01 * face.half;
  const front = (at: number) => face.depth * Math.sqrt(Math.max(0, headWidthAt(face, at) ** 2 - x * x));
  return (Math.atan((front(y - step) - front(y + step)) / (2 * step)) * 180) / Math.PI;
}

/** The furthest an eye at a point may reach up and down from its middle, in units. */
function roomRound(face: Face, x: number, y: number): number {
  const step = 0.01 * face.half;
  const clear = (room: number) => Math.abs(y) + room < EYE_HIGH * face.half && faceLean(face, x, y + room) < EYE_STEEP && faceLean(face, x, y - room) > -EYE_STEEP;
  let room = 0;
  while (clear(room + step)) room += step;
  return room;
}

/** Shrinks the eyes and moves them in or out until they are on the face and apart. The designed heads' own eyes are inside every limit. */
export function fittedEyes(face: Face, eyes: Eyes): Eyes {
  const out = EYE_OUT * headWidthAt(face, eyes.y);
  const tall = Math.min(1, (EYE_REST * roomRound(face, Math.min(eyes.x, out), eyes.y)) / eyes.halfTall);
  let width = Infinity;
  for (const at of [-1, 0, 1]) width = Math.min(width, headWidthAt(face, eyes.y + at * tall * eyes.halfTall));
  const edge = (1 - EYE_EDGE) * width;
  // An eye this wide fits between the middle line and the edge.
  const size = Math.min(tall, edge / ((1 + EYE_APART) * eyes.halfWide));
  const halfWide = eyes.halfWide * size;
  return { ...eyes, x: Math.min(edge - halfWide, out, Math.max(EYE_APART * halfWide, eyes.x)), halfWide, halfTall: eyes.halfTall * size };
}

/** How light a colour of the eyes is when they start to glow, and when they glow in full, 0 to 1. */
const SHINE = [0.35, 0.8] as const;
/** How much of their glow eyes of a colour give off: 1 for white eyes, 0 for dark ones. */
export const shineOf = (colour: Rgb) => smooth(...SHINE, 0.299 * colour[0] + 0.587 * colour[1] + 0.114 * colour[2]);

/** How high above the window's middle the top of a head reaches when startled, sprouts and all, in units. Measured on the designed heads and on large custom ones. */
const crownReach = (head: Head) => HEAD_LIFT + 1.24 * head.half + 0.71 * Math.sqrt(head.wide * head.half) + 0.067;
/** The highest that may be, in units. The Capsule head reaches just under it. */
const CROWN_MOST = 0.56;

export function figureFor(pair: Build): Figure {
  const head: Head = headFor(pair.head);
  const body: Body = BODIES[pair.body];
  const named = figureName({ head: designOf(pair.head), body: pair.body });
  // A small custom head leaves less room for the neck. The neck is narrowed until it ends inside the head.
  const neck = Math.min(body.neck, roomOf(head));
  const { size, spacing, colour } = pair.eyes ?? OWN_EYES;
  const eyeColour = rgbFrom(colour, "eyes.colour");
  const eyes = { ...head.eyes, x: head.eyes.x * spacing, halfWide: head.eyes.halfWide * size, halfTall: head.eyes.halfTall * size };
  // The body's top stays below the point the head turns about, where the neck ends.
  const top = Math.min(-head.half + (named ? FIGURES[named].sink : TUCK), head.pivot);
  const widths = Float32Array.from(head.widths);
  const face = { head: widths, half: head.half, depth: head.depth };
  const fitted = fittedEyes(face, eyes);
  const designed = head === HEADS[designOf(pair.head)];
  const figure: Figure = {
    wide: head.wide,
    half: head.half,
    pivot: head.pivot,
    depth: head.depth,
    drift: head.drift,
    eyes: fitted,
    eyeColour,
    shine: shineOf(eyeColour),
    top,
    base: top + body.base - body.top,
    neck,
    widest: body.widest,
    head: widths,
    full: Float32Array.from(head.full),
    body: Float32Array.from(neck < body.neck ? withNeck(body.widths, neck) : body.widths),
    turn: TURN_RANGE,
    lift: HEAD_LIFT - Math.max(0, crownReach(head) - CROWN_MOST),
    widens: head.widens ? 1 : 0,
    eyeMost: designed && size === 1 && spacing === 1 ? 2 : roomRound(face, fitted.x, fitted.y),
    pulls: pullsFor(widths, head.half, head.wide),
  };
  // Where the eye sits round the head's front, as an angle from straight ahead.
  const round = (Math.asin(Math.min(1, figure.eyes.x / headWidthAt(figure, figure.eyes.y))) * 180) / Math.PI;
  figure.turn = Math.min(TURN_RANGE, FAR_EYE - round);
  return figure;
}

/** The figure a share `t` of the way from `a` to `b`. Every number and every width is blended. */
export function mixFigures(a: Figure, b: Figure, t: number): Figure {
  const row = (from: Float32Array, to: Float32Array) => from.map((value, i) => mix(value, to[i], t));
  const eyes = {} as Eyes;
  for (const key of Object.keys(a.eyes) as (keyof Eyes)[]) eyes[key] = mix(a.eyes[key], b.eyes[key], t);
  return {
    wide: mix(a.wide, b.wide, t),
    half: mix(a.half, b.half, t),
    pivot: mix(a.pivot, b.pivot, t),
    depth: mix(a.depth, b.depth, t),
    drift: mix(a.drift, b.drift, t),
    eyes,
    eyeColour: [mix(a.eyeColour[0], b.eyeColour[0], t), mix(a.eyeColour[1], b.eyeColour[1], t), mix(a.eyeColour[2], b.eyeColour[2], t)],
    shine: mix(a.shine, b.shine, t),
    top: mix(a.top, b.top, t),
    base: mix(a.base, b.base, t),
    neck: mix(a.neck, b.neck, t),
    widest: mix(a.widest, b.widest, t),
    head: row(a.head, b.head),
    full: row(a.full, b.full),
    body: row(a.body, b.body),
    turn: mix(a.turn, b.turn, t),
    lift: mix(a.lift, b.lift, t),
    widens: mix(a.widens, b.widens, t),
    eyeMost: mix(a.eyeMost, b.eyeMost, t),
    pulls: row(a.pulls, b.pulls),
  };
}

/** The head's half-width at a height, in units from its middle. */
export function headWidthAt(figure: Pick<Figure, "head" | "half">, y: number): number {
  const at = Math.min(1, Math.max(0, (y + figure.half) / (2 * figure.half))) * (SAMPLES - 1);
  const low = Math.min(SAMPLES - 2, Math.floor(at));
  return mix(figure.head[low], figure.head[low + 1], at - low);
}

/** The height of the head's outline above a point `x` units off its middle line, on the upper half. */
export function crownAt(figure: Figure, x: number): number {
  for (let i = SAMPLES - 1; i > 0; i--) {
    if (figure.head[i - 1] >= x) {
      const span = figure.head[i - 1] - figure.head[i];
      const t = span > 1e-6 ? (figure.head[i - 1] - x) / span : 0;
      return -figure.half + (2 * figure.half * (i - 1 + Math.min(1, Math.max(0, t)))) / (SAMPLES - 1);
    }
    // Past the widest point there is no outline above.
    if (figure.head[i - 1] < figure.head[i]) return -figure.half + (2 * figure.half * i) / (SAMPLES - 1);
  }
  return -figure.half;
}

/**
 * The largest the eyes may be drawn, as a share of their resting size, with
 * the eyes slid `gaze` units sideways: they stay on the face and apart.
 */
export function eyeRoom(figure: Figure, gaze: number): number {
  const { x, y, halfWide, halfTall } = figure.eyes;
  let face = Infinity;
  for (const at of [y - halfTall, y, y + halfTall]) face = Math.min(face, headWidthAt(figure, at));
  const outward = (face - 0.008 - x - gaze) / halfWide;
  const inward = (x - 0.004) / halfWide;
  return Math.max(0.3, Math.min(outward, inward));
}

/** The tallest the eyes may be drawn, as a share of their resting height, with the eyes slid `gaze` units up or down. */
export function eyeHeadroom(figure: Figure, gaze: number): number {
  return Math.max(0.3, (figure.eyeMost - gaze) / figure.eyes.halfTall);
}

/** What the shader reads: one texture of three rows, and what a stored 1 stands for in the head rows and in the body row. */
export type Table = { width: number; height: number; bytes: Uint8Array; headRange: number; bodyRange: number };

/**
 * Packs a figure's widths into bytes. Each value is 16 bits across red and
 * green. The head's rows hold widths squared: near the crown and the chin the
 * width goes as a square root, so its square runs straight between samples.
 * Each row is stored as a share of its own largest value.
 */
export function tableFor(figure: Figure, bytes = new Uint8Array(SAMPLES * 3 * 4)): Table {
  let headRange = 1e-6;
  let bodyRange = 1e-6;
  for (let i = 0; i < SAMPLES; i++) {
    headRange = Math.max(headRange, figure.head[i] * figure.head[i], figure.full[i] * figure.full[i]);
    bodyRange = Math.max(bodyRange, figure.body[i]);
  }
  const rows = [
    { values: figure.head, range: headRange, power: 2 },
    { values: figure.full, range: headRange, power: 2 },
    { values: figure.body, range: bodyRange, power: 1 },
  ];
  rows.forEach(({ values, range, power }, row) => {
    for (let i = 0; i < SAMPLES; i++) {
      const packed = Math.round(Math.min(Math.max(values[i] ** power / range, 0), 1) * 65535);
      const at = (row * SAMPLES + i) * 4;
      bytes[at] = packed >> 8;
      bytes[at + 1] = packed & 255;
      bytes[at + 3] = 255;
    }
  });
  return { width: SAMPLES, height: 3, bytes, headRange, bodyRange };
}
