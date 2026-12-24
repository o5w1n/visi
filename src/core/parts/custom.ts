// Reads a custom head and custom eyes as an app gives it. A wrong kind of value throws and the error names the option.
// A number past either end of its range is brought back to it. No React, no DOM.
import { rgbFrom, shown } from "../colours.ts";
import { HEAD_NAMES, HEAD_RANGE, EYE_RANGE, OWN_EYES, heightLeast, heightMost, type CustomHead, type EyeSettings, type HeadName, type HeadShape } from "./heads.ts";

/** Makes the error for a problem. It says where the value was given. */
type Wrong = (problem: string) => Error;

/** A custom head as it is asked for. A number left out leaves that part of the designed head as it is. */
export type HeadOptions = {
  /** The designed head it starts from. */
  from: HeadName;
  /** Its width and height, as multiples of the designed head's. Each is 0.7 to 1.4. A tall head stops below 1.4 in height, and a wide flat one above 0.7. */
  width?: number;
  height?: number;
  /** How round its outline is: 0 squared off, 0.5 the designed head's own curve, 1 an oval. */
  roundness?: number;
};

/** Changes to the head's own eyes. A part left out is as the head has it. */
export type EyeOptions = {
  /** Their size, as a multiple of the head's own. 0.6 to 1.6. */
  size?: number;
  /** How far apart they are, as a multiple of the head's own. 0.6 to 1.5. */
  spacing?: number;
  /** A hex colour such as "#2b1a26". A pale eye glows in its colour and a dark one has no glow. White when left out. */
  colour?: string;
};

/** The object `given` with only the parts in `parts`. `name` is the option it was given for. */
function partsOf(given: unknown, name: string, parts: readonly string[], wrong: Wrong): Record<string, unknown> {
  if (given === null || typeof given !== "object" || Array.isArray(given)) throw wrong(`${name} is ${shown(given)}. It must be an object with any of ${parts.join(", ")}`);
  for (const part of Object.keys(given)) if (!parts.includes(part)) throw wrong(`${name} has no part named "${part}". Its parts are ${parts.join(", ")}`);
  return given as Record<string, unknown>;
}

/** A number kept between `least` and `most`, or `rest` when it is left out. */
export function numberIn(value: unknown, name: string, [least, most]: readonly [number, number], rest: number, wrong: Wrong): number {
  if (value === undefined) return rest;
  if (!(typeof value === "number" && Number.isFinite(value))) throw wrong(`${name} is ${shown(value)}. It must be a number`);
  return Math.min(most, Math.max(least, value));
}

const SHAPE = ["width", "height", "roundness"];

/** The shape of a head made from the designed head `from`. `name` is the option it was given for. */
export function shapeFor(from: HeadName, given: unknown, name: string, wrong: Wrong): HeadShape {
  const { width, height, roundness } = partsOf(given, name, SHAPE, wrong);
  const wide = numberIn(width, `${name}.width`, HEAD_RANGE.width, 1, wrong);
  return {
    width: wide,
    // A height left out is raised as well when the head is too wide for it.
    height: numberIn(height ?? 1, `${name}.height`, [heightLeast(from, wide), heightMost(from)], 1, wrong),
    roundness: numberIn(roundness, `${name}.roundness`, HEAD_RANGE.roundness, 0.5, wrong),
  };
}

export function customHead(given: unknown, wrong: Wrong): CustomHead {
  const { from, ...shape } = partsOf(given, "head", ["from", ...SHAPE], wrong);
  if (!(HEAD_NAMES as readonly unknown[]).includes(from)) throw wrong(`head.from is ${shown(from)}. It must be one of ${HEAD_NAMES.join(", ")}`);
  return { from: from as HeadName, ...shapeFor(from as HeadName, shape, "head", wrong) };
}

export function customEyes(given: unknown, wrong: Wrong): EyeSettings {
  const { size, spacing, colour } = partsOf(given, "eyes", ["size", "spacing", "colour"], wrong);
  if (colour !== undefined) rgbFrom(colour, "eyes.colour", wrong);
  return {
    size: numberIn(size, "eyes.size", EYE_RANGE.size, 1, wrong),
    spacing: numberIn(spacing, "eyes.spacing", EYE_RANGE.spacing, 1, wrong),
    colour: (colour as string | undefined) ?? OWN_EYES.colour,
  };
}
