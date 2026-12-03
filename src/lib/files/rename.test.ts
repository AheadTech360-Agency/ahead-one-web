import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkFilename, renameFailure } from "./rename.ts";

describe("checkFilename", () => {
  it("trims and accepts a name", () => {
    assert.deepEqual(checkFilename("  Bug walkthrough.mp4 "), { ok: true, name: "Bug walkthrough.mp4" });
  });
  it("rejects empty and unchanged names", () => {
    assert.equal(checkFilename("   ").ok, false);
    assert.equal(checkFilename("a.png", "a.png").ok, false);
  });
  it("rejects names over 200 characters", () => {
    assert.equal(checkFilename("x".repeat(201)).ok, false);
    assert.equal(checkFilename("x".repeat(200)).ok, true);
  });
});

describe("renameFailure", () => {
  it("explains a 403 and passes other server messages through", () => {
    assert.match(renameFailure(403, "forbidden"), /uploaded it, or an admin/);
    assert.equal(renameFailure(422, "That file type isn't allowed."), "That file type isn't allowed.");
  });
});
