import { useEffect, useState } from "react";
import { snapshotEngine, type SnapshotSpec } from "../engine/snapshots.ts";

type ThumbnailProps = {
  spec: SnapshotSpec;
  alt: string;
  className?: string;
  /** An image to show until the render is ready. */
  placeholder?: string;
};

/** Renders a cached WebGL snapshot of a visi character/feeling/pose using the shared offscreen renderer. */
export function Thumbnail({ spec, alt, className, placeholder }: ThumbnailProps) {
  const serialized = JSON.stringify(spec);
  const [src, setSrc] = useState<string>(() => snapshotEngine.getCached(spec) ?? "");

  useEffect(() => {
    let active = true;
    const cached = snapshotEngine.getCached(spec);
    if (cached) {
      setSrc(cached);
      return;
    }
    // While a slider is dragged the spec changes on every move. Only the one it stops on is worth rendering.
    const job = new AbortController();
    const timer = setTimeout(
      () => {
        snapshotEngine.render(spec, job.signal).then((url) => {
          if (active && url) setSrc(url);
        });
      },
      src ? 120 : 0,
    );
    return () => {
      active = false;
      clearTimeout(timer);
      job.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serialized]);

  const shown = src || placeholder;
  if (!shown) {
    return (
      <div
        className={className}
        aria-label={alt}
        style={{
          width: "100%",
          height: "100%",
          background: "radial-gradient(circle, rgba(148,163,184,0.16), transparent 70%)",
        }}
      />
    );
  }

  return <img src={shown} alt={alt} className={className} draggable={false} />;
}
