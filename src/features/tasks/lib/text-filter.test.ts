import assert from "node:assert/strict";
import { test } from "node:test";
import { filterTasksByText } from "./text-filter.ts";

const tasks = [{ title: "Send the launch checklist" }, { title: "Confirm carrier slots" }, { title: "Café menu photos" }];

test("empty search keeps every task", () => {
  assert.equal(filterTasksByText(tasks, "   ").length, 3);
});
test("every word must match, in any order, ignoring case", () => {
  assert.deepEqual(filterTasksByText(tasks, "CHECKLIST launch").map((t) => t.title), ["Send the launch checklist"]);
  assert.equal(filterTasksByText(tasks, "launch carrier").length, 0);
});
test("accents do not get in the way", () => {
  assert.equal(filterTasksByText(tasks, "cafe").length, 1);
});
