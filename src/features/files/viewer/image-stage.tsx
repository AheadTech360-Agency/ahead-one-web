"use client";

import { Maximize, RotateCw, ZoomIn, ZoomOut } from "lucide-react";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { ViewerButton as IconButton } from "./viewer-button";
import { Spinner } from "@/ui/spinner";
import { PanZoomEngine } from "./pan-zoom-engine";
import { prefersReducedMotion } from "./use-signed-url";
import { zoomPercent } from "./zoom-math";

export type ImageStageHandle = {
  zoomIn: () => void;
  zoomOut: () => void;
  fit: () => void;
  actual: () => void;
  rotate: () => void;
};

const tool =
  "text-white/80 hover:bg-white/12 hover:text-white active:bg-white/20 focus-visible:outline-white disabled:opacity-40";

/**
 * One picture you can zoom (wheel, ctrl+wheel or trackpad pinch, two-finger pinch, double-click or
 * double-tap), drag when zoomed, rotate, and flick sideways to leave. `touch-action: none` applies to
 * this stage only, so the rest of the page keeps its normal browser zoom.
 */
export const ImageStage = forwardRef<
  ImageStageHandle,
  { src: string; alt: string; onSwipe?: (dir: -1 | 1) => void; onFailed?: () => void }
>(function ImageStage({ src, alt, onSwipe, onFailed }, ref) {
  const stageRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [engine] = useState(() => new PanZoomEngine());
  const [status, setStatus] = useState<"loading" | "ready">("loading");
  const [zoom, setZoom] = useState({ scale: 1, fit: 1 });
  const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    engine.onSwipe = onSwipe;
    engine.reducedMotion = prefersReducedMotion;
    engine.onZoom = (scale, fit) => setZoom((z) => (z.scale === scale && z.fit === fit ? z : { scale, fit }));
  }, [engine, onSwipe]);

  useEffect(() => {
    const stage = stageRef.current;
    const img = imgRef.current;
    if (!stage || !img) return;
    return engine.attach(stage, img);
  }, [engine]);

  useImperativeHandle(
    ref,
    () => ({
      zoomIn: () => engine.zoomStep(1),
      zoomOut: () => engine.zoomStep(-1),
      fit: () => engine.zoomFit(),
      actual: () => engine.zoomActual(),
      rotate: () => engine.rotate(),
    }),
    [engine],
  );

  const atFit = zoom.scale <= zoom.fit * 1.02;
  const pct = zoomPercent(zoom.scale);

  return (
    <div className="relative size-full min-h-0 overflow-hidden">
      <div
        ref={stageRef}
        data-testid="image-stage"
        role="group"
        aria-label={`${alt}. Scroll or pinch to zoom, double-click to switch between fit, 100 percent and 200 percent, drag to move when zoomed.`}
        className="absolute inset-0 touch-none select-none overflow-hidden data-[zoomed=1]:cursor-grab data-[zoomed=1]:active:cursor-grabbing"
      >
        {/* Signed, short-lived storage URL: next/image can't optimise it. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={imgRef}
          src={src}
          alt={alt}
          draggable={false}
          decoding="async"
          onLoad={(e) => {
            const el = e.currentTarget;
            const size = { w: el.naturalWidth, h: el.naturalHeight };
            setNatural(size);
            engine.setNatural(size);
            setStatus("ready");
          }}
          onError={onFailed}
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            width: natural?.w,
            height: natural?.h,
            marginLeft: natural ? -natural.w / 2 : 0,
            marginTop: natural ? -natural.h / 2 : 0,
            maxWidth: "none",
            transformOrigin: "50% 50%",
            willChange: "transform",
            opacity: status === "ready" ? 1 : 0,
          }}
        />
      </div>
      {status === "loading" && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-white/80">
          <Spinner size={22} label="Loading image" />
        </div>
      )}
      {status === "ready" && (
        <div
          role="toolbar"
          aria-label="Zoom and rotate"
          className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-lg bg-black/55 p-1 backdrop-blur-sm"
        >
          <IconButton label="Zoom out" shortcut={["-"]} size="sm" className={tool} onClick={() => engine.zoomStep(-1)} disabled={atFit}>
            <ZoomOut aria-hidden />
          </IconButton>
          <button
            type="button"
            onClick={() => engine.togglePreset()}
            aria-label={`Zoom ${pct} percent. Switch between fit, 100 percent and 200 percent`}
            className={cn("h-7 min-w-12 rounded-sm px-1.5 text-12 tabular text-white/85 hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-white")}
          >
            {pct}%
          </button>
          <IconButton label="Zoom in" shortcut={["+"]} size="sm" className={tool} onClick={() => engine.zoomStep(1)}>
            <ZoomIn aria-hidden />
          </IconButton>
          <span className="mx-0.5 h-4 w-px bg-white/20" aria-hidden />
          <IconButton label="Fit to screen" shortcut={["0"]} size="sm" className={tool} onClick={() => engine.zoomFit()} disabled={atFit}>
            <Maximize aria-hidden />
          </IconButton>
          <button
            type="button"
            onClick={() => engine.zoomActual()}
            aria-label="Actual size, 100 percent"
            title="Actual size (1)"
            className="h-7 rounded-sm px-1.5 text-12 font-medium text-white/85 hover:bg-white/12 focus-visible:outline-2 focus-visible:outline-white"
          >
            1:1
          </button>
          <IconButton label="Rotate" shortcut={["R"]} size="sm" className={tool} onClick={() => engine.rotate()}>
            <RotateCw aria-hidden />
          </IconButton>
        </div>
      )}
    </div>
  );
});
