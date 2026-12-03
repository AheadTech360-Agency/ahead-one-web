import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { messageActions, shouldOpenMessageMenu, type MessageActionContext } from "./message-actions.ts";

const base: MessageActionContext = { hasText: true, mine: false, canDelete: false, link: null, canPin: false, pinned: false };
const ids = (c: Partial<MessageActionContext>) => messageActions({ ...base, ...c }).map((a) => a.id);

describe("message actions", () => {
  it("someone else's text message: reply, copy, forward, select", () => {
    assert.deepEqual(ids({}), ["reply", "copy-text", "forward", "select"]);
  });
  it("hides copy text when there is no text", () => {
    assert.deepEqual(ids({ hasText: false }), ["reply", "forward", "select"]);
  });
  it("own message adds edit and delete, in that order, last", () => {
    assert.deepEqual(ids({ mine: true, canDelete: true }), ["reply", "copy-text", "forward", "select", "edit", "delete"]);
  });
  it("delete is danger and edit needs authorship", () => {
    const a = messageActions({ ...base, canDelete: true });
    assert.equal(a.at(-1)?.danger, true);
    assert.equal(a.some((x) => x.id === "edit"), false);
  });
  it("copy link only with a deep link, pin only when pinnable", () => {
    assert.equal(ids({}).includes("copy-link"), false);
    assert.equal(ids({}).includes("pin"), false);
    assert.deepEqual(ids({ link: "https://x/y", canPin: true }), ["reply", "copy-text", "copy-link", "forward", "select", "pin"]);
  });
  it("pin toggles its label", () => {
    const label = (pinned: boolean) => messageActions({ ...base, canPin: true, pinned }).find((a) => a.id === "pin")?.label;
    assert.equal(label(false), "Pin message");
    assert.equal(label(true), "Unpin message");
  });
  it("labels never contain em dashes", () => {
    for (const a of messageActions({ ...base, hasText: true, mine: true, canDelete: true, link: "l", canPin: true })) assert.equal(a.label.includes("—"), false);
  });
});

describe("when the custom menu opens", () => {
  const t = { onLink: false, hasSelection: false, inEditable: false, busy: false };
  it("opens on plain message content", () => assert.equal(shouldOpenMessageMenu(t), true));
  it("leaves the browser menu for links, selections, editors and select mode", () => {
    for (const k of ["onLink", "hasSelection", "inEditable", "busy"] as const) assert.equal(shouldOpenMessageMenu({ ...t, [k]: true }), false);
  });
});

describe("star and pin actions", () => {
  it("star and pin sit after select and toggle their labels", () => {
    const ctx = { ...base, canStar: true, canPin: true };
    assert.deepEqual(ids(ctx), ["reply", "copy-text", "forward", "select", "star", "pin"]);
    const label = (id: string, c: Partial<MessageActionContext>) => messageActions({ ...base, ...ctx, ...c }).find((a) => a.id === id)?.label;
    assert.equal(label("star", {}), "Star message");
    assert.equal(label("star", { starred: true }), "Remove star");
    assert.equal(label("pin", { pinned: true }), "Unpin message");
  });
  it("star is a quick action and marks itself on", () => {
    const a = messageActions({ ...base, canStar: true, starred: true }).find((x) => x.id === "star");
    assert.equal(a?.quick, true);
    assert.equal(a?.on, true);
  });
});
