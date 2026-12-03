import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  buildCategories,
  completedShortcode,
  insertAt,
  MAX_RECENTS,
  pushRecent,
  readRecents,
  readTone,
  RECENTS_KEY,
  searchEmojis,
  shortcodeQuery,
  suggestShortcodes,
  TONE_KEY,
  withTone,
  writeRecents,
  writeTone,
  type RawGroup,
} from "./logic.ts";

const raw = JSON.parse(readFileSync(new URL("./emoji-data.json", import.meta.url), "utf8")) as RawGroup[];
const cats = buildCategories(raw);
const mem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe("emoji data", () => {
  it("builds the nine categories in order", () => {
    assert.deepEqual(cats.map((c) => c.id), ["smileys", "people", "nature", "food", "activities", "travel", "objects", "symbols", "flags"]);
    assert.ok(cats.every((c) => c.emojis.length > 50));
  });
  it("is native unicode text with no urls", () => {
    assert.ok(!/https?:/.test(JSON.stringify(raw)));
  });
  it("search ranks exact and prefix matches first", () => {
    const r = searchEmojis(cats, "smile");
    assert.ok(r.length > 3);
    assert.ok(r[0].label.includes("smil") || r[0].code.startsWith("smil"));
    assert.equal(searchEmojis(cats, "thumbs up")[0]?.char, "\u{1F44D}");
    assert.equal(searchEmojis(cats, "  ").length, 0);
    assert.equal(searchEmojis(cats, "zzzzqqq").length, 0);
  });
  it("search finds by tag and by shortcode with colons", () => {
    assert.ok(searchEmojis(cats, "lol").length > 0);
    assert.equal(searchEmojis(cats, ":heart:")[0]?.code.includes("heart"), true);
  });
  it("applies a skin tone only to emoji that have one", () => {
    const wave = cats[1].emojis.find((e) => e.label === "waving hand")!;
    assert.equal(withTone(wave, 0), wave.char);
    assert.notEqual(withTone(wave, 3), wave.char);
    assert.equal(withTone(wave, 3), wave.skins![2]);
    const grin = cats[0].emojis[0];
    assert.equal(withTone(grin, 4), grin.char);
  });
});

describe("recently used", () => {
  it("puts the newest first, de-duplicates and caps", () => {
    assert.deepEqual(pushRecent(["a", "b", "c"], "b"), ["b", "a", "c"]);
    const many = Array.from({ length: 30 }, (_, i) => `e${i}`).reduce<string[]>((l, c) => pushRecent(l, c), []);
    assert.equal(many.length, MAX_RECENTS);
    assert.equal(many[0], "e29");
  });
  it("round trips through storage and survives bad data or a throwing store", () => {
    const s = mem();
    writeRecents(s, ["x", "y"]);
    assert.deepEqual(readRecents(s), ["x", "y"]);
    s.setItem(RECENTS_KEY, "{not json");
    assert.deepEqual(readRecents(s), []);
    s.setItem(RECENTS_KEY, JSON.stringify([1, "ok", null]));
    assert.deepEqual(readRecents(s), ["ok"]);
    const boom = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    };
    assert.deepEqual(readRecents(boom), []);
    assert.doesNotThrow(() => writeRecents(boom, ["x"]));
    assert.deepEqual(readRecents(null), []);
  });
  it("remembers the skin tone and ignores junk", () => {
    const s = mem();
    assert.equal(readTone(s), 0);
    writeTone(s, 4);
    assert.equal(readTone(s), 4);
    s.setItem(TONE_KEY, "9");
    assert.equal(readTone(s), 0);
    assert.equal(readTone(null), 0);
  });
});

describe("insertion and shortcodes", () => {
  it("inserts at the caret, over a selection, and clamps", () => {
    assert.deepEqual(insertAt("hello world", 5, 5, "\u{1F600}"), { value: "hello\u{1F600} world", caret: 7 });
    assert.deepEqual(insertAt("hello world", 6, 11, "x"), { value: "hello x", caret: 7 });
    assert.deepEqual(insertAt("hi", 99, 99, "x"), { value: "hix", caret: 3 });
    assert.deepEqual(insertAt("", 0, 0, "x"), { value: "x", caret: 1 });
  });
  it("detects :xx only at a word start with two or more letters", () => {
    assert.deepEqual(shortcodeQuery("hi :sm", 6), { query: "sm", start: 3 });
    assert.deepEqual(shortcodeQuery(":th", 3), { query: "th", start: 0 });
    assert.equal(shortcodeQuery("hi :s", 5), null);
    assert.equal(shortcodeQuery("at 10:30", 8), null);
    assert.equal(shortcodeQuery("http://ab", 9), null);
    assert.equal(shortcodeQuery("a :sm more", 4), null);
  });
  it("suggests by shortcode, prefix first", () => {
    const s = suggestShortcodes(cats, "thumbs");
    assert.ok(s.length > 0 && s.length <= 6);
    assert.ok(s[0].code.startsWith("thumbs"));
    assert.equal(suggestShortcodes(cats, "qqqqq").length, 0);
  });
  it("completes a typed :shortcode:", () => {
    const r = completedShortcode("nice :tada:", 11, cats);
    assert.equal(r?.char, "\u{1F389}");
    assert.equal(r?.start, 5);
    assert.equal(completedShortcode("nice :notacode:", 15, cats), null);
  });
});
