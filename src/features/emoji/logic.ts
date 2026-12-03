/*
 * Pure emoji logic (no React, no "@/" imports, so `npm test` runs it): categories, search, skin tones,
 * recently used, and the ":smile:" shortcode helpers. The data file is built by scripts/build-emoji-data.mjs.
 */

/** [char, label, extra search terms, shortcode, five skin-tone variants (only for emoji that have them)]. */
export type RawEmoji = [string, string, string, string, string[]?];
export type RawGroup = { g: number; e: RawEmoji[] };

export type Emoji = { char: string; label: string; terms: string; code: string; skins?: string[] };
export type Category = { id: string; label: string; emojis: Emoji[] };

/** Emojibase group number to our category id and label (group 2 is skin-tone components and is never built). */
const GROUPS: Record<number, { id: string; label: string }> = {
  0: { id: "smileys", label: "Smileys" },
  1: { id: "people", label: "People" },
  3: { id: "nature", label: "Animals and nature" },
  4: { id: "food", label: "Food and drink" },
  6: { id: "activities", label: "Activities" },
  5: { id: "travel", label: "Travel and places" },
  7: { id: "objects", label: "Objects" },
  8: { id: "symbols", label: "Symbols" },
  9: { id: "flags", label: "Flags" },
};
const ORDER = [0, 1, 3, 4, 6, 5, 7, 8, 9];

export function buildCategories(raw: RawGroup[]): Category[] {
  const byGroup = new Map(raw.map((r) => [r.g, r.e]));
  return ORDER.flatMap((g) => {
    const rows = byGroup.get(g);
    if (!rows?.length) return [];
    return [
      {
        ...GROUPS[g],
        emojis: rows.map(([char, label, terms, code, skins]) => ({ char, label, terms, code, ...(skins ? { skins } : {}) })),
      },
    ];
  });
}

/* ---------- Skin tones ---------- */

/** 0 is the default yellow; 1 to 5 are light to dark. */
export const TONE_SWATCHES = ["", "\u{1F3FB}", "\u{1F3FC}", "\u{1F3FD}", "\u{1F3FE}", "\u{1F3FF}"] as const;
export const TONE_NAMES = ["Default", "Light", "Medium light", "Medium", "Medium dark", "Dark"] as const;

export function withTone(e: Pick<Emoji, "char" | "skins">, tone: number): string {
  return tone >= 1 && tone <= 5 && e.skins?.[tone - 1] ? e.skins[tone - 1] : e.char;
}

/* ---------- Search ---------- */

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

/** Ranked matches: exact, label or shortcode starts with the query, a label word starts with it, a tag, then contains. */
export function searchEmojis(cats: readonly Category[], query: string, limit = 150): Emoji[] {
  const q = norm(query.trim().replace(/^:|:$/g, ""));
  if (!q) return [];
  const scored: { e: Emoji; s: number; i: number }[] = [];
  let i = 0;
  for (const c of cats) {
    for (const e of c.emojis) {
      const label = norm(e.label);
      const code = e.code.toLowerCase();
      let s = -1;
      if (label === q || code === q) s = 0;
      else if (label.startsWith(q) || code.startsWith(q)) s = 1;
      else if (label.split(/[\s:,-]+/).some((w) => w.startsWith(q))) s = 2;
      else if (norm(e.terms).split(" ").some((w) => w.startsWith(q))) s = 3;
      else if (label.includes(q)) s = 4;
      if (s >= 0) scored.push({ e, s, i });
      i++;
    }
  }
  return scored.sort((a, b) => a.s - b.s || a.i - b.i).slice(0, limit).map((x) => x.e);
}

/* ---------- Recently used and the remembered tone (localStorage, never throwing) ---------- */

export type KeyValueStore = Pick<Storage, "getItem" | "setItem">;
export const RECENTS_KEY = "ahead-one.emoji.recent";
export const TONE_KEY = "ahead-one.emoji.tone";
export const MAX_RECENTS = 16;

export function pushRecent(list: readonly string[], char: string, max = MAX_RECENTS): string[] {
  return [char, ...list.filter((c) => c !== char)].slice(0, max);
}

export function readRecents(store: KeyValueStore | null): string[] {
  try {
    const v: unknown = JSON.parse(store?.getItem(RECENTS_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 32).slice(0, MAX_RECENTS) : [];
  } catch {
    return [];
  }
}

export function writeRecents(store: KeyValueStore | null, list: readonly string[]): void {
  try {
    store?.setItem(RECENTS_KEY, JSON.stringify(list.slice(0, MAX_RECENTS)));
  } catch {
    /* private mode or full storage: recents just won't persist */
  }
}

export function readTone(store: KeyValueStore | null): number {
  try {
    const n = Number(store?.getItem(TONE_KEY));
    return Number.isInteger(n) && n >= 0 && n <= 5 ? n : 0;
  } catch {
    return 0;
  }
}

export function writeTone(store: KeyValueStore | null, tone: number): void {
  try {
    store?.setItem(TONE_KEY, String(tone));
  } catch {
    /* ignore */
  }
}

/* ---------- Text insertion and ":shortcode" suggestions ---------- */

/** Replace the selection [start, end) with `insert`; the caret lands after it. */
export function insertAt(text: string, start: number, end: number, insert: string): { value: string; caret: number } {
  const a = Math.max(0, Math.min(start, text.length));
  const b = Math.max(a, Math.min(end, text.length));
  return { value: text.slice(0, a) + insert + text.slice(b), caret: a + insert.length };
}

/** ":sm" right before the caret, at the start of a word (so "10:30" and "http://x" never trigger). */
export function shortcodeQuery(text: string, caret: number): { query: string; start: number } | null {
  const m = /(^|[\s(])(:([a-z0-9_+-]{2,30}))$/i.exec(text.slice(0, caret));
  if (!m) return null;
  return { query: m[3], start: caret - m[2].length };
}

/** A finished ":smile:" right before the caret that names a real emoji. */
export function completedShortcode(text: string, caret: number, cats: readonly Category[]): { char: string; start: number } | null {
  const m = /(^|[\s(]):([a-z0-9_+-]{2,30}):$/i.exec(text.slice(0, caret));
  if (!m) return null;
  const code = m[2].toLowerCase();
  for (const c of cats) for (const e of c.emojis) if (e.code === code) return { char: e.char, start: caret - m[2].length - 2 };
  return null;
}

/** Suggestions for ":sm": shortcodes that start with it first, then ones that contain it. */
export function suggestShortcodes(cats: readonly Category[], query: string, limit = 6): Emoji[] {
  const q = query.toLowerCase();
  const starts: Emoji[] = [];
  const has: Emoji[] = [];
  for (const c of cats) {
    for (const e of c.emojis) {
      if (!e.code) continue;
      if (e.code.startsWith(q)) starts.push(e);
      else if (e.code.includes(q)) has.push(e);
    }
  }
  return [...starts, ...has].slice(0, limit);
}
