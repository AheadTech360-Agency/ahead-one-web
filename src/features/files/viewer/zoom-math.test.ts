import assert from "node:assert/strict";
import { test } from "node:test";
import {
  clampPan,
  clampScale,
  fitScale,
  isDoubleTap,
  isFit,
  isTap,
  maxScale,
  nextPreset,
  pinchView,
  rotatedSize,
  stepScale,
  swipeDirection,
  viewTransform,
  wheelFactor,
  zoomAbout,
  zoomBy,
} from "./zoom-math.ts";

const stage = { w: 1000, h: 600 };
const photo = { w: 4000, h: 3000 };

test("fitScale shrinks to fit, never enlarges, and accounts for rotation", () => {
  assert.equal(fitScale(photo, stage), 0.2);
  assert.equal(fitScale({ w: 100, h: 50 }, stage), 1);
  assert.equal(fitScale({ w: 4000, h: 1000 }, stage, 90), 0.15);
  assert.equal(fitScale(photo, { w: 0, h: 0 }), 1);
  assert.deepEqual(rotatedSize({ w: 4, h: 2 }, 270), { w: 2, h: 4 });
  assert.deepEqual(rotatedSize({ w: 4, h: 2 }, -90), { w: 2, h: 4 });
  assert.deepEqual(rotatedSize({ w: 4, h: 2 }, 180), { w: 4, h: 2 });
});

test("clampScale holds the scale between fit and the maximum", () => {
  assert.equal(clampScale(0.01, 0.2), 0.2);
  assert.equal(clampScale(100, 0.2), maxScale(0.2));
  assert.equal(clampScale(1, 0.2), 1);
  assert.equal(maxScale(3), 12);
});

test("clampPan keeps the picture covering the stage and centres a small one", () => {
  assert.deepEqual(clampPan({ x: 9999, y: -9999 }, 1, photo, stage), { x: 1500, y: -1200 });
  assert.deepEqual(clampPan({ x: 50, y: 50 }, 0.1, photo, stage), { x: 0, y: 0 });
  // rotated a quarter turn the width and height swap
  assert.deepEqual(clampPan({ x: 9999, y: 9999 }, 1, { w: 1000, h: 3000 }, stage, 90), { x: 1000, y: 200 });
});

test("zoomAbout keeps the point under the anchor fixed", () => {
  const view = { x: 40, y: -20, scale: 1 };
  const anchor = { x: 120, y: 80 };
  const z = zoomAbout(view, 2, anchor);
  const before = { x: (anchor.x - view.x) / view.scale, y: (anchor.y - view.y) / view.scale };
  const after = { x: (anchor.x - z.x) / z.scale, y: (anchor.y - z.y) / z.scale };
  assert.deepEqual(after, before);
});

test("zoomBy about the centre of a centred picture leaves the pan at zero", () => {
  const v = zoomBy({ x: 0, y: 0, scale: 0.2 }, 4, { x: 0, y: 0 }, 0.2, photo, stage);
  assert.equal(v.scale, 0.8);
  assert.deepEqual({ x: v.x, y: v.y }, { x: 0, y: 0 });
});

test("zoomBy cannot zoom out past fit or in past the maximum", () => {
  assert.equal(zoomBy({ x: 0, y: 0, scale: 0.2 }, 0.1, { x: 0, y: 0 }, 0.2, photo, stage).scale, 0.2);
  assert.equal(zoomBy({ x: 0, y: 0, scale: 7 }, 10, { x: 0, y: 0 }, 0.2, photo, stage).scale, 8);
});

test("wheelFactor zooms in on negative delta and pinch is more sensitive than the wheel", () => {
  assert.ok(wheelFactor(-100, 0, false) > 1);
  assert.ok(wheelFactor(100, 0, false) < 1);
  assert.ok(wheelFactor(-10, 0, true) > wheelFactor(-10, 0, false));
  assert.equal(wheelFactor(0, 0, false), 1);
  assert.equal(wheelFactor(-3, 1, false), wheelFactor(-48, 0, false));
});

test("pinchView scales by the distance ratio and follows the midpoint", () => {
  const start = { x: 0, y: 0, scale: 1 };
  const v = pinchView(start, { x: 0, y: 0 }, 100, { x: 0, y: 0 }, 200, 0.2, photo, stage);
  assert.equal(v.scale, 2);
  const moved = pinchView(start, { x: 0, y: 0 }, 100, { x: 30, y: 0 }, 100, 0.2, photo, stage);
  assert.deepEqual({ x: moved.x, y: moved.y }, { x: 30, y: 0 });
  const zero = pinchView(start, { x: 0, y: 0 }, 0, { x: 0, y: 0 }, 50, 0.2, photo, stage);
  assert.equal(zero.scale, 1);
});

test("nextPreset cycles fit, 100%, 200%, fit", () => {
  assert.equal(nextPreset(0.2, 0.2), 1);
  assert.equal(nextPreset(1, 0.2), 2);
  assert.equal(nextPreset(2, 0.2), 0.2);
  assert.equal(nextPreset(0.5, 0.2), 1);
  // a small picture whose fit is already 100% goes straight to 200%
  assert.equal(nextPreset(1, 1), 2);
  assert.equal(nextPreset(2, 1), 1);
});

test("stepScale moves one notch and stays in range", () => {
  assert.equal(stepScale(1, 1, 0.2), 1.25);
  assert.equal(stepScale(0.2, -1, 0.2), 0.2);
  assert.equal(stepScale(8, 1, 0.2), 8);
  assert.ok(isFit(0.2, 0.2) && isFit(0.2005, 0.2) && !isFit(0.3, 0.2));
});

test("swipeDirection needs a mostly horizontal, long or fast movement", () => {
  assert.equal(swipeDirection(-120, 10, 400), -1);
  assert.equal(swipeDirection(120, 10, 400), 1);
  assert.equal(swipeDirection(-60, 5, 100), -1);
  assert.equal(swipeDirection(-60, 5, 600), 0);
  assert.equal(swipeDirection(-120, 120, 200), 0);
  assert.equal(swipeDirection(-20, 0, 50), 0);
});

test("tap and double tap thresholds", () => {
  assert.ok(isTap(2, 100));
  assert.ok(!isTap(20, 100));
  assert.ok(!isTap(2, 900));
  assert.ok(isDoubleTap(200, 10));
  assert.ok(!isDoubleTap(500, 10));
  assert.ok(!isDoubleTap(200, 80));
});

test("viewTransform writes a compositor friendly transform", () => {
  assert.equal(viewTransform({ x: 5, y: -2, scale: 1.5 }, 90), "translate3d(5px, -2px, 0) scale(1.5) rotate(90deg)");
});
