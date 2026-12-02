/*
 * Pure maths for the image viewer. The picture sits at the centre of the stage and is drawn with
 * `translate(x, y) scale(s) rotate(r)` about its own centre, so every point is measured from the
 * stage centre. Nothing here touches the DOM, which keeps it unit tested.
 */

export type Size = { w: number; h: number };
export type Point = { x: number; y: number };
export type View = { x: number; y: number; scale: number };

export const MAX_SCALE_ABS = 8;
export const WHEEL_STEP = 1.25;

export const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

/** Size of the picture once rotated by a multiple of 90 degrees. */
export function rotatedSize(content: Size, rotation: number): Size {
  const quarter = Math.abs(Math.round(rotation / 90)) % 2 === 1;
  return quarter ? { w: content.h, h: content.w } : content;
}

/** The scale that shows the whole picture inside the stage. Small pictures are not enlarged past 100%. */
export function fitScale(content: Size, stage: Size, rotation = 0): number {
  const r = rotatedSize(content, rotation);
  if (r.w <= 0 || r.h <= 0 || stage.w <= 0 || stage.h <= 0) return 1;
  return Math.min(1, stage.w / r.w, stage.h / r.h);
}

export function minScale(fit: number): number {
  return fit;
}

export function maxScale(fit: number): number {
  return Math.max(MAX_SCALE_ABS, fit * 4);
}

export const clampScale = (s: number, fit: number) => clamp(s, minScale(fit), maxScale(fit));

/** Largest pan that still keeps the picture covering the stage. A picture smaller than the stage stays centred. */
export function clampPan(p: Point, scale: number, content: Size, stage: Size, rotation = 0): Point {
  const r = rotatedSize(content, rotation);
  const ex = Math.max(0, (r.w * scale - stage.w) / 2);
  const ey = Math.max(0, (r.h * scale - stage.h) / 2);
  return { x: clamp(p.x, -ex, ex), y: clamp(p.y, -ey, ey) };
}

/**
 * Change the scale while the picture point under `anchor` (measured from the stage centre) stays put.
 * Returns an unclamped pan: pass it through `clampPan`.
 */
export function zoomAbout(view: View, nextScale: number, anchor: Point): View {
  if (view.scale === 0) return { ...view, scale: nextScale };
  const k = nextScale / view.scale;
  return { scale: nextScale, x: anchor.x - (anchor.x - view.x) * k, y: anchor.y - (anchor.y - view.y) * k };
}

/** Apply a zoom factor about a point, clamping scale and pan. */
export function zoomBy(view: View, factor: number, anchor: Point, fit: number, content: Size, stage: Size, rotation = 0): View {
  const scale = clampScale(view.scale * factor, fit);
  const z = zoomAbout(view, scale, anchor);
  return { scale, ...clampPan(z, scale, content, stage, rotation) };
}

/** Wheel delta to a zoom factor. A trackpad pinch arrives as ctrl+wheel with small deltas, so it is more sensitive. */
export function wheelFactor(deltaY: number, deltaMode: number, ctrl: boolean): number {
  const px = deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * 400 : deltaY;
  const k = ctrl ? 0.01 : 0.0018;
  return Math.exp(-clamp(px, -240, 240) * k);
}

/** Two fingers: scale by the change in distance and follow the midpoint, anchored where the gesture began. */
export function pinchView(
  start: View,
  startMid: Point,
  startDist: number,
  mid: Point,
  dist: number,
  fit: number,
  content: Size,
  stage: Size,
  rotation = 0,
): View {
  const ratio = startDist > 0 ? dist / startDist : 1;
  const scale = clampScale(start.scale * ratio, fit);
  const k = scale / start.scale;
  const x = mid.x - (startMid.x - start.x) * k;
  const y = mid.y - (startMid.y - start.y) * k;
  return { scale, ...clampPan({ x, y }, scale, content, stage, rotation) };
}

/** Double-click or double-tap cycles fit, 100%, 200%, back to fit. Presets that equal the current scale are skipped. */
export function nextPreset(scale: number, fit: number): number {
  const presets = [fit, 1, 2].filter((p, i, all) => p >= fit && all.indexOf(p) === i).sort((a, b) => a - b);
  const next = presets.find((p) => p > scale * 1.02);
  return next ?? fit;
}

/** Step the scale up or down by one notch (the buttons and the + and - keys). */
export function stepScale(scale: number, dir: 1 | -1, fit: number): number {
  return clampScale(dir > 0 ? scale * WHEEL_STEP : scale / WHEEL_STEP, fit);
}

/** Is the picture at (or within a hair of) the fit scale? Swiping to another picture only makes sense then. */
export const isFit = (scale: number, fit: number) => scale <= fit * 1.02;

/** A horizontal flick: -1 for next (finger moved left), 1 for previous, 0 when it was not a swipe. */
export function swipeDirection(dx: number, dy: number, ms: number): -1 | 0 | 1 {
  const ax = Math.abs(dx);
  if (ax < 48 || ax < Math.abs(dy) * 1.5) return 0;
  const fast = ms > 0 && ax / ms > 0.35;
  if (ax < 90 && !fast) return 0;
  return dx < 0 ? -1 : 1;
}

/** Whether a press-and-release counts as a tap (short, hardly moved). */
export const isTap = (dist: number, ms: number) => dist < 8 && ms < 350;

/** Whether two taps make a double tap. */
export const isDoubleTap = (gapMs: number, dist: number) => gapMs < 320 && dist < 32;

export const zoomPercent = (scale: number) => Math.round(scale * 100);

/** CSS transform for the picture. */
export function viewTransform(v: View, rotation: number): string {
  return `translate3d(${v.x}px, ${v.y}px, 0) scale(${v.scale}) rotate(${rotation}deg)`;
}
