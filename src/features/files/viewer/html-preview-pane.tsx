"use client";

import { Hand, Info, Maximize, MousePointer2, RotateCw, TriangleAlert, X, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Spinner } from "@/ui/spinner";
import { buildSrcdoc, DEVICE_PRESETS, previewSandbox, scanAssets, virtualHeight, virtualWidth, type AssetScan } from "./html-doc";
import { Segmented, Switch } from "./html-ui";
import { ViewerButton as IconButton } from "./viewer-button";
import { clampPan, clampScale, fitScale, pinchView, stepScale, viewTransform, wheelFactor, zoomBy, zoomPercent, type Point, type View } from "./zoom-math";

type Tool = "interact" | "hand";

/**
 * The rendered page. The file goes into a sandboxed iframe (no scripts unless the user opts in, never the
 * app's origin) at a virtual width, scaled with a CSS transform. An overlay sits over the iframe while the
 * hand tool is on (or Ctrl is held), because an iframe swallows every pointer and wheel event over it.
 */
export function HtmlPreviewPane({ source, title, scripts, onScripts }: { source: string; title: string; scripts: boolean; onScripts: (v: boolean) => void }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [pane, setPane] = useState({ w: 0, h: 0 });
  const [presetId, setPresetId] = useState<(typeof DEVICE_PRESETS)[number]["id"]>("auto");
  const [zoom, setZoom] = useState<number | "fit">("fit");
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [tool, setTool] = useState<Tool>("interact");
  const [armed, setArmed] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [loadInfo, setLoadInfo] = useState({ instance: "", n: 0 });
  const [noticeOpen, setNoticeOpen] = useState(true);

  const srcdoc = useMemo(() => buildSrcdoc(source, scripts), [source, scripts]);
  const assets = useMemo(() => scanAssets(source), [source]);
  // Each iframe instance loads once. A second load means a link tried to leave the file and the app's CSP blocked it.
  const instance = `${scripts}:${nonce}`;
  const loads = loadInfo.instance === instance ? loadInfo.n : 0;
  const loaded = loads > 0;
  const navBlocked = loads > 1;

  const preset = DEVICE_PRESETS.find((p) => p.id === presetId)!;
  const W = virtualWidth(preset, pane.w);
  const fit = fitScale({ w: W, h: 1 }, { w: pane.w, h: Math.max(pane.h, 1) });
  const H = virtualHeight(pane.h, fit);
  const scale = zoom === "fit" ? fit : clampScale(zoom, fit);
  const content = { w: W, h: H };
  const pos = clampPan(pan, scale, content, pane);
  const atFit = scale <= fit * 1.001;

  // The latest numbers for the native event handlers.
  const live = useRef({ scale, fit, pos, content, pane });
  useLayoutEffect(() => {
    live.current = { scale, fit, pos, content, pane };
  });

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const read = () => setPane((p) => (p.w === el.clientWidth && p.h === el.clientHeight ? p : { w: el.clientWidth, h: el.clientHeight }));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  function apply(v: View) {
    const { fit: f } = live.current;
    setZoom(v.scale <= f * 1.001 ? "fit" : v.scale);
    setPan({ x: v.x, y: v.y });
  }
  const current = (): View => ({ ...live.current.pos, scale: live.current.scale });
  function zoomAt(factor: number, anchor: Point) {
    const l = live.current;
    apply(zoomBy(current(), factor, anchor, l.fit, l.content, l.pane));
  }
  function zoomTo(next: number) {
    const l = live.current;
    zoomAt(clampScale(next, l.fit) / l.scale, { x: 0, y: 0 });
  }
  const zoomIn = () => zoomTo(stepScale(live.current.scale, 1, live.current.fit));
  const zoomOut = () => zoomTo(stepScale(live.current.scale, -1, live.current.fit));
  const toFit = () => {
    setZoom("fit");
    setPan({ x: 0, y: 0 });
  };

  // While Ctrl (or Command) is held and the preview is on screen, the overlay takes the wheel so Ctrl and wheel zooms the page.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if ((e.key === "Control" || e.key === "Meta") && stageRef.current?.offsetParent) setArmed(true);
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === "Control" || e.key === "Meta") setArmed(false);
    };
    const off = () => setArmed(false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", off);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", off);
    };
  }, []);

  const overlayOn = tool === "hand" || armed;

  // Wheel (needs a non-passive listener), drag and pinch on the overlay.
  useEffect(() => {
    const el = overlayRef.current;
    if (!el) return;
    const centre = (clientX: number, clientY: number): Point => {
      const r = el.getBoundingClientRect();
      return { x: clientX - r.left - r.width / 2, y: clientY - r.top - r.height / 2 };
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const l = live.current;
      if (e.ctrlKey || e.metaKey) {
        zoomAt(wheelFactor(e.deltaY, e.deltaMode, true), centre(e.clientX, e.clientY));
      } else {
        const px = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
        const p = clampPan({ x: l.pos.x - e.deltaX * px, y: l.pos.y - e.deltaY * px }, l.scale, l.content, l.pane);
        setPan(p);
      }
    };
    const pointers = new Map<number, Point>();
    let drag: { from: Point; start: Point } | null = null;
    let pinch: { start: View; mid: Point; dist: number } | null = null;
    const two = () => {
      const [a, b] = [...pointers.values()];
      return { mid: centre((a!.x + b!.x) / 2, (a!.y + b!.y) / 2), dist: Math.hypot(a!.x - b!.x, a!.y - b!.y) };
    };
    const onDown = (e: PointerEvent) => {
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        drag = null;
        pinch = { start: current(), ...two() };
      } else if (pointers.size === 1) {
        drag = { from: { x: e.clientX, y: e.clientY }, start: { ...live.current.pos } };
        el.dataset.dragging = "1";
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const l = live.current;
      if (pinch && pointers.size === 2) {
        const t = two();
        apply(pinchView(pinch.start, pinch.mid, pinch.dist, t.mid, t.dist, l.fit, l.content, l.pane));
      } else if (drag) {
        setPan(clampPan({ x: drag.start.x + e.clientX - drag.from.x, y: drag.start.y + e.clientY - drag.from.y }, l.scale, l.content, l.pane));
      }
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      pinch = null;
      drag = null;
      if (pointers.size === 0) delete el.dataset.dragging;
      else if (pointers.size === 1) {
        const [p] = [...pointers.values()];
        drag = { from: p!, start: { ...live.current.pos } };
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
    };
    // The handlers read live state through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === "+" || e.key === "=") zoomIn();
    else if (e.key === "-" || e.key === "_") zoomOut();
    else if (e.key === "0") toFit();
    else if (e.key === "1") zoomTo(1);
    else return;
    e.preventDefault();
  }

  const pct = zoomPercent(scale);
  const notes = noticeText(assets);

  return (
    <div className="flex size-full min-h-0 flex-col bg-surface text-fg" data-testid="html-preview" onKeyDown={onKeyDown}>
      <div role="toolbar" aria-label="Preview controls" className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border-subtle px-2 py-1.5">
        <div role="group" aria-label="Mouse tool" className="inline-flex gap-0.5">
          <IconButton label="Interact with the page" size="sm" aria-pressed={tool === "interact"} className={tool === "interact" ? "bg-active text-fg" : ""} onClick={() => setTool("interact")}>
            <MousePointer2 aria-hidden />
          </IconButton>
          <IconButton label="Hand tool: drag to move, pinch or Ctrl and wheel to zoom" size="sm" aria-pressed={tool === "hand"} className={tool === "hand" ? "bg-active text-fg" : ""} onClick={() => setTool("hand")}>
            <Hand aria-hidden />
          </IconButton>
        </div>
        <div role="group" aria-label="Zoom" className="inline-flex items-center gap-0.5">
          <IconButton label="Zoom out" shortcut={["-"]} size="sm" onClick={zoomOut} disabled={atFit}>
            <ZoomOut aria-hidden />
          </IconButton>
          <button
            type="button"
            onClick={() => (atFit ? zoomTo(1) : toFit())}
            aria-label={`Zoom ${pct} percent. Switch between fit and 100 percent`}
            className="h-7 min-w-11 rounded-sm px-1 text-12 text-fg-muted tabular hover:bg-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-ring"
          >
            {pct}%
          </button>
          <IconButton label="Zoom in" shortcut={["+"]} size="sm" onClick={zoomIn}>
            <ZoomIn aria-hidden />
          </IconButton>
          <IconButton label="Fit to pane" shortcut={["0"]} size="sm" onClick={toFit} disabled={atFit && pos.x === 0 && pos.y === 0}>
            <Maximize aria-hidden />
          </IconButton>
          <button
            type="button"
            onClick={() => zoomTo(1)}
            aria-label="Actual size, 100 percent"
            title="Actual size (1)"
            className="h-7 rounded-sm px-1.5 text-12 font-medium text-fg-muted hover:bg-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-ring"
          >
            1:1
          </button>
        </div>
        <Segmented
          label="Page width"
          value={presetId}
          onChange={(v) => {
            setPresetId(v);
            toFit();
          }}
          options={DEVICE_PRESETS.map((p) => ({ value: p.id, label: p.label, title: p.width ? `${p.label}, ${p.width} pixels wide` : "Fit the pane width" }))}
        />
        <IconButton label="Reload preview" size="sm" onClick={() => setNonce((n) => n + 1)}>
          <RotateCw aria-hidden />
        </IconButton>
        <Switch checked={scripts} onChange={onScripts} className="ml-auto">
          Run scripts
        </Switch>
      </div>
      {scripts && (
        <p role="alert" className="flex items-start gap-2 border-b border-border-subtle bg-surface-sunken px-3 py-1.5 text-12 text-warning-text">
          <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
          Scripts in this file will run in an isolated sandbox without access to your account.
        </p>
      )}
      {navBlocked && (
        <p role="alert" data-testid="html-nav-notice" className="flex items-center gap-2 border-b border-border-subtle bg-surface-sunken px-3 py-1.5 text-12 text-fg-muted">
          <Info className="size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">A link in this page tried to open another page. Links to other pages are blocked in the preview.</span>
          <button type="button" onClick={() => setNonce((n) => n + 1)} className="shrink-0 rounded-xs font-medium text-accent-text underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring">
            Reload
          </button>
        </p>
      )}
      {notes && noticeOpen && (
        <p role="note" data-testid="html-assets-notice" className="flex items-start gap-2 border-b border-border-subtle bg-surface-sunken px-3 py-1.5 text-12 text-fg-muted">
          <Info className="mt-px size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">{notes}</span>
          <button type="button" aria-label="Dismiss notice" onClick={() => setNoticeOpen(false)} className="shrink-0 rounded-xs text-fg-faint hover:text-fg focus-visible:outline-2 focus-visible:outline-ring">
            <X className="size-3.5" aria-hidden />
          </button>
        </p>
      )}
      <div
        ref={stageRef}
        tabIndex={0}
        role="group"
        aria-label="Rendered page. Plus and minus zoom, 0 fits. Use the hand tool to drag when zoomed."
        data-testid="html-stage"
        data-scale={scale.toFixed(3)}
        className="relative min-h-0 flex-1 touch-none overflow-hidden bg-surface-sunken outline-offset-[-2px] focus-visible:outline-2 focus-visible:outline-ring"
      >
        <div
          data-testid="html-canvas"
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            width: W,
            height: H,
            marginLeft: -W / 2,
            marginTop: -H / 2,
            transformOrigin: "50% 50%",
            transform: viewTransform({ ...pos, scale }, 0),
            willChange: "transform",
          }}
          className="bg-white shadow-md"
        >
          <iframe
            key={instance}
            title={`Preview of ${title}`}
            srcDoc={srcdoc}
            sandbox={previewSandbox(scripts)}
            referrerPolicy="no-referrer"
            allow=""
            onLoad={() => setLoadInfo((i) => ({ instance, n: i.instance === instance ? i.n + 1 : 1 }))}
            data-testid="html-frame"
            style={{ width: "100%", height: "100%", border: 0, background: "#fff", colorScheme: "light" }}
          />
        </div>
        <div
          ref={overlayRef}
          data-testid="html-overlay"
          data-active={overlayOn ? "1" : "0"}
          className={overlayOn ? "absolute inset-0 z-[1] cursor-grab touch-none data-[dragging=1]:cursor-grabbing" : "pointer-events-none absolute inset-0 touch-none"}
        />
        {!loaded && (
          <div role="status" className="pointer-events-none absolute inset-0 z-[2] flex items-center justify-center bg-surface-sunken/70 text-fg-muted">
            <Spinner size={20} label="Rendering page" />
          </div>
        )}
      </div>
    </div>
  );
}

function noticeText(a: AssetScan): string | null {
  const parts: string[] = [];
  const eg = a.examples.length ? ` (for example ${a.examples.join(", ")})` : "";
  if (a.relative > 0) parts.push(`This page uses ${a.relative} ${a.relative === 1 ? "file" : "files"} that came from a folder, so ${a.relative === 1 ? "it" : "they"} won't load here${eg}.`);
  if (a.insecure > 0) parts.push(`${a.insecure} ${a.insecure === 1 ? "resource uses" : "resources use"} plain http and ${a.insecure === 1 ? "is" : "are"} blocked.`);
  return parts.length ? parts.join(" ") : null;
}
