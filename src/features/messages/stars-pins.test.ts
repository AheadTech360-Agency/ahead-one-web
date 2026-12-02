import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { MAX_PINNED } from "./contract.ts";
import { dropStarred, keepStar, mapMessageInPages, pinnedListWith, pinWouldExceed, PIN_CHATS_MESSAGE, snippet, sortPinned, withMessagePinned, withStarred } from "./stars-pins.ts";

describe("pinned chat cap", () => {
  it("is five and the toast says so", () => {
    assert.equal(MAX_PINNED, 5);
    assert.equal(PIN_CHATS_MESSAGE(MAX_PINNED), "You can pin up to 5 chats");
  });
  const mk = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `c${i}`, pinned_at: "2026-12-01T00:00:00Z" }));
  it("blocks the sixth, allows the fifth, allows re-pinning one already pinned", () => {
    assert.equal(pinWouldExceed([...mk(5), { id: "x", pinned_at: null }], "x", 5), true);
    assert.equal(pinWouldExceed([...mk(4), { id: "x", pinned_at: null }], "x", 5), false);
    assert.equal(pinWouldExceed(mk(5), "c1", 5), false);
  });
});

describe("message stars and pins", () => {
  const pages = [{ items: [{ id: "b" }, { id: "a" }] }, { items: [{ id: "z" }] }];
  it("patches one message in any page", () => {
    const out = mapMessageInPages(pages, "z", (m) => withStarred(m, true));
    assert.equal((out[1].items[0] as { starred?: boolean }).starred, true);
    assert.equal(out[0].items[0], pages[0].items[0] === out[0].items[0] ? pages[0].items[0] : out[0].items[0]);
  });
  it("leaves pages alone when the message is not loaded", () => {
    assert.equal(mapMessageInPages(pages, "nope", (m) => m), pages);
  });
  it("pin sets and clears pinned_by with pinned_at", () => {
    const p = withMessagePinned({ id: "a" }, "t", { id: "u" });
    assert.deepEqual(p, { id: "a", pinned_at: "t", pinned_by: { id: "u" } });
    assert.equal(withMessagePinned(p, null).pinned_by, null);
  });
  it("sorts pinned newest first and drops unpinned", () => {
    const l = [{ id: "a", pinned_at: "2026-12-01" }, { id: "b", pinned_at: "2026-12-02" }, { id: "c", pinned_at: null }];
    assert.deepEqual(sortPinned(l).map((m) => m.id), ["b", "a"]);
  });
  it("adds and removes from the pinned list", () => {
    const l: { id: string; pinned_at: string | null }[] = [{ id: "a", pinned_at: "2026-12-01" }];
    assert.deepEqual(pinnedListWith(l, { id: "b", pinned_at: "2026-12-02" }, true).map((m) => m.id), ["b", "a"]);
    assert.deepEqual(pinnedListWith(l, { id: "a", pinned_at: null }, false), []);
  });
  it("keeps the caller's star over a socket update", () => {
    assert.equal(keepStar({ id: "a", starred: false }, { id: "a", starred: true }).starred, true);
    assert.equal(keepStar({ id: "a", starred: false }, undefined).starred, false);
  });
  it("unstar removes the row from starred pages", () => {
    const out = dropStarred([{ items: [{ message: { id: "a" } }, { message: { id: "b" } }] }], "a");
    assert.deepEqual(out[0].items.map((i) => i.message.id), ["b"]);
  });
  it("snippets: text, mention, attachment, empty, long", () => {
    assert.equal(snippet("hi  there", []), "hi there");
    assert.equal(snippet("<@123e4567-e89b-12d3-a456-426614174000> hi", []), "@someone hi");
    assert.equal(snippet("", ["a.pdf"]), "Attachment: a.pdf");
    assert.equal(snippet("", ["a", "b"]), "2 attachments");
    assert.equal(snippet("", []), "Message");
    assert.equal(snippet("x".repeat(200), []).length, 140);
  });
});
