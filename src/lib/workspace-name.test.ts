import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkWorkspaceName } from "./workspace-name.ts";

describe("checkWorkspaceName", () => {
  it("trims and bounds 1 to 80", () => {
    assert.deepEqual(checkWorkspaceName("  AheadTech360 "), { ok: true, name: "AheadTech360" });
    assert.equal(checkWorkspaceName("  ").ok, false);
    assert.equal(checkWorkspaceName("a".repeat(80)).ok, true);
    assert.equal(checkWorkspaceName("a".repeat(81)).ok, false);
  });
});
