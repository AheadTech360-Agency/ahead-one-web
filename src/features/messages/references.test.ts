import assert from "node:assert/strict";
import { test } from "node:test";
import { encodeRefs, internalPath, messagePath, refLabel, refQuery } from "./references.ts";

const O = "https://portal.aheadtech360.com";

test("finds a #query at the start or after a space only", () => {
  assert.deepEqual(refQuery("see #lau", 8), { query: "lau", start: 4 });
  assert.deepEqual(refQuery("#", 1), { query: "", start: 0 });
  assert.equal(refQuery("issue#12", 8), null);
});

test("labels are one clean line", () => {
  assert.equal(refLabel("Fix [pricing]\n page"), "Fix pricing page");
  assert.equal(refLabel("  "), "Untitled");
  assert.equal(refLabel("x".repeat(200)).length, 80);
});

test("picked references become markdown links, edited ones stay text", () => {
  const refs = new Map([["Launch page", `${O}/t/abc`]]);
  assert.equal(encodeRefs("see #Launch page now", refs), `see [Launch page](${O}/t/abc) now`);
  assert.equal(encodeRefs("see #Launch", refs), "see #Launch");
});

test("only our own pages open in the same tab", () => {
  assert.equal(internalPath(`${O}/t/abc`, O), "/t/abc");
  assert.equal(internalPath(`${O}${messagePath("c1", "m1")}`, O), "/messages/c1?message=m1");
  assert.equal(internalPath("https://evil.example/t/abc", O), null);
  assert.equal(internalPath(`${O}/settings/members`, O), null);
});
