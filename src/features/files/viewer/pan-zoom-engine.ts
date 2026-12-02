import {
  clampPan,
  clampScale,
  fitScale,
  isDoubleTap,
  isFit,
  isTap,
  nextPreset,
  pinchView,
  stepScale,
  swipeDirection,
  viewTransform,
  wheelFactor,
  zoomAbout,
  type Point,
  type Size,
  type View,
} from "./zoom-math";

type Mode = "idle" | "pan" | "pinch";

/**
 * Drives one picture inside one stage with pointer events. Gestures write the element's `transform`
 * directly (no React render per frame, nothing that triggers layout), and tell React about the zoom
 * percentage at most once per animation frame. All the arithmetic is in `zoom-math.ts`.
 */
export class PanZoomEngine {
  view: View = { x: 0, y: 0, scale: 1 };
  fit = 1;
  rotation = 0;
  onZoom?: (scale: number, fit: number) => void;
  /** Return true from `canSwipe` to let a flick at the fit scale move to the next picture. */
  onSwipe?: (dir: -1 | 1) => void;
  reducedMotion: () => boolean = () => false;

  private stage: HTMLElement | null = null;
  private img: HTMLElement | null = null;
  private nat: Size | null = null;
  private stageSize: Size = { w: 0, h: 0 };
  private ptrs = new Map<number, Point>();
  private mode: Mode = "idle";
  private startView: View = { x: 0, y: 0, scale: 1 };
  private startPt: Point = { x: 0, y: 0 };
  private startT = 0;
  private moved = 0;
  private pinchMid: Point = { x: 0, y: 0 };
  private pinchDist = 0;
  private lastTap = { t: 0, x: 0, y: 0 };
  private raf = 0;

  attach(stage: HTMLElement, img: HTMLElement): () => void {
    this.stage = stage;
    this.img = img;
    const rect = stage.getBoundingClientRect();
    this.stageSize = { w: rect.width, h: rect.height };
    const ro = new ResizeObserver(([entry]) => {
      const box = entry?.contentRect;
      if (!box) return;
      this.stageSize = { w: box.width, h: box.height };
      this.relayout(false, false);
    });
    ro.observe(stage);
    const down = (e: PointerEvent) => this.down(e);
    const move = (e: PointerEvent) => this.move(e);
    const up = (e: PointerEvent) => this.up(e);
    const wheel = (e: WheelEvent) => this.wheel(e);
    stage.addEventListener("pointerdown", down);
    stage.addEventListener("pointermove", move);
    stage.addEventListener("pointerup", up);
    stage.addEventListener("pointercancel", up);
    stage.addEventListener("wheel", wheel, { passive: false });
    return () => {
      ro.disconnect();
      stage.removeEventListener("pointerdown", down);
      stage.removeEventListener("pointermove", move);
      stage.removeEventListener("pointerup", up);
      stage.removeEventListener("pointercancel", up);
      stage.removeEventListener("wheel", wheel);
      if (this.raf) cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.stage = null;
      this.img = null;
    };
  }

  /** Called once the picture's natural size is known. */
  setNatural(size: Size) {
    this.nat = size;
    this.relayout(true, false);
  }

  /* ---------- Commands (buttons and keys) ---------- */

  zoomStep(dir: 1 | -1) {
    this.zoomTo(stepScale(this.view.scale, dir, this.fit), { x: 0, y: 0 }, true);
  }
  zoomFit() {
    this.view = { scale: this.fit, x: 0, y: 0 };
    this.write(true);
  }
  zoomActual() {
    this.zoomTo(1, { x: 0, y: 0 }, true);
  }
  rotate() {
    this.rotation += 90;
    this.relayout(true, true);
  }
  togglePreset(anchor: Point = { x: 0, y: 0 }) {
    this.zoomTo(nextPreset(this.view.scale, this.fit), anchor, true);
  }
  get atFit() {
    return isFit(this.view.scale, this.fit);
  }

  /* ---------- Internals ---------- */

  private zoomTo(scale: number, anchor: Point, animate: boolean) {
    if (!this.nat) return;
    const sc = clampScale(scale, this.fit);
    const z = zoomAbout(this.view, sc, anchor);
    this.view = { scale: sc, ...clampPan(z, sc, this.nat, this.stageSize, this.rotation) };
    this.write(animate);
  }

  private relayout(toFit: boolean, animate: boolean) {
    if (!this.nat) return;
    const wasFit = toFit || isFit(this.view.scale, this.fit);
    this.fit = fitScale(this.nat, this.stageSize, this.rotation);
    const scale = wasFit ? this.fit : clampScale(this.view.scale, this.fit);
    const pan = wasFit ? { x: 0, y: 0 } : clampPan(this.view, scale, this.nat, this.stageSize, this.rotation);
    this.view = { scale, ...pan };
    this.write(animate);
  }

  private write(animate: boolean) {
    const el = this.img;
    if (!el) return;
    el.style.transition = animate && !this.reducedMotion() ? "transform 220ms cubic-bezier(0.2, 0.8, 0.2, 1)" : "none";
    el.style.transform = viewTransform(this.view, this.rotation);
    if (this.stage) this.stage.dataset.zoomed = this.atFit ? "" : "1";
    if (!this.raf) {
      this.raf = requestAnimationFrame(() => {
        this.raf = 0;
        this.onZoom?.(this.view.scale, this.fit);
      });
    }
  }

  private local(clientX: number, clientY: number): Point {
    const r = this.stage!.getBoundingClientRect();
    return { x: clientX - (r.left + r.width / 2), y: clientY - (r.top + r.height / 2) };
  }

  private wheel(e: WheelEvent) {
    if (!this.nat) return;
    e.preventDefault();
    const f = wheelFactor(e.deltaY, e.deltaMode, e.ctrlKey);
    this.zoomTo(this.view.scale * f, this.local(e.clientX, e.clientY), false);
  }

  private beginPan(p: Point) {
    this.mode = "pan";
    this.startView = this.view;
    this.startPt = p;
    this.startT = performance.now();
    this.moved = 0;
  }

  private down(e: PointerEvent) {
    if (!this.nat || (e.pointerType === "mouse" && e.button !== 0)) return;
    this.stage?.setPointerCapture(e.pointerId);
    this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.ptrs.size === 1) {
      this.beginPan({ x: e.clientX, y: e.clientY });
    } else if (this.ptrs.size === 2) {
      const [a, b] = [...this.ptrs.values()] as [Point, Point];
      this.mode = "pinch";
      this.startView = this.view;
      this.pinchMid = this.local((a.x + b.x) / 2, (a.y + b.y) / 2);
      this.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      this.moved = 999;
    }
  }

  private move(e: PointerEvent) {
    if (!this.nat || !this.ptrs.has(e.pointerId)) return;
    this.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.mode === "pinch" && this.ptrs.size >= 2) {
      const [a, b] = [...this.ptrs.values()] as [Point, Point];
      const mid = this.local((a.x + b.x) / 2, (a.y + b.y) / 2);
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      this.view = pinchView(this.startView, this.pinchMid, this.pinchDist, mid, dist, this.fit, this.nat, this.stageSize, this.rotation);
      this.write(false);
      return;
    }
    if (this.mode !== "pan") return;
    const dx = e.clientX - this.startPt.x;
    const dy = e.clientY - this.startPt.y;
    this.moved = Math.max(this.moved, Math.hypot(dx, dy));
    if (!isFit(this.startView.scale, this.fit)) {
      const pan = clampPan({ x: this.startView.x + dx, y: this.startView.y + dy }, this.startView.scale, this.nat, this.stageSize, this.rotation);
      this.view = { scale: this.startView.scale, ...pan };
      this.write(false);
    } else if (this.onSwipe && this.moved > 8) {
      // Follow the finger a little so a swipe feels attached to the picture.
      this.view = { scale: this.startView.scale, x: dx * 0.6, y: 0 };
      this.write(false);
    }
  }

  private up(e: PointerEvent) {
    if (!this.ptrs.has(e.pointerId)) return;
    const wasMode = this.mode;
    this.ptrs.delete(e.pointerId);
    if (this.ptrs.size >= 1) {
      // Lifting one finger of a pinch: carry on panning with the other.
      const [p] = [...this.ptrs.values()] as [Point];
      this.beginPan(p);
      this.moved = 999;
      return;
    }
    this.mode = "idle";
    if (wasMode === "pinch") {
      if (isFit(this.view.scale, this.fit)) this.zoomFit();
      return;
    }
    if (wasMode !== "pan" || e.type !== "pointerup" || !this.nat) return;
    const now = performance.now();
    const dt = now - this.startT;
    const dx = e.clientX - this.startPt.x;
    const dy = e.clientY - this.startPt.y;
    if (isTap(this.moved, dt)) {
      const last = this.lastTap;
      if (last.t > 0 && isDoubleTap(now - last.t, Math.hypot(e.clientX - last.x, e.clientY - last.y))) {
        this.lastTap = { t: 0, x: 0, y: 0 };
        this.togglePreset(this.local(e.clientX, e.clientY));
      } else {
        this.lastTap = { t: now, x: e.clientX, y: e.clientY };
      }
      return;
    }
    if (isFit(this.startView.scale, this.fit) && this.onSwipe) {
      const dir = swipeDirection(dx, dy, dt);
      this.view = { scale: this.view.scale, x: 0, y: 0 };
      this.write(true);
      if (dir !== 0) this.onSwipe(dir);
    }
  }
}
