"use client";

import { useEffect, useRef, useSyncExternalStore, type CSSProperties } from "react";
import { rgbFrom } from "../core/colours.ts";
import { shineOf } from "../core/parts/figure.ts";
import { mount, type MountOptions, type Mounted } from "../core/render.ts";
import type { VisiState, VisiStore } from "../core/state.ts";

const REDUCED = "(prefers-reduced-motion: reduce)";

function watchMotion(onChange: () => void) {
  const media = window.matchMedia(REDUCED);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

type Props = Pick<MountOptions, "target" | "framing" | "still"> & {
  visi: VisiStore;
  className?: string;
  style?: CSSProperties;
  /** What a screen reader says the canvas is. When left out it says whether the eyes glow or are dark. */
  label?: string;
};

/** The label when an app gives none. */
const labelOf = ({ eyes }: VisiState) => (shineOf(rgbFrom(eyes.colour, "eyes.colour")) > 0 ? "A figure with two glowing eyes" : "A figure with two dark eyes");

/** Shows a visi. The canvas fills its box and is clear where the figure is not. */
export function Visi({ visi, target, framing, still, className, style, label }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mounted = useRef<Mounted | null>(null);
  const reduced = useSyncExternalStore(
    watchMotion,
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
  // A label only changes with the eyes, so other changes of state do not render this again.
  const own = () => labelOf(visi.state);
  const described = useSyncExternalStore(visi.subscribe, own, own);
  // Reduced motion gets each state as a still.
  const options: MountOptions = { target, framing, still: still || reduced };
  const live = useRef(options);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      mounted.current = mount(canvas, visi, live.current);
    } catch (error) {
      // No WebGL, or a shader that failed. The canvas stays clear.
      console.error(error);
      return;
    }
    return () => {
      mounted.current?.destroy();
      mounted.current = null;
    };
  }, [visi]);

  useEffect(() => {
    live.current = options;
    mounted.current?.update(options);
  });

  return <canvas ref={canvasRef} role="img" aria-label={label ?? described} className={className} style={{ display: "block", width: "100%", height: "100%", touchAction: "none", ...style }} />;
}

/** A visi's state, kept up to date. */
export function useVisi(visi: VisiStore): VisiState {
  return useSyncExternalStore(
    visi.subscribe,
    () => visi.state,
    () => visi.state,
  );
}
