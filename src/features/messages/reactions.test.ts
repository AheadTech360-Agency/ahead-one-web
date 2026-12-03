import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { messageActions } from "./message-actions.ts";
import {
  CAP_MESSAGES,
  capProblem,
  chipLabel,
  keepReactions,
  MAX_EMOJIS,
  MAX_MINE,
  QUICK_REACTIONS,
  reactedByMe,
  reactorNames,
  toggleReaction,
  type Reaction,
} from "./reactions.ts";

const R = (emoji: string, ...ids: string[]): Reaction => ({ emoji, user_ids: ids });

describe("toggleReaction", () => {
  it("adds a new emoji at the end (order is by first reaction)", () => {
    assert.deepEqual(toggleReaction([R("a", "u1")], "b", "me", true), [R("a", "u1"), R("b", "me")]);
  });
  it("adds me to an existing emoji, once", () => {
    const once = toggleReaction([R("a", "u1")], "a", "me", true);
    assert.deepEqual(once, [R("a", "u1", "me")]);
    assert.deepEqual(toggleReaction(once, "a", "me", true), once);
  });
  it("removes me and drops an emoji nobody uses", () => {
    assert.deepEqual(toggleReaction([R("a", "u1", "me")], "a", "me", false), [R("a", "u1")]);
    assert.deepEqual(toggleReaction([R("a", "me"), R("b", "u1")], "a", "me", false), [R("b", "u1")]);
    assert.deepEqual(toggleReaction([R("a", "u1")], "a", "me", false), [R("a", "u1")]);
    assert.deepEqual(toggleReaction([], "a", "me", false), []);
  });
  it("does not mutate its input", () => {
    const input = [R("a", "u1")];
    toggleReaction(input, "a", "me", true);
    assert.deepEqual(input, [R("a", "u1")]);
  });
  it("toggling twice is a round trip", () => {
    const start = [R("a", "u1"), R("b", "u2", "u3")];
    assert.deepEqual(toggleReaction(toggleReaction(start, "c", "me", true), "c", "me", false), start);
  });
});

describe("caps", () => {
  const many = (n: number, withMe: boolean) => Array.from({ length: n }, (_, i) => R(`e${i}`, withMe ? "me" : "other"));
  it("blocks a 25th distinct emoji but allows joining an existing one", () => {
    const full = many(MAX_EMOJIS, false);
    assert.equal(capProblem(full, "new", "me"), "emojis");
    assert.equal(capProblem(full, "e3", "me"), null);
  });
  it("blocks a 13th reaction from me", () => {
    const mine = many(MAX_MINE, true);
    assert.equal(capProblem(mine, "new", "me"), "mine");
    assert.equal(capProblem(mine, "e0", "me"), null);
  });
  it("has copy without dashes", () => {
    assert.ok(!/[—–]/.test(Object.values(CAP_MESSAGES).join("")));
  });
});

describe("labels", () => {
  it("reactedByMe needs my id", () => {
    assert.equal(reactedByMe([R("a", "me")], "a", "me"), true);
    assert.equal(reactedByMe([R("a", "me")], "a", undefined), false);
    assert.equal(reactedByMe([R("a", "u1")], "a", "me"), false);
  });
  it("chip aria labels say what pressing does", () => {
    assert.equal(chipLabel(R("\u{1F44D}", "a", "b", "me"), "me"), "\u{1F44D} 3 reactions, you reacted. Press to remove");
    assert.equal(chipLabel(R("\u{1F44D}", "a"), "me"), "\u{1F44D} 1 reaction. Press to add yours");
  });
  it("names list You first, then others, with a tail", () => {
    const name = (id: string) => ({ a: "Maya", b: "Dev" })[id];
    assert.equal(reactorNames(R("x", "a", "me", "b"), "me", name), "You, Maya and Dev");
    assert.equal(reactorNames(R("x", "a"), "me", name), "Maya");
    assert.equal(reactorNames(R("x", "zzz"), "me", name), "Someone");
    const ids = Array.from({ length: 12 }, (_, i) => `u${i}`);
    assert.equal(reactorNames(R("x", ...ids), "me", () => "P", 3), "P, P, P and 9 others");
  });
});

describe("realtime merge", () => {
  it("takes the event's reactions, but keeps ours when an event has none", () => {
    const known = { id: "m", reactions: [R("a", "u1")] };
    assert.deepEqual(keepReactions({ id: "m", reactions: [R("a", "u1", "u2")] }, known).reactions, [R("a", "u1", "u2")]);
    assert.deepEqual(keepReactions({ id: "m", reactions: [] }, known).reactions, []);
    assert.deepEqual(keepReactions({ id: "m" } as { id: string; reactions?: Reaction[] }, known).reactions, [R("a", "u1")]);
  });
});

describe("shared action list", () => {
  const ctx = { hasText: true, mine: false, canDelete: false, link: null, canPin: true, pinned: false };
  it("offers react first when allowed, and the quick row has the six", () => {
    assert.equal(messageActions({ ...ctx, canReact: true })[0].id, "react");
    assert.ok(!messageActions(ctx).some((a) => a.id === "react"));
    assert.equal(QUICK_REACTIONS.length, 6);
  });
});
