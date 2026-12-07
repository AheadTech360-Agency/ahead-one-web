import assert from "node:assert/strict";
import { test } from "node:test";
import { describeRule, fromYmd, presetOf, ymd } from "./recurrence.ts";

test("describes rules in plain words", () => {
  assert.equal(describeRule({ every: 1, unit: "day", weekdays: [] }), "Every day");
  assert.equal(describeRule({ every: 1, unit: "day", weekdays: [1, 2, 3, 4, 5, 6] }), "Every day except Monday");
  assert.equal(describeRule({ every: 1, unit: "day", weekdays: [0, 1, 2, 3, 4] }), "Every weekday");
  assert.equal(describeRule({ every: 2, unit: "day", weekdays: [] }), "Every 2 days");
  assert.equal(describeRule({ every: 2, unit: "week", weekdays: [1, 3] }), "Every 2 weeks on Tue and Thu");
  assert.equal(describeRule({ every: 1, unit: "week", weekdays: [] }), "Every week");
  assert.equal(describeRule({ every: 3, unit: "month", weekdays: [] }), "Every 3 months");
  assert.equal(describeRule({ every: 1, unit: "day", weekdays: [0, 2, 4] }), "Every day on Mon, Wed and Fri");
});

test("maps a saved rule back to a quick choice", () => {
  assert.equal(presetOf(null), "none");
  assert.equal(presetOf({ every: 1, unit: "day", weekdays: [] }), "daily");
  assert.equal(presetOf({ every: 1, unit: "day", weekdays: [4, 3, 2, 1, 0] }), "weekdays");
  assert.equal(presetOf({ every: 1, unit: "month", weekdays: [] }), "monthly");
  assert.equal(presetOf({ every: 2, unit: "week", weekdays: [1] }), "custom");
});

test("dates round trip without drifting", () => {
  assert.equal(ymd(fromYmd("2026-12-07")), "2026-12-07");
  assert.equal(ymd(new Date(2026, 0, 5)), "2026-01-05");
});
