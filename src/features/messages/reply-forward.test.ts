import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { tombstone, upsertInPages } from "./cache-patch.ts";
import { inListOrder, matchesTerm, pinnedFirst, quoteContent, replyPreviewOf, splitPinned, toggleSelected, withPinned } from "./reply-forward.ts";

const author = { id: "u1", full_name: "Maya", email: "m@x.com", avatar_url: null };

describe("reply preview", () => {
  it("cuts the body to 200 characters and names the first file", () => {
    const p = replyPreviewOf({ id: "a", body: "x".repeat(300), author, attachments: [{ filename: "a.pdf" }, { filename: "b.pdf" }] });
    assert.equal(p.body.length, 200);
    assert.equal(p.attachment_name, "a.pdf");
    assert.equal(p.deleted, false);
  });
  it("a deleted message has no text or file", () => {
    const p = replyPreviewOf({ id: "a", body: "secret", deleted: true, author, attachments: [{ filename: "a.pdf" }] });
    assert.deepEqual([p.body, p.attachment_name, p.deleted], ["", null, true]);
  });
  it("quote content prefers text, then the file name, then a deleted note", () => {
    assert.deepEqual(quoteContent({ body: "hi\n there", deleted: false, attachment_name: "a.pdf" }), { kind: "text", text: "hi there" });
    assert.deepEqual(quoteContent({ body: "", deleted: false, attachment_name: "a.pdf" }), { kind: "attachment", name: "a.pdf" });
    assert.deepEqual(quoteContent({ body: "x", deleted: true, attachment_name: null }), { kind: "deleted" });
    assert.deepEqual(quoteContent({ body: "  ", deleted: false, attachment_name: null }), { kind: "empty" });
    assert.deepEqual(quoteContent({ body: "<@1>", deleted: false, attachment_name: null }, (b) => b.replace("<@1>", "@Maya")), { kind: "text", text: "@Maya" });
  });
});

describe("selection", () => {
  it("toggles and stops at the cap", () => {
    assert.deepEqual(toggleSelected([], "a", 2), { next: ["a"], limit: false });
    assert.deepEqual(toggleSelected(["a"], "a", 2), { next: [], limit: false });
    assert.deepEqual(toggleSelected(["a", "b"], "c", 2), { next: ["a", "b"], limit: true });
    assert.deepEqual(toggleSelected(["a", "b"], "b", 2), { next: ["a"], limit: false });
  });
  it("returns the selection in conversation order", () => {
    assert.deepEqual(inListOrder(["c", "a"], ["a", "b", "c", "d"]), ["a", "c"]);
  });
  it("matches search terms case-insensitively across fields", () => {
    assert.equal(matchesTerm("", "x"), true);
    assert.equal(matchesTerm("MAY", "Maya Okafor"), true);
    assert.equal(matchesTerm("zz", "Maya", "maya@x.com"), false);
    assert.equal(matchesTerm("x.com", "Maya", "maya@x.com"), true);
  });
});

describe("pinned conversations", () => {
  const list = [{ id: "a" }, { id: "b", pinned_at: "2026-12-01T10:00:00Z" }, { id: "c" }, { id: "d", pinned_at: "2026-12-02T10:00:00Z" }, { id: "e", pinned_at: null }];
  it("groups pinned first, newest pin on top, the rest keep their order", () => {
    const { pinned, rest } = splitPinned(list);
    assert.deepEqual(pinned.map((c) => c.id), ["d", "b"]);
    assert.deepEqual(rest.map((c) => c.id), ["a", "c", "e"]);
    assert.deepEqual(pinnedFirst(list).map((c) => c.id), ["d", "b", "a", "c", "e"]);
  });
  it("pins and unpins without touching other fields", () => {
    assert.deepEqual(withPinned({ id: "a", name: "x" }, "t"), { id: "a", name: "x", pinned_at: "t" });
    assert.equal(withPinned({ id: "a", pinned_at: "t" }, null).pinned_at, null);
  });
});

describe("realtime patches keep the new fields", () => {
  const reply = { id: "r", body: "hi", attachments: [] as unknown[], reply_to: { id: "o", body: "orig" }, forwarded: true };
  it("an edit event replaces the message with its quote and forwarded flag intact", () => {
    const out = upsertInPages([{ items: [reply] }], { ...reply, body: "edited" });
    assert.equal(out[0].items[0].body, "edited");
    assert.equal(out[0].items[0].forwarded, true);
    assert.equal(out[0].items[0].reply_to?.id, "o");
  });
  it("a deleted tombstone keeps who it replied to", () => {
    assert.equal(tombstone(reply).reply_to?.id, "o");
  });
});
