import assert from "node:assert/strict";
import { test } from "node:test";
import { clampPage, clampZoom, currentPage, matchingRuns, outputScale, pdfFitScale, splitByQuery, stepMatch } from "./pdf-math.ts";

test("pdfFitScale fills the width up to a reading width", () => {
  assert.equal(pdfFitScale(632, 600), 1);
  assert.equal(pdfFitScale(3000, 500), 2);
  assert.equal(pdfFitScale(0, 500), 1);
  assert.ok(pdfFitScale(100, 600) > 0);
});

test("clampZoom and clampPage", () => {
  assert.equal(clampZoom(0.1), 0.5);
  assert.equal(clampZoom(9), 4);
  assert.equal(clampPage(0, 10), 1);
  assert.equal(clampPage(11, 10), 10);
  assert.equal(clampPage(Number.NaN, 10), 1);
  assert.equal(clampPage(3.4, 10), 3);
  assert.equal(clampPage(3, 0), 1);
});

test("currentPage follows the scroll position", () => {
  const tops = [0, 800, 1600, 2400];
  assert.equal(currentPage(tops, 0, 700), 1);
  assert.equal(currentPage(tops, 600, 700), 2);
  assert.equal(currentPage(tops, 1500, 700), 3);
  assert.equal(currentPage(tops, 99999, 700), 4);
  assert.equal(currentPage([], 0, 700), 1);
});

test("outputScale caps the canvas size", () => {
  assert.equal(outputScale(3, 600, 800), 2);
  assert.equal(outputScale(1, 600, 800), 1);
  const big = outputScale(2, 4000, 5000);
  assert.ok(big >= 1 && big < 2);
  assert.ok(4000 * 5000 * big * big <= 16_000_000 * 1.001 || big === 1);
});

test("matchingRuns is case-insensitive and ignores an empty query", () => {
  assert.deepEqual(matchingRuns(["Hello World", "nothing", "WORLD cup"], "world"), [0, 2]);
  assert.deepEqual(matchingRuns(["a"], "  "), []);
});

test("stepMatch wraps", () => {
  assert.equal(stepMatch(0, 3, -1), 2);
  assert.equal(stepMatch(2, 3, 1), 0);
  assert.equal(stepMatch(0, 0, 1), 0);
});

test("splitByQuery marks every case-insensitive occurrence and keeps the original text", () => {
  assert.deepEqual(splitByQuery("Revenue grew, Quarterly growth", "quarterly"), [
    { text: "Revenue grew, ", hit: false },
    { text: "Quarterly", hit: true },
    { text: " growth", hit: false },
  ]);
  assert.deepEqual(splitByQuery("aXbxc", "x").map((p) => p.text).join(""), "aXbxc");
  assert.deepEqual(splitByQuery("abc", ""), [{ text: "abc", hit: false }]);
});
