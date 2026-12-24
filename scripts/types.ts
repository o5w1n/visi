// Type checks for presets, `load`, `accent`, `voice` and `feel`. `tsc --noEmit` reads this file. Nothing runs it.
import type { ComponentProps, RefObject } from "react";
import { createVisi, expressTool, useVisi, Visi, type AccentName, type HeadName, type VisiStore } from "visi-react";

const visi = createVisi({
  figure: "visitor",
  restingMood: "calm",
  presets: {
    greeting: { feeling: "delighted", hold: 2 },
    searching: { activity: "working", spikiness: 0.6 },
    guard: { figure: "sentinel" },
  },
});

// A preset's name, an object of the same shape and a whole state all load.
visi.load("greeting");
visi.load({ feeling: { pleasure: 0.5, arousal: 0, dominance: 0 }, activity: "listening" });
visi.load(visi.state);

// @ts-expect-error No preset has this name.
visi.load("farewell");
// @ts-expect-error A preset has no part with this name.
visi.load({ mood: "calm" });

// A visi made without presets takes an object and no name.
const plain = createVisi({ figure: "visitor", restingMood: "calm" });
plain.load({ spikiness: 0.2 });
// @ts-expect-error It has no presets.
plain.load("greeting");

createVisi({
  figure: "visitor",
  restingMood: "calm",
  // @ts-expect-error No feeling has this name.
  presets: { greeting: { feeling: "happy" } },
});

// The resting mood can be left out.
const resting = createVisi({ figure: "flame" });

// A custom head, custom eyes and expressiveness, in the options, in a preset and in a call.
const custom = createVisi({
  head: { from: "capsule", width: 1.2, height: 0.9, roundness: 0.7 },
  body: "slight",
  eyes: { size: 1.1, spacing: 0.9, colour: "#2b1a26" },
  expressiveness: 0.6,
  presets: { mask: { head: { from: "big" }, eyes: {}, expressiveness: 0 } },
});
custom.character({ head: { from: "loaf", width: 1.1 }, eyes: { size: 1.2 } });
custom.load(custom.state);
// The state's head is always a name. What a custom head changes is beside it.
export const design: HeadName = custom.state.head;
custom.load({ head: "loaf", headShape: { width: 1.2, height: 1, roundness: 0.5 } });
export const width: number | undefined = custom.state.headShape?.width;
// @ts-expect-error A custom head starts from a designed one.
createVisi({ head: { width: 1.2 }, body: "slight" });
// @ts-expect-error The eyes have no part with this name.
createVisi({ figure: "flame", eyes: { color: "#000000" } });

// An accent by kind, with its settings, or with no kind.
resting.accent("hard-nod");
resting.accent("glance", { side: "left", size: 1.5, speed: 0.8 });
resting.accent("hard-nod", { lead: 0.3 });
resting.accent();
const kind: AccentName = "look-away";
resting.accent(kind);
// @ts-expect-error No accent has this name.
resting.accent("wink");
// @ts-expect-error The side is left or right.
resting.accent("shake", { side: 1 });
// @ts-expect-error An accent has no setting with this name.
resting.accent("shake", { strength: 2 });

// The voice's loudness, or null to hand it back.
resting.voice(0.4);
resting.voice(null);
// @ts-expect-error The voice takes a number or null.
resting.voice("loud");

// A feeling with how long its change takes.
resting.feel("docile", { over: 1.2, hold: 3 });
resting.feel("delighted", { settleMotion: true });
resting.feel({ pleasure: 0.7, arousal: 0.6, dominance: 0.1 }, { settleMotion: false, over: 1.2 });
// @ts-expect-error Motion settling is an opt-in flag.
resting.feel("angry", { settleMotion: 2 });
// @ts-expect-error The old Tall head is gone.
createVisi({ head: "tall", body: "slight" });

// A visi with presets goes wherever a visi goes.
export const anyVisi: VisiStore = visi;
export const express = expressTool(visi);
export const useActivity = () => useVisi(visi).activity;

// Each view can look at a different target.
type View = ComponentProps<typeof Visi>;
declare const button: RefObject<HTMLButtonElement | null>;
const element: View = { visi, target: button, framing: "face" };
const point: View = { visi, target: { x: -0.5, y: 0 }, framing: "bust" };
const cleared: View = { visi, target: null };
// @ts-expect-error Framing is explicit.
const auto: View = { visi, framing: "auto" };
// @ts-expect-error The target must be a point or a ref to an element.
const invalid: View = { visi, target: "#choice" };
// @ts-expect-error The old prop was renamed.
const removed: View = { visi, pose: { x: 0, y: 0 } };
