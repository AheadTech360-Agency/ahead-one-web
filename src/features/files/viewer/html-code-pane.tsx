"use client";

import { ChevronDown, ChevronUp, X } from "lucide-react";
import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, forwardRef } from "react";
import { cn } from "@/lib/utils";
import { findMatches, stepMatch, type Match } from "./html-doc";
import { lineTexts, markLine, splitLines, tokenizeHtml, type Token } from "./html-tokens";
import { ViewerButton as IconButton } from "./viewer-button";
import "./html-view.css";

const LINE_H = 20;
const CHUNK = 80;
const EMPTY: ReadonlyMap<number, number> = new Map();

export type CodePaneHandle = { openFind: () => void };

/** Windowed, read-only, highlighted source with line numbers and find. Only the chunks near the viewport are in the DOM. */
export const HtmlCodePane = forwardRef<CodePaneHandle, { source: string; wrap: boolean }>(function HtmlCodePane({ source, wrap }, ref) {
  const lines = useMemo(() => splitLines(tokenizeHtml(source)), [source]);
  const texts = useMemo(() => lineTexts(lines), [lines]);
  const chunks = Math.max(1, Math.ceil(lines.length / CHUNK));
  const digits = String(lines.length).length;

  const scroller = useRef<HTMLDivElement>(null);
  const findInput = useRef<HTMLInputElement>(null);
  const [view, setView] = useState({ top: 0, h: 600, w: 0 });
  // Measured chunk heights are only valid for the width, wrap setting and text they were measured at.
  const layoutKey = `${wrap}|${view.w}|${lines.length}`;
  const [measured, setMeasured] = useState<{ key: string; map: ReadonlyMap<number, number> }>({ key: "", map: new Map() });
  const heights = measured.key === layoutKey ? measured.map : EMPTY;
  const els = useRef(new Map<number, HTMLDivElement>());

  const [findOpen, setFindOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const matches = useMemo(() => (findOpen ? findMatches(texts, query) : []), [findOpen, texts, query]);
  const current = matches.length ? Math.min(active, matches.length - 1) : 0;

  useImperativeHandle(
    ref,
    () => ({
      openFind: () => {
        setFindOpen(true);
        requestAnimationFrame(() => findInput.current?.select());
      },
    }),
    [],
  );

  // Track the scroller's size and scroll position.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const read = () => setView((v) => (v.top === el.scrollTop && v.h === el.clientHeight && v.w === el.clientWidth ? v : { top: el.scrollTop, h: el.clientHeight, w: el.clientWidth }));
    read();
    el.addEventListener("scroll", read, { passive: true });
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", read);
      ro.disconnect();
    };
  }, []);

  const chunkHeight = (c: number) => heights.get(c) ?? Math.min(CHUNK, lines.length - c * CHUNK) * LINE_H;
  const tops: number[] = [];
  let total = 0;
  for (let c = 0; c < chunks; c++) {
    tops.push(total);
    total += chunkHeight(c);
  }
  const from = Math.max(0, tops.findLastIndex((t) => t <= view.top - view.h) );
  let to = from;
  while (to < chunks - 1 && tops[to + 1]! < view.top + view.h * 2) to++;

  // Measure what is on screen so wrapped lines settle on their real height. It only sets state when a height differs.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    let next: Map<number, number> | null = null;
    els.current.forEach((el, c) => {
      const h = el.offsetHeight;
      if (h > 0 && heights.get(c) !== h && (wrap || h !== Math.min(CHUNK, lines.length - c * CHUNK) * LINE_H)) {
        next ??= new Map(heights);
        next.set(c, h);
      }
    });
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (next) setMeasured({ key: layoutKey, map: next });
  });

  const byLine = useMemo(() => {
    const m = new Map<number, Match[]>();
    for (const x of matches) {
      const a = m.get(x.line);
      if (a) a.push(x);
      else m.set(x.line, [x]);
    }
    return m;
  }, [matches]);

  // Bring the active match into view.
  useEffect(() => {
    const m = matches[current];
    if (!m) return;
    const el = scroller.current;
    if (!el) return;
    const c = Math.floor(m.line / CHUNK);
    let top = 0;
    for (let i = 0; i < c; i++) top += heights.get(i) ?? Math.min(CHUNK, lines.length - i * CHUNK) * LINE_H;
    const lineTop = wrap ? top : top + (m.line - c * CHUNK) * LINE_H;
    if (lineTop < el.scrollTop + 8 || lineTop > el.scrollTop + el.clientHeight - LINE_H * 3) el.scrollTop = Math.max(0, lineTop - el.clientHeight / 3);
    // Wrapped lines are only exact once drawn: settle on the line itself next frame.
    requestAnimationFrame(() => {
      const row = el.querySelector<HTMLElement>(`[data-line="${m.line}"]`);
      const mark = row?.querySelector<HTMLElement>("mark[data-active='1']");
      (mark ?? row)?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, matches]);

  const go = (dir: 1 | -1) => setActive((i) => stepMatch(Math.min(i, Math.max(matches.length - 1, 0)), matches.length, dir));
  const closeFind = () => {
    setFindOpen(false);
    scroller.current?.focus({ preventScroll: true });
  };

  const gutterW = `${digits + 2}ch`;
  const rendered: React.ReactNode[] = [];
  for (let c = from; c <= to; c++) {
    const rows: React.ReactNode[] = [];
    for (let l = c * CHUNK; l < Math.min(lines.length, (c + 1) * CHUNK); l++) {
      rows.push(<Row key={l} n={l} toks={lines[l]!} width={gutterW} wrap={wrap} ranges={byLine.get(l)} activeMatch={matches[current]} />);
    }
    rendered.push(
      <div
        key={c}
        ref={(el) => {
          if (el) els.current.set(c, el);
          else els.current.delete(c);
        }}
      >
        {rows}
      </div>,
    );
  }
  const bottom = Math.max(0, total - (tops[to]! + chunkHeight(to)));

  return (
    <div className="hv-code flex size-full min-h-0 flex-col bg-surface text-fg">
      {findOpen && (
        <div role="search" className="flex items-center gap-1 border-b border-border-subtle bg-surface-sunken px-2 py-1.5">
          <input
            ref={findInput}
            autoFocus
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                go(e.shiftKey ? -1 : 1);
              } else if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                closeFind();
              }
            }}
            placeholder="Find in source"
            aria-label="Find in source"
            className="h-7 min-w-0 flex-1 rounded-xs border border-border-strong bg-surface px-2 text-13 text-fg placeholder:text-fg-faint focus-visible:outline-2 focus-visible:outline-ring"
          />
          <span className="min-w-16 text-center text-12 text-fg-muted tabular" role="status" aria-live="polite">
            {query === "" ? "" : matches.length === 0 ? "No matches" : `${current + 1} of ${matches.length}${matches.length >= 5000 ? "+" : ""}`}
          </span>
          <IconButton label="Previous match" shortcut={["Shift+Enter"]} size="sm" onClick={() => go(-1)} disabled={matches.length === 0}>
            <ChevronUp aria-hidden />
          </IconButton>
          <IconButton label="Next match" shortcut={["Enter"]} size="sm" onClick={() => go(1)} disabled={matches.length === 0}>
            <ChevronDown aria-hidden />
          </IconButton>
          <IconButton label="Close find" shortcut={["Esc"]} size="sm" onClick={closeFind}>
            <X aria-hidden />
          </IconButton>
        </div>
      )}
      <div
        ref={scroller}
        tabIndex={0}
        role="region"
        aria-label="HTML source"
        data-testid="html-source"
        className={cn("min-h-0 flex-1 overflow-auto font-mono text-13 leading-5 outline-offset-[-2px] focus-visible:outline-2 focus-visible:outline-ring", !wrap && "[&>div]:min-w-fit")}
      >
        <div style={{ height: tops[from] }} aria-hidden />
        {rendered}
        <div style={{ height: bottom }} aria-hidden />
      </div>
      <p className="border-t border-border-subtle px-3 py-1.5 text-12 text-fg-muted tabular">
        {lines.length} {lines.length === 1 ? "line" : "lines"}
      </p>
    </div>
  );
});

function Row({ n, toks, width, wrap, ranges, activeMatch }: { n: number; toks: Token[]; width: string; wrap: boolean; ranges?: Match[]; activeMatch?: Match }) {
  const parts = ranges ? markLine(toks, ranges.map((r) => ({ start: r.start, end: r.end, active: r === activeMatch }))) : null;
  return (
    <div className="flex" data-line={n}>
      <span
        aria-hidden
        className="sticky left-0 z-[1] shrink-0 select-none border-r border-border-subtle bg-surface-sunken px-2 text-right text-fg-faint tabular"
        style={{ width }}
      >
        {n + 1}
      </span>
      <span className={cn("min-w-0 flex-1 px-3", wrap ? "whitespace-pre-wrap break-words" : "whitespace-pre")}>
        {parts
          ? parts.map((p, i) => <Piece key={i} t={p.t} v={p.v} m={p.m} />)
          : toks.map((p, i) => <Piece key={i} t={p.t} v={p.v} m={0} />)}
      </span>
    </div>
  );
}

function Piece({ t, v, m }: { t: Token["t"]; v: string; m: 0 | 1 | 2 }) {
  const inner = t === "plain" || t === "punct" ? v : <span data-tok={t}>{v}</span>;
  return m === 0 ? <>{inner}</> : <mark data-active={m === 2 ? "1" : undefined}>{inner}</mark>;
}
