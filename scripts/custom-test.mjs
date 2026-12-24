// Runs custom heads, custom eyes and expressiveness in Node, with a stand-in for WebGL that records what the shader is told.
// Checks the calls, the limits at every corner of the ranges, and that leaving the options out changes nothing.
// Usage: node scripts/custom-test.mjs
const dir = new URL("../src/core/", import.meta.url);
const { createVisi } = await import(new URL("state.ts", dir));
const { mount } = await import(new URL("render.ts", dir));
const { FEELING_NAMES } = await import(new URL("feelings.ts", dir));
const { HEAD_NAMES, HEAD_RANGE, EYE_RANGE, OWN_EYES, headFor } = await import(new URL("parts/heads.ts", dir));
const { BODIES, BODY_NAMES } = await import(new URL("parts/bodies.ts", dir));
const { PAIRS, faceLean, figureFor, headWidthAt, roomOf } = await import(new URL("parts/figure.ts", dir));

let failed = 0;
const check = (what, ok, detail = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "ok  " : "FAIL"} ${what}${detail === "" ? "" : `: ${detail}`}`);
};
const thrown = (run) => {
  try {
    run();
    return null;
  } catch (error) {
    return error.message;
  }
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const fixed = (value, places = 3) => Number(value.toFixed(places));

globalThis.window = { devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} };
globalThis.document = { documentElement: { addEventListener() {}, removeEventListener() {} } };
let nextFrame = null;
globalThis.requestAnimationFrame = (callback) => {
  nextFrame = callback;
  return 1;
};
globalThis.cancelAnimationFrame = () => {};

/** Shows a visi. `draw(n)` runs n frames at 60 a second and returns what the shader was last told, with the outline's bytes. */
function shown(visi, options = {}) {
  const uniforms = {};
  const set = (name, ...values) => {
    uniforms[name] = values.flat().map(Number);
  };
  const list = (name, values) => set(name, [...values]);
  const gl = new Proxy(
    {
      getShaderParameter: () => true,
      getProgramParameter: () => true,
      createShader: () => ({}),
      createProgram: () => ({}),
      getUniformLocation: (_program, name) => name,
      uniform1f: set,
      uniform2f: set,
      uniform3f: set,
      uniform4f: set,
      uniform2fv: list,
      uniform3fv: list,
      uniform4fv: list,
      texImage2D: (...values) => {
        uniforms.outline = [...values.at(-1)];
      },
    },
    { get: (target, key) => target[key] ?? (typeof key === "string" && /^[A-Z_0-9]+$/.test(key) ? 0 : () => {}) },
  );
  const canvas = { getContext: () => gl, clientWidth: 400, clientHeight: 400, width: 0, height: 0, getBoundingClientRect: () => ({ left: 0, top: 0 }) };
  const chance = Math.random;
  Math.random = () => 0.5;
  const view = mount(canvas, visi, options);
  // Each view keeps its own next frame.
  let frame = nextFrame;
  let index = 0;
  return {
    draw(count = 1) {
      Math.random = () => 0.5;
      for (let i = 0; i < count; i++) {
        frame(1000 + (1000 * index++) / 60);
        frame = nextFrame;
      }
      Math.random = chance;
      return structuredClone(uniforms);
    },
    destroy: view.destroy,
  };
}
const still = (options, feeling, activity = "idle", view = {}) => {
  const visi = createVisi(options);
  if (feeling) visi.feel(feeling);
  visi.load({ activity });
  return shown(visi, { still: true, ...view }).draw();
};

// A custom head with no numbers is the designed head.
{
  check("a custom head with no numbers is the designed head, on all 56 pairs", PAIRS.every(({ head, body }) => same(still({ head, body }), still({ head: { from: head }, body }))));
  check("a figure takes a custom head in place of its own", same(still({ figure: "keeper", head: { from: "drop", width: 1.2 } }), still({ head: { from: "drop", width: 1.2 }, body: "mountain" })));
  const state = createVisi({ figure: "visitor" }).state;
  check("a designed head has no shape of its own in the state, and the eyes and expressiveness are at their defaults", state.head === "capsule" && state.headShape === null && same(state.eyes, { size: 1, spacing: 1, colour: "#ffffff" }) && state.expressiveness === 1);
  const wide = still({ head: { from: "capsule", width: 1.2, height: 0.9 }, body: "slight" });
  const plain = still({ figure: "visitor" });
  check("width and height multiply the head's own", fixed(wide.uHead[0] / plain.uHead[0]) === 1.2 && fixed(wide.uHead[1] / plain.uHead[1]) === 0.9);
  check("loaf and every custom head swell by widening, and the other designed heads as before", HEAD_NAMES.every((head) => still({ head, body: "slight" }).uWidens[0] === (head === "loaf" ? 1 : 0) && still({ head: { from: head, width: 1.1 }, body: "slight" }).uWidens[0] === 1));
  const middle = (roundness) => headFor({ from: "capsule", width: 1, height: 1, roundness }).widths[480] / 0.105;
  check("roundness 0 is squarer than the designed head and 1 is an oval", middle(0) > middle(0.5) && middle(0.5) > middle(1) && Math.abs(middle(1) - Math.sqrt(1 - ((2 * 480) / 511 - 1) ** 2)) < 1e-9, [0, 0.5, 1].map((r) => fixed(middle(r))).join(", "));
}

// The calls.
{
  const options = { head: { from: "capsule", width: 1.2, height: 0.9, roundness: 0.7 }, body: "slight", eyes: { size: 1.1, spacing: 0.9, colour: "#2b1a26" }, expressiveness: 0.6 };
  const { from: design, ...shape } = options.head;
  const visi = createVisi(options);
  check("the state holds the name and the shape of a custom head apart", visi.state.head === design && same(visi.state.headShape, shape) && same(visi.state.eyes, options.eyes) && visi.state.expressiveness === 0.6);
  const saved = JSON.parse(JSON.stringify(visi.state));
  const other = createVisi({ figure: "warden" });
  other.load(saved);
  check("a state sent as JSON restores the custom character", same(other.state, visi.state));
  other.load({ head: "dome", headShape: { width: 1.3 } });
  check("a head's name and a shape load together", other.state.head === "dome" && same(other.state.headShape, { width: 1.3, height: 1, roundness: 0.5 }));
  other.load({ figure: "warden" });
  check("a head's name alone loads the designed head", other.state.head === "dome" && other.state.headShape === null);
  const plain = createVisi({ figure: "warden" });
  visi.load(plain.state);
  check("a state with a designed character takes the custom one away", same(visi.state, plain.state));
  const older = { ...plain.state };
  delete older.headShape;
  delete older.eyes;
  delete older.expressiveness;
  check("a state saved without eyes and expressiveness still loads", thrown(() => visi.load(older)) === null);
  visi.character({ head: { from: "loaf", height: 1.3 }, eyes: { size: 1.4 } });
  check("character() takes a custom head and eyes, and fills in the parts left out", visi.state.head === "loaf" && same(visi.state.headShape, { width: 1, height: 1.3, roundness: 0.5 }) && same(visi.state.eyes, { ...OWN_EYES, size: 1.4 }) && visi.state.body === "square");
  visi.character({ body: "column" });
  check("character() keeps the head and eyes it is not given", visi.state.head === "loaf" && visi.state.headShape.height === 1.3 && visi.state.eyes.size === 1.4 && visi.state.body === "column");
  visi.character({ head: "dome", eyes: {} });
  check("an empty eyes object gives back the head's own eyes", visi.state.head === "dome" && visi.state.headShape === null && same(visi.state.eyes, OWN_EYES));
  const given = { from: "big", width: 1.1 };
  const presets = createVisi({ figure: "visitor", presets: { mask: { head: given, eyes: { colour: "#000" }, expressiveness: 0.2 } } });
  presets.load("mask");
  given.width = 1.3;
  check("a preset sets a custom head, eyes and expressiveness, and the state keeps its own copy", presets.state.headShape.width === 1.1 && presets.state.eyes.colour === "#000" && presets.state.expressiveness === 0.2);

  const bad = [
    ["head.from left out", () => createVisi({ head: { width: 1.2 }, body: "slight" }), "head.from is undefined"],
    ["an unknown design", () => createVisi({ head: { from: "tall" }, body: "slight" }), 'head.from is "tall"'],
    ["an unknown part of a head", () => createVisi({ head: { from: "big", depth: 2 }, body: "slight" }), 'head has no part named "depth"'],
    ["a width that is a string", () => visi.character({ head: { from: "big", width: "wide" } }), 'head.width is "wide"'],
    ["a roundness that is NaN", () => visi.load({ head: { from: "big", roundness: NaN } }), "in load(), head.roundness is NaN"],
    ["a wrong shape in a state", () => visi.load({ ...visi.state, headShape: { width: "wide" } }), "in load(), headShape.width is \"wide\""],
    ["a shape beside a head that has its own", () => visi.load({ head: { from: "big" }, headShape: { width: 1.2 } }), "in load(), headShape needs head to be a name"],
    ["eyes that are a string", () => createVisi({ figure: "flame", eyes: "big" }), 'eyes is "big"'],
    ["an unknown part of the eyes", () => createVisi({ figure: "flame", eyes: { color: "#000" } }), 'eyes has no part named "color"'],
    ["a colour by name", () => createVisi({ figure: "flame", eyes: { colour: "black" } }), 'eyes.colour is "black"'],
    ["a wrong preset", () => createVisi({ figure: "flame", presets: { mask: { eyes: { size: null } } } }), 'in preset "mask", eyes.size is null'],
    ["expressiveness that is a string", () => createVisi({ figure: "flame", expressiveness: "low" }), 'expressiveness is "low"'],
  ];
  const before = visi.state;
  for (const [name, run, expected] of bad) check(`it throws for ${name}`, (thrown(run) ?? "").includes(expected), thrown(run) ?? "nothing was thrown");
  check("a refused call changes nothing", visi.state === before);
  const far = createVisi({ head: { from: "small", width: 9, height: -1, roundness: 7 }, body: "slight", eyes: { size: 9, spacing: 0 }, expressiveness: 4 }).state;
  check("a number past either end is brought back to it", same(far.headShape, { width: 1.4, height: 0.7, roundness: 1 }) && far.eyes.size === 1.6 && far.eyes.spacing === 0.6 && far.expressiveness === 1);
  const wide = createVisi({ head: { from: "loaf", width: 1.4 }, body: "slight" }).state.headShape;
  check("a head too wide for its height is made taller", fixed(wide.height) === 1.12 && fixed(createVisi({ head: { from: "loaf", height: 0.1 }, body: "slight" }).state.headShape.height) === 0.8, `loaf at width 1.4 is ${fixed(wide.height)} of its height`);
  check("capsule stops at 1.26 of its height, and every other head reaches 1.4", HEAD_NAMES.every((from) => fixed(createVisi({ head: { from, height: 2 }, body: "slight" }).state.headShape.height, 2) === (from === "capsule" ? 1.26 : 1.4)));
}

// The limits, at every corner of the ranges.
{
  const heads = HEAD_NAMES.flatMap((from) => HEAD_RANGE.width.flatMap((width) => HEAD_RANGE.height.flatMap((height) => [0, 0.5, 1].map((roundness) => ({ from, ...createVisi({ head: { from, width, height, roundness }, body: "slight" }).state.headShape })))));
  const eyes = EYE_RANGE.size.flatMap((size) => EYE_RANGE.spacing.map((spacing) => ({ size, spacing, colour: "#ffffff" })));
  const builds = heads.flatMap((head) => eyes.map((set) => ({ head, eyes: set })));

  const necks = heads.flatMap((head) => BODY_NAMES.map((body) => ({ room: roomOf(headFor(head)), figure: figureFor({ head, body }), body })));
  check("every neck ends inside every custom head", necks.every(({ room, figure }) => figure.neck <= room + 1e-9 && Math.abs(figure.body.at(-1) - figure.neck) < 1e-6), `the narrowest is ${fixed(Math.min(...necks.map(({ figure }) => figure.neck)))}`);
  check("a narrowed neck leaves the shoulders at their width", necks.every(({ figure, body }) => Math.abs(Math.max(...figure.body) - BODIES[body].widest) < 1e-6));

  let turn = 99;
  let edge = Infinity;
  let gap = Infinity;
  let crown = 0;
  let lean = 0;
  let side = 0;
  let wrong = 0;
  for (const build of builds) {
    const figure = figureFor({ ...build, body: "slight" });
    turn = Math.min(turn, figure.turn);
    const visi = createVisi({ ...build, body: "slight" });
    const view = shown(visi, { still: true });
    for (const feeling of FEELING_NAMES) {
      for (const activity of ["idle", "listening", "thinking"]) {
        visi.load({ feeling, activity });
        const u = view.draw();
        if (Object.values(u).some((values) => values.some((value) => !Number.isFinite(value)))) wrong++;
        const [x, y, halfWide, halfTall] = u.uEye;
        const [formWide, formTall, , uneven] = u.uEyeForm;
        const size = u.uEyeSize[0];
        const reach = halfWide * size * formWide * (1 + uneven);
        gap = Math.min(gap, x - 0.5 * halfWide * size * formWide * (2 + 0.6 * uneven));
        edge = Math.min(edge, headWidthAt(figure, y) - x - Math.abs(u.uGaze[0]) - reach);
        const tall = Math.abs(u.uGaze[1]) + halfTall * size * formTall * (1 + uneven);
        crown = Math.max(crown, (Math.abs(y) + tall) / u.uHead[1]);
        lean = Math.max(lean, faceLean(figure, x, y + tall), -faceLean(figure, x, y - tall));
        const [wide, half, pivot] = u.uHead;
        const root = u.uBody[0] - 0.13;
        const top = u.uLift[0] + root + (u.uReach[1] + pivot + (half - pivot) * u.uTall[0] - root) * u.uZoom[0];
        side = Math.max(side, top / ((0.5 * u.uRes[1]) / u.uUnit[0]), (wide * u.uWide[0] * u.uZoom[0]) / ((0.5 * u.uRes[0]) / u.uUnit[0]));
      }
    }
  }
  check(`${builds.length} characters at the corners, in every feeling and three activities, give the shader only numbers`, wrong === 0);
  check("the eyes stay on the face", edge > 0 && crown < 0.86, `${fixed(edge, 4)} units inside the edge at least, ${fixed(crown, 2)} of the half height at most`);
  check("the eyes stay off the parts of the face that lean far back", lean < 56, `${fixed(lean, 1)} degrees at most`);
  check("the eyes stay apart", gap > 0, `${fixed(gap, 4)} units from the middle line at least`);
  check("the head still turns 20 degrees to each side", turn > 20 - 0.2, fixed(turn, 1));
  check("the head stays on the canvas", side < 1, `${fixed(side, 2)} of the way to the edge at most`);
}

// A custom character in motion: its accents, its gaze, the ball and back, in both framings.
{
  for (const framing of ["bust", "face"]) {
    const visi = createVisi({ head: { from: "drop", width: 1.4, height: 1.4, roundness: 0 }, body: "mountain", eyes: { size: 1.6, spacing: 1.5 }, restingMood: "startled" });
    const view = shown(visi, { framing });
    let finite = true;
    const run = (frames) => {
      let last;
      for (let i = 0; i < frames; i++) {
        last = view.draw();
        finite &&= Object.values(last).every((values) => values.every(Number.isFinite));
      }
      return last;
    };
    visi.speak();
    const before = run(30).uTurn[1];
    visi.accent("hard-nod");
    const nod = run(8).uTurn[1];
    visi.form("ball");
    const ball = run(240).uBall[0];
    visi.form("figure");
    visi.character({ head: "small", eyes: {} });
    const back = run(240);
    const small = shown(createVisi({ head: "small", body: "mountain" }), { framing }).draw();
    check(`in ${framing} framing it nods, gathers into the ball and turns into a designed head`, finite && nod < before - 0.02 && ball === 1 && back.uBall[0] === 0 && same(back.outline, small.outline) && same(back.uEye, small.uEye));
  }
}

// The eyes' colour.
{
  const glow = (colour, activity) => still({ figure: "visitor", eyes: { colour } }, "calm", activity);
  const own = still({ figure: "visitor" }, "calm");
  check("white eyes are the designed eyes", same(glow("#ffffff"), own) && same(own.uEyeColour, [1, 1, 1]) && own.uGlow[0] > 0);
  const dark = glow("#2b1a26");
  check("dark eyes take their colour and give off no glow, speaking or not", same(dark.uEyeColour.map((value) => Math.round(value * 255)), [43, 26, 38]) && dark.uGlow[0] === 0 && glow("#2b1a26", "speaking").uGlow[0] === 0);
  check("pale eyes glow in their own colour", glow("#ffe08a").uGlow[0] === own.uGlow[0]);
  const visi = createVisi({ figure: "visitor" });
  const view = shown(visi);
  view.draw(5);
  visi.character({ eyes: { colour: "#000000" } });
  const part = view.draw(15);
  const end = view.draw(30);
  check("a new colour is eased in", part.uEyeColour[0] > 0 && part.uEyeColour[0] < 1 && end.uEyeColour[0] === 0);
}

// Expressiveness.
{
  const MOVED = ["uEyeSize", "uEyeForm", "uLids", "uGaze", "uTurn", "uReach", "uSag", "uWide", "uTall", "uChin", "uZoom"];
  const KEPT = ["uRamp", "uPatchColor", "uGlow", "uFur", "uFlow"];
  const pick = (uniforms, names) => names.map((name) => uniforms[name]);
  const at = (expressiveness, feeling, activity) => still({ figure: "flame", expressiveness }, feeling, activity);
  const rest = still({ figure: "flame" });
  check("expressiveness 1 is the look with the option left out", FEELING_NAMES.every((feeling) => same(at(1, feeling, "listening"), still({ figure: "flame" }, feeling, "listening"))));
  const lids = (uniforms) => pick(uniforms, MOVED).flat().map((value, i) => (i >= 5 && i < 9 && i % 2 === 1 ? Math.min(value, 1.5) : value));
  const near = (a, b) => a.every((value, i) => Math.abs(value - b[i]) < 1e-9);
  const calm = FEELING_NAMES.every((feeling) => ["idle", "listening", "thinking"].every((activity) => near(lids(at(0, feeling, activity)), lids(rest))));
  check("at 0 every feeling and activity has neutral's face, head and shoulders", calm);
  check("at 0 nothing grows out of the head", at(0, "angry").uBlobs[0] === 0 && at(0.5, "angry").uBlobs[0] === 1);
  check("the colours, the glow and the spikes are the same at 0 and at 1", FEELING_NAMES.every((feeling) => same(pick(at(0, feeling, "speaking"), KEPT), pick(at(1, feeling, "speaking"), KEPT))));
  const lid = [0, 0.25, 0.5, 0.75, 1].map((strength) => at(strength, "angry").uLids[0]);
  check("a lid comes down evenly with the strength", lid.every((value, i) => i === 0 || Math.abs(lid[i - 1] - value - (lid[0] - lid[4]) / 4) < 1e-9), lid.map((value) => fixed(value, 2)).join(", "));

  const visi = createVisi({ figure: "flame", expressiveness: 0, restingMood: "delighted" });
  const view = shown(visi);
  let shut = 1;
  let moved = 0;
  const before = view.draw(2);
  for (let i = 0; i < 300; i++) {
    const now = view.draw();
    shut = Math.min(shut, now.uOpen[0]);
    moved = Math.max(moved, Math.abs(now.uReach[1] - before.uReach[1]));
  }
  check("at 0 it still blinks and looks, and does not bounce", shut < 0.2 && shown(visi, { target: { x: 0.5, y: 0 } }).draw().uTurn[0] > 0.1 && moved < 1e-6, `eyes ${fixed(shut, 2)} open at the least`);
  visi.speak();
  const nod = view.draw(20).uTurn[1];
  visi.accent("hard-nod");
  let tipped = 0;
  for (let i = 0; i < 20; i++) tipped = Math.max(tipped, nod - view.draw().uTurn[1]);
  check("at 0 an accent keeps its size", tipped > 0.03, fixed(tipped));

  const set = createVisi({ figure: "flame" });
  let heard = 0;
  set.subscribe(() => heard++);
  set.setExpressiveness(0.3);
  check("setExpressiveness changes it and tells the listeners", set.state.expressiveness === 0.3 && heard === 1);
  set.setExpressiveness(4);
  check("setExpressiveness brings a number past either end back to it", set.state.expressiveness === 1);
  check("setExpressiveness throws for anything but a number", [undefined, NaN, "low"].every((value) => (thrown(() => set.setExpressiveness(value)) ?? "").includes("setExpressiveness() was given")) && set.state.expressiveness === 1);

  const eased = createVisi({ figure: "flame", restingMood: "angry" });
  const loop = shown(eased);
  const full = loop.draw(5).uLids[0];
  eased.setExpressiveness(0);
  const first = loop.draw().uLids[0];
  const last = loop.draw(180).uLids[0];
  check("a change of expressiveness is eased in", first - full < 0.2 * (last - full) && last === 1.5, `${fixed(full, 2)}, ${fixed(first, 2)} a frame later, ${fixed(last, 2)} in the end`);
}

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
