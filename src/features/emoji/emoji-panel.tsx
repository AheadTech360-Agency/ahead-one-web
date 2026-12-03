"use client";

import { Clock, Flag, Hand, Heart, Leaf, Lightbulb, Plane, Search, Smile, Trophy, Utensils, type LucideIcon } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { browserStore, useEmoji } from "./data";
import {
  pushRecent,
  readRecents,
  readTone,
  searchEmojis,
  TONE_NAMES,
  TONE_SWATCHES,
  withTone,
  writeRecents,
  writeTone,
  type Category,
} from "./logic";

/*
 * The picker panel (loaded lazily by emoji-picker.tsx). One scrolling list: a "Recently used" row, then every
 * category. Only the rows in view are rendered, so opening stays fast with ~1,900 emoji. Focus stays in the
 * search box: arrows move a highlighted cell (aria-activedescendant), Enter picks, Escape closes, and holding
 * Shift while picking keeps the panel open for more.
 */

const COLS = 8;
const CELL = 40;
const HEAD = 30;
const OVERSCAN = 160;
const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif';

const TAB_ICONS: Record<string, LucideIcon> = {
  recent: Clock,
  smileys: Smile,
  people: Hand,
  nature: Leaf,
  food: Utensils,
  activities: Trophy,
  travel: Plane,
  objects: Lightbulb,
  symbols: Heart,
  flags: Flag,
};

type Cell = { char: string; label: string };
type Section = { id: string; label: string; cells: Cell[] };
type Row = { kind: "head"; id: string; label: string; top: number } | { kind: "cells"; cells: Cell[]; start: number; top: number };

function buildRows(sections: Section[]): { rows: Row[]; total: number; tops: Record<string, number>; flat: Cell[] } {
  const rows: Row[] = [];
  const tops: Record<string, number> = {};
  const flat: Cell[] = [];
  let top = 0;
  for (const s of sections) {
    tops[s.id] = top;
    rows.push({ kind: "head", id: s.id, label: s.label, top });
    top += HEAD;
    for (let i = 0; i < s.cells.length; i += COLS) {
      const cells = s.cells.slice(i, i + COLS);
      rows.push({ kind: "cells", cells, start: flat.length, top });
      flat.push(...cells);
      top += CELL;
    }
  }
  return { rows, total: top, tops, flat };
}

export default function EmojiPanel({ onPick, onEscape }: { onPick: (char: string, keepOpen: boolean) => void; onEscape?: () => void }) {
  const cats = useEmoji();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [tone, setTone] = useState(() => readTone(browserStore()));
  const [toneOpen, setToneOpen] = useState(false);
  const [recents, setRecents] = useState<string[]>(() => readRecents(browserStore()));
  const [active, setActive] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewH, setViewH] = useState(288);

  useEffect(() => input.current?.focus(), [cats]);

  const sections = useMemo<Section[]>(() => {
    if (!cats) return [];
    if (query.trim()) {
      const hits = searchEmojis(cats, query);
      return [{ id: "search", label: hits.length ? "Results" : "", cells: hits.map((e) => ({ char: withTone(e, tone), label: e.label })) }];
    }
    const out: Section[] = [];
    if (recents.length) {
      const names = new Map<string, string>();
      for (const c of cats) for (const e of c.emojis) { names.set(e.char, e.label); e.skins?.forEach((s) => names.set(s, e.label)); }
      out.push({ id: "recent", label: "Recently used", cells: recents.map((char) => ({ char, label: names.get(char) ?? char })) });
    }
    for (const c of cats) out.push({ id: c.id, label: c.label, cells: c.emojis.map((e) => ({ char: withTone(e, tone), label: e.label })) });
    return out;
  }, [cats, query, tone, recents]);

  const { rows, total, tops, flat } = useMemo(() => buildRows(sections), [sections]);
  const searching = query.trim().length > 0;

  // Where each flat index sits, for up/down moves.
  const rowOf = (i: number) => {
    for (let r = rows.length - 1; r >= 0; r--) {
      const row = rows[r];
      if (row.kind === "cells" && row.start <= i) return r;
    }
    return 0;
  };

  function move(to: number) {
    const i = Math.max(0, Math.min(flat.length - 1, to));
    setActive(i);
    const el = scroller.current;
    const row = rows[rowOf(i)];
    if (!el || !row) return;
    // Keep a row's section heading in view when moving to its first row.
    const prev = rows[rowOf(i) - 1];
    const top = prev?.kind === "head" ? prev.top : row.top;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (row.top + CELL > el.scrollTop + el.clientHeight) el.scrollTop = row.top + CELL - el.clientHeight;
  }

  function vertical(dir: 1 | -1) {
    const r = rowOf(active);
    const row = rows[r];
    if (row?.kind !== "cells") return;
    const col = active - row.start;
    for (let n = r + dir; n >= 0 && n < rows.length; n += dir) {
      const t = rows[n];
      if (t.kind === "cells") return move(t.start + Math.min(col, t.cells.length - 1));
    }
  }

  function pick(i: number, keep: boolean) {
    const c = flat[i];
    if (!c) return;
    const next = pushRecent(recents, c.char);
    setRecents(next);
    writeRecents(browserStore(), next);
    onPick(c.char, keep);
    if (keep) input.current?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault();
        return vertical(1);
      case "ArrowUp":
        e.preventDefault();
        return vertical(-1);
      case "ArrowRight":
        if (query === "") {
          e.preventDefault();
          move(active + 1);
        }
        return;
      case "ArrowLeft":
        if (query === "") {
          e.preventDefault();
          move(active - 1);
        }
        return;
      case "Enter":
        e.preventDefault();
        return pick(active, e.shiftKey);
      case "Escape":
        // Clear a search first; a second Escape closes the panel (Radix handles that).
        if (query) {
          e.preventDefault();
          e.stopPropagation();
          setQuery("");
          setActive(0);
        } else onEscape?.();
        return;
    }
  }

  const activeSection = useMemo(() => {
    let cur = sections[0]?.id;
    for (const s of sections) if (tops[s.id] <= scrollTop + 8) cur = s.id;
    return cur;
  }, [sections, tops, scrollTop]);

  const visible = rows.filter((r) => r.top + (r.kind === "head" ? HEAD : CELL) >= scrollTop - OVERSCAN && r.top <= scrollTop + viewH + OVERSCAN);
  const tabs: { id: string; label: string }[] = [
    ...(recents.length ? [{ id: "recent", label: "Recently used" }] : []),
    ...(cats ?? []).map((c: Category) => ({ id: c.id, label: c.label })),
  ];
  const listId = `${id}-grid`;

  return (
    <div className="flex w-full flex-col">
      <div className="flex items-center gap-1.5 p-2 pb-1.5">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">Search emoji</span>
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-faint" aria-hidden />
          <input
            ref={input}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={flat[active] ? `${id}-c${active}` : undefined}
            autoComplete="off"
            spellCheck={false}
            placeholder="Search emoji"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
              if (scroller.current) scroller.current.scrollTop = 0;
            }}
            onKeyDown={onKeyDown}
            className="h-9 w-full rounded-sm border border-border-strong bg-surface pl-8 pr-2 text-13 text-fg outline-none placeholder:text-fg-faint focus:border-ring"
          />
        </label>
        <button
          type="button"
          aria-label={`Skin tone: ${TONE_NAMES[tone]}`}
          aria-expanded={toneOpen}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setToneOpen((o) => !o)}
          className={cn(
            "inline-flex size-9 shrink-0 items-center justify-center rounded-sm border border-border-strong text-16 hover:bg-hover",
            "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
            toneOpen && "bg-active",
          )}
          style={{ fontFamily: EMOJI_FONT }}
        >
          {`\u{1F44B}${TONE_SWATCHES[tone]}`}
        </button>
      </div>

      {toneOpen ? (
        <div role="radiogroup" aria-label="Skin tone" className="flex items-center justify-between gap-1 px-2 pb-1.5">
          {TONE_SWATCHES.map((s, t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={tone === t}
              aria-label={TONE_NAMES[t]}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setTone(t);
                writeTone(browserStore(), t);
                setToneOpen(false);
                input.current?.focus();
              }}
              className={cn(
                "inline-flex h-9 flex-1 items-center justify-center rounded-sm text-20 hover:bg-hover",
                "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
                tone === t && "bg-accent-subtle ring-1 ring-accent",
              )}
              style={{ fontFamily: EMOJI_FONT }}
            >
              {`\u{1F44B}${s}`}
            </button>
          ))}
        </div>
      ) : (
        <div role="tablist" aria-label="Emoji categories" className={cn("flex items-center justify-between px-1.5", searching && "pointer-events-none opacity-40")}>
          {tabs.map((t) => {
            const Icon = TAB_ICONS[t.id] ?? Smile;
            const on = !searching && activeSection === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={on}
                aria-label={t.label}
                title={t.label}
                tabIndex={-1}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  if (scroller.current) scroller.current.scrollTop = tops[t.id] ?? 0;
                }}
                className={cn(
                  "relative inline-flex h-9 min-w-8 flex-1 items-center justify-center rounded-sm text-fg-faint hover:bg-hover hover:text-fg",
                  on && "text-accent-text after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-accent",
                )}
              >
                <Icon className="size-4" aria-hidden />
              </button>
            );
          })}
        </div>
      )}

      <div className="mx-0 h-px bg-border" aria-hidden />
      <div
        ref={(el) => {
          scroller.current = el;
          if (el && el.clientHeight && el.clientHeight !== viewH) setViewH(el.clientHeight);
        }}
        id={listId}
        role="listbox"
        aria-label="Emoji"
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        className="relative h-72 overflow-y-auto overscroll-contain px-1"
      >
        {!cats ? (
          <div className="grid grid-cols-8 gap-0 p-1" aria-busy="true" aria-label="Loading emoji">
            {Array.from({ length: 40 }, (_, i) => (
              <span key={i} className="m-1.5 size-7 animate-pulse rounded-full bg-active" />
            ))}
          </div>
        ) : searching && flat.length === 0 ? (
          <p className="px-3 py-10 text-center text-13 text-fg-muted">No emoji match &ldquo;{query.trim()}&rdquo;.</p>
        ) : (
          <div style={{ height: total }} className="relative">
            {visible.map((r) =>
              r.kind === "head" ? (
                <div
                  key={`h-${r.id}`}
                  role="presentation"
                  style={{ top: r.top, height: HEAD }}
                  className="absolute inset-x-0 flex items-end px-2 pb-1 text-12 font-medium text-fg-muted"
                >
                  {r.label}
                </div>
              ) : (
                <div key={`r-${r.start}`} role="presentation" style={{ top: r.top, height: CELL }} className="absolute inset-x-0 flex">
                  {r.cells.map((c, j) => {
                    const i = r.start + j;
                    return (
                      <button
                        key={`${c.char}-${j}`}
                        id={`${id}-c${i}`}
                        type="button"
                        role="option"
                        aria-selected={i === active}
                        aria-label={c.label}
                        tabIndex={-1}
                        onMouseDown={(e) => e.preventDefault()}
                        onMouseEnter={() => setActive(i)}
                        onClick={(e) => pick(i, e.shiftKey)}
                        style={{ width: CELL, height: CELL, fontFamily: EMOJI_FONT }}
                        className={cn("inline-flex shrink-0 items-center justify-center rounded-sm text-24 leading-none", i === active && "bg-hover ring-1 ring-ring")}
                      >
                        {c.char}
                      </button>
                    );
                  })}
                </div>
              ),
            )}
          </div>
        )}
      </div>
      <p className="border-t border-border px-3 py-1.5 text-11 text-fg-faint" aria-hidden>
        <span className="font-medium text-fg-muted">Shift</span> + click to pick several
      </p>
    </div>
  );
}
