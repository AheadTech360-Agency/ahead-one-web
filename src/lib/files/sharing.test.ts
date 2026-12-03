import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FileSharing } from "../api/types.ts";
import {
  buildSharingBody,
  canAttach,
  draftProblem,
  draftSummary,
  isPrivateDraft,
  PRIVATE_DRAFT,
  draftFromSharing,
  isDirty,
  isPlausibleToken,
  publicKind,
  publicLinkUrl,
  setViewOnly,
  togglePerson,
  visibilityLabel,
} from "./sharing.ts";

const user = (id: string) => ({ id, full_name: id, email: `${id}@x.test`, avatar_url: null });
const saved: FileSharing = {
  visibility: "people",
  people: [{ user: user("a"), view_only: true }],
  public_link: { token: "t".repeat(43), created_at: "2026-01-01T00:00:00Z" },
  can_manage: true,
};

describe("sharing draft", () => {
  it("round-trips the saved state", () => {
    const d = draftFromSharing(saved);
    assert.deepEqual(d, { visibility: "people", people: [{ userId: "a", viewOnly: true }], publicLink: true });
    assert.equal(isDirty(d, saved), false);
  });
  it("sends people only for Specific people", () => {
    const d = draftFromSharing(saved);
    assert.deepEqual(buildSharingBody(d).people, [{ user_id: "a", view_only: true }]);
    assert.equal("people" in buildSharingBody({ ...d, visibility: "workspace" }), false);
  });
  it("rotates only when the link is on", () => {
    const d = draftFromSharing(saved);
    assert.equal(buildSharingBody(d, true).rotate_public_link, true);
    assert.equal(buildSharingBody({ ...d, publicLink: false }, true).rotate_public_link, undefined);
  });
  it("toggles people and view-only", () => {
    let p = togglePerson([], "a");
    p = setViewOnly(p, "a", true);
    assert.deepEqual(p, [{ userId: "a", viewOnly: true }]);
    assert.deepEqual(togglePerson(p, "a"), []);
  });
  it("detects edits", () => {
    const d = draftFromSharing(saved);
    assert.equal(isDirty({ ...d, publicLink: false }, saved), true);
    assert.equal(isDirty({ ...d, people: [{ userId: "a", viewOnly: false }] }, saved), true);
  });
});

describe("links and kinds", () => {
  it("builds the public link", () => {
    assert.equal(publicLinkUrl("https://portal.example.com/", "abc_-"), "https://portal.example.com/p/files/abc_-");
  });
  it("validates tokens", () => {
    assert.equal(isPlausibleToken("t".repeat(43)), true);
    assert.equal(isPlausibleToken("../x"), false);
    assert.equal(isPlausibleToken("short"), false);
  });
  it("classifies mime types", () => {
    assert.equal(publicKind("image/png"), "image");
    assert.equal(publicKind("image/svg+xml"), "other");
    assert.equal(publicKind("video/mp4"), "video");
    assert.equal(publicKind("application/pdf"), "pdf");
    assert.equal(publicKind("text/csv"), "other");
  });
  it("labels and attach rule", () => {
    assert.equal(visibilityLabel("workspace"), "Everyone in the workspace");
    assert.equal(canAttach({ view_only: true }), false);
  });
});

describe("new recording draft", () => {
  it("defaults to private and skips the sharing call", () => {
    assert.equal(isPrivateDraft(PRIVATE_DRAFT), true);
    assert.equal(isPrivateDraft({ ...PRIVATE_DRAFT, publicLink: true }), false);
    assert.equal(isPrivateDraft({ ...PRIVATE_DRAFT, visibility: "workspace" }), false);
  });
  it("builds the exact body for a public recording", () => {
    assert.deepEqual(buildSharingBody({ ...PRIVATE_DRAFT, publicLink: true }), { visibility: "private", public_link: true });
  });
  it("needs at least one person for Specific people", () => {
    assert.ok(draftProblem({ visibility: "people", people: [], publicLink: false }));
    assert.equal(draftProblem({ visibility: "people", people: [{ userId: "a", viewOnly: false }], publicLink: false }), null);
    assert.equal(draftProblem(PRIVATE_DRAFT), null);
  });
  it("describes the choice", () => {
    assert.equal(draftSummary(PRIVATE_DRAFT), "Only you can see it.");
    assert.match(draftSummary({ ...PRIVATE_DRAFT, publicLink: true }), /Anyone with the link can watch it/);
    assert.match(draftSummary({ visibility: "workspace", people: [], publicLink: false }), /Everyone in the workspace/);
  });
});
