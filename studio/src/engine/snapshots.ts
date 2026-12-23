import { createVisi, type Activity, type BodyName, type Colours, type FeelingName, type Form, type HeadName, type Pad, type Vec, type VisiStore } from "visi-react";
import { mount, type Mounted } from "@visi-core/render.ts";
import type { Params } from "@visi-core/data.ts";
import type { Framing, PhotoSettings } from "../types.ts";

export type SnapshotSpec = {
  head: HeadName;
  body: BodyName;
  feeling?: FeelingName | Pad | null;
  activity?: Activity;
  form?: Form;
  spikiness?: number;
  framing?: Framing;
  target?: Vec | null;
  colours?: Colours;
  params?: Partial<Params>;
  size?: number;
};

type QueueJob = {
  key: string;
  spec: SnapshotSpec;
  resolve: (dataUrl: string) => void;
  /** One for each caller waiting. The job is dropped once all of them have gone. */
  waiting: (AbortSignal | undefined)[];
};

const CACHE_LIMIT = 350;

function keyFor(spec: SnapshotSpec): string {
  return JSON.stringify([
    spec.head,
    spec.body,
    spec.feeling ?? "calm",
    spec.activity ?? "idle",
    spec.form ?? "figure",
    Number((spec.spikiness ?? 0.3).toFixed(2)),
    spec.framing ?? "bust",
    spec.target ? [Number(spec.target.x.toFixed(2)), Number(spec.target.y.toFixed(2))] : null,
    spec.colours ?? null,
    spec.params ?? null,
    spec.size ?? 128,
  ]);
}

function waitFrames(count = 2): Promise<void> {
  return new Promise((resolve) => {
    let left = count;
    const tick = () => {
      left -= 1;
      if (left <= 0) resolve();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

class SnapshotEngine {
  private canvas: HTMLCanvasElement | null = null;
  private mounted: Mounted | null = null;
  private store: VisiStore | null = null;
  private currentColoursKey = "";
  private currentSize = 128;
  private cache = new Map<string, string>();
  private inFlight = new Map<string, { promise: Promise<string>; waiting: QueueJob["waiting"] }>();
  private queue: QueueJob[] = [];
  private draining = false;

  private ensureCanvas(cssSize: number): HTMLCanvasElement {
    if (!this.canvas) {
      const c = document.createElement("canvas");
      c.style.position = "fixed";
      c.style.left = "-99999px";
      c.style.top = "-99999px";
      c.style.visibility = "hidden";
      c.style.pointerEvents = "none";
      c.style.width = `${cssSize}px`;
      c.style.height = `${cssSize}px`;
      document.body.appendChild(c);
      // Pre-create WebGL context with preserveDrawingBuffer so toDataURL always reads pixels cleanly.
      c.getContext("webgl", { antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: true });
      this.canvas = c;
      this.currentSize = cssSize;
    } else if (this.currentSize !== cssSize) {
      this.canvas.style.width = `${cssSize}px`;
      this.canvas.style.height = `${cssSize}px`;
      this.currentSize = cssSize;
    }
    return this.canvas;
  }

  getCached(spec: SnapshotSpec): string | null {
    return this.cache.get(keyFor(spec)) ?? null;
  }

  /** Resolves to "" when the render fails, or when `signal` aborts before its turn comes. */
  render(spec: SnapshotSpec, signal?: AbortSignal): Promise<string> {
    const key = keyFor(spec);
    const hit = this.cache.get(key);
    if (hit) return Promise.resolve(hit);
    const pending = this.inFlight.get(key);
    if (pending) {
      pending.waiting.push(signal);
      return pending.promise;
    }

    const waiting: QueueJob["waiting"] = [signal];
    const promise = new Promise<string>((resolve) => {
      this.queue.push({ key, spec, resolve, waiting });
    });
    this.inFlight.set(key, { promise, waiting });
    this.drain();
    return promise;
  }

  private async drain() {
    if (this.draining) return;
    this.draining = true;
    try {
      while (this.queue.length > 0) {
        const job = this.queue.shift()!;
        const { key, spec, resolve, waiting } = job;
        if (waiting.every((signal) => signal?.aborted)) {
          this.inFlight.delete(key);
          resolve("");
          continue;
        }
        const cached = this.cache.get(key);
        if (cached) {
          this.inFlight.delete(key);
          resolve(cached);
          continue;
        }
        try {
          const url = await this.captureSingle(spec);
          if (this.cache.size >= CACHE_LIMIT) {
            const firstKey = this.cache.keys().next().value;
            if (firstKey) this.cache.delete(firstKey);
          }
          this.cache.set(key, url);
          resolve(url);
        } catch {
          resolve("");
        } finally {
          this.inFlight.delete(key);
        }
      }
    } finally {
      this.draining = false;
    }
  }

  private async captureSingle(spec: SnapshotSpec): Promise<string> {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetPx = spec.size ?? 128;
    const cssSize = Math.max(32, Math.round(targetPx / dpr));
    const canvas = this.ensureCanvas(cssSize);

    const coloursKey = JSON.stringify(spec.colours ?? null);
    if (!this.store || !this.mounted || this.currentColoursKey !== coloursKey) {
      this.mounted?.destroy();
      this.store = createVisi({
        head: spec.head,
        body: spec.body,
        restingMood: "calm",
        spikiness: spec.spikiness ?? 0.3,
        followPointer: false,
        ballWhileWorking: false,
        colours: spec.colours,
      });
      this.currentColoursKey = coloursKey;
      this.mounted = mount(canvas, this.store, {
        still: true,
        framing: spec.framing ?? "bust",
        target: spec.target ?? null,
        params: spec.params,
      });
    }

    this.store.character({ head: spec.head, body: spec.body });
    this.store.setSpikiness(spec.spikiness ?? 0.3);
    this.store.feel(spec.feeling === undefined ? "calm" : spec.feeling);
    const act = spec.activity ?? "idle";
    if (act === "idle") this.store.idle();
    else if (act === "listening") this.store.listen();
    else if (act === "thinking") this.store.think();
    else if (act === "speaking") this.store.speak();
    else this.store.work();
    this.store.form(spec.form ?? "figure");
    this.mounted.update({
      still: true,
      framing: spec.framing ?? "bust",
      target: spec.target ?? null,
      params: spec.params,
    });

    await waitFrames(2);
    return canvas.toDataURL("image/png");
  }
}

export const snapshotEngine = new SnapshotEngine();

function drawRoundedRectPath(ctx: CanvasRenderingContext2D, size: number, radiusPct: number) {
  const r = Math.min(size / 2, (radiusPct / 100) * size);
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(size - r, 0);
  ctx.quadraticCurveTo(size, 0, size, r);
  ctx.lineTo(size, size - r);
  ctx.quadraticCurveTo(size, size, size - r, size);
  ctx.lineTo(r, size);
  ctx.quadraticCurveTo(0, size, 0, size - r);
  ctx.lineTo(0, r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.closePath();
}

function drawBackground(ctx: CanvasRenderingContext2D, size: number, settings: PhotoSettings) {
  if (settings.bgStyle === "transparent") return;
  if (settings.bgStyle === "solid") {
    ctx.fillStyle = settings.bgColor1;
    ctx.fillRect(0, 0, size, size);
    return;
  }
  if (settings.bgStyle === "linear") {
    const rad = ((settings.bgAngle - 90) * Math.PI) / 180;
    const cx = size / 2;
    const cy = size / 2;
    const half = size * 0.72;
    const grad = ctx.createLinearGradient(
      cx - Math.cos(rad) * half,
      cy - Math.sin(rad) * half,
      cx + Math.cos(rad) * half,
      cy + Math.sin(rad) * half,
    );
    grad.addColorStop(0, settings.bgColor1);
    grad.addColorStop(1, settings.bgColor2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    return;
  }
  const grad = ctx.createRadialGradient(size * 0.5, size * 0.45, size * 0.04, size * 0.5, size * 0.5, size * 0.72);
  grad.addColorStop(0, settings.bgColor1);
  grad.addColorStop(1, settings.bgColor2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
}

/** High-resolution PNG/WebP Photo Mode capture using the real visi WebGL shader. */
export async function captureHighResPhoto(
  spec: Omit<SnapshotSpec, "size">,
  settings: PhotoSettings,
): Promise<Blob> {
  const res = settings.resolution;
  const avatarDataUrl = await snapshotEngine.render({ ...spec, framing: settings.framing, size: res });
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("Failed to load avatar render"));
    img.src = avatarDataUrl;
  });

  const out = document.createElement("canvas");
  out.width = res;
  out.height = res;
  const ctx = out.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");

  ctx.save();
  if (settings.radius > 0) {
    drawRoundedRectPath(ctx, res, settings.radius);
    ctx.clip();
  }
  drawBackground(ctx, res, settings);

  const scale = settings.zoom / 100;
  const drawSize = res * scale;
  const dx = (res - drawSize) / 2 + (settings.offsetX / 100) * res;
  const dy = (res - drawSize) / 2 + (settings.offsetY / 100) * res;
  ctx.drawImage(img, dx, dy, drawSize, drawSize);
  ctx.restore();

  const mime = settings.format === "webp" ? "image/webp" : "image/png";
  return new Promise<Blob>((resolve, reject) => {
    out.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Export failed"))),
      mime,
      0.96,
    );
  });
}

/** Records a live animated WebM clip directly from the active stage WebGL canvas with Photo Mode styling. */
export async function recordPhotoWebM(
  sourceCanvas: HTMLCanvasElement,
  settings: PhotoSettings,
  durationMs = 3000,
): Promise<Blob> {
  if (typeof MediaRecorder === "undefined") {
    throw new Error("MediaRecorder is not supported in this browser");
  }
  const size = Math.min(settings.resolution, 1024);
  const out = document.createElement("canvas");
  out.width = size;
  out.height = size;
  const ctx = out.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");

  const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : "video/webm";

  const stream = out.captureStream(30);
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_500_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  let running = true;
  const drawFrame = () => {
    if (!running) return;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    if (settings.radius > 0) {
      drawRoundedRectPath(ctx, size, settings.radius);
      ctx.clip();
    }
    drawBackground(ctx, size, settings);
    const scale = settings.zoom / 100;
    const drawSize = size * scale;
    const dx = (size - drawSize) / 2 + (settings.offsetX / 100) * size;
    const dy = (size - drawSize) / 2 + (settings.offsetY / 100) * size;
    ctx.drawImage(sourceCanvas, dx, dy, drawSize, drawSize);
    ctx.restore();
    requestAnimationFrame(drawFrame);
  };

  const done = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      running = false;
      resolve(new Blob(chunks, { type: mimeType }));
    };
  });

  recorder.start();
  drawFrame();
  await new Promise((r) => setTimeout(r, durationMs));
  recorder.stop();
  return done;
}
