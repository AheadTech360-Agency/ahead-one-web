import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clampPermission, needsPrivateWarning, spaceMemberCandidates } from "./space-access.ts";

const u = (id: string) => ({ id, full_name: id, email: `${id}@x.test`, avatar_url: null });

describe("private space access", () => {
  it("warns only when an open space becomes private", () => {
    assert.equal(needsPrivateWarning("workspace", "private"), true);
    assert.equal(needsPrivateWarning("private", "private"), false);
    assert.equal(needsPrivateWarning("private", "workspace"), false);
    assert.equal(needsPrivateWarning("workspace", "workspace"), false);
  });

  it("candidates leave out owners and people already listed", () => {
    const ws = [
      { user: u("o"), role: "owner" as const },
      { user: u("a"), role: "admin" as const },
      { user: u("m"), role: "member" as const },
      { user: u("g"), role: "guest" as const },
    ];
    assert.deepEqual(spaceMemberCandidates(ws, [{ user: u("a") }]).map((x) => x.id), ["m", "g"]);
  });

  it("guests never get manage", () => {
    assert.equal(clampPermission("guest", "manage"), "edit");
    assert.equal(clampPermission("member", "manage"), "manage");
    assert.equal(clampPermission("guest", "view"), "view");
  });
});
