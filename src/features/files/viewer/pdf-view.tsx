"use client";

import { ChevronDown, ChevronUp, CircleAlert, Download, Minus, Plus, RotateCw, Search, StretchHorizontal, X } from "lucide-react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { errorMessage } from "@/lib/api/client";
import type { Attachment } from "@/lib/api/types";
import { Button } from "@/ui/button";
import { ViewerButton as IconButton } from "./viewer-button";
import { Spinner } from "@/ui/spinner";
import { downloadFile } from "../api";
import { clampPage, clampZoom, currentPage, matchingRuns, outputScale, pdfFitScale, splitByQuery, stepMatch, type PdfMatch } from "./pdf-math";
import { loadPdfjs } from "./pdfjs";
import { prefersReducedMotion, useSignedUrl } from "./use-signed-url";
import "./pdf-view.css";

type Size = { w: number; h: number };
type LoadState =
  | { status: "loading"; percent: number | null }
  | { status: "error"; kind: "password" | "invalid" | "network" }
  | { status: "ready"; doc: PDFDocumentProxy };

const tool = "text-white/80 hover:bg-white/12 hover:text-white active:bg-white/20 focus-visible:outline-white disabled:opacity-40";

/** A PDF drawn in the page by pdf.js: page navigator, zoom and text search. The file is fetched as one GET from its signed URL. */
export function PdfView({ a, canDownload = true }: { a: Pick<Attachment, "id" | "filename">; canDownload?: boolean }) {
  const q = useSignedUrl(a.id);
  const [round, setRound] = useState(0);
  if (q.isPending) return <PdfNotice busy label="Loading PDF" />;
  if (q.isError || !q.data) {
    return (
      <PdfNotice
        title="Couldn't load this PDF"
        text={q.isError ? errorMessage(q.error) : "Try again in a moment."}
        onRetry={() => void q.refetch()}
      />
    );
  }
  return (
    <PdfDocument
      key={round}
      a={a}
      initialUrl={q.data.url}
      canDownload={canDownload}
      onRetry={async () => {
        await q.refetch();
        setRound((r) => r + 1);
      }}
    />
  );
}

function PdfNotice({
  busy,
  label,
  title,
  text,
  onRetry,
  action,
}: {
  busy?: boolean;
  label?: string;
  title?: string;
  text?: string;
  onRetry?: () => void;
  action?: React.ReactNode;
}) {
  if (busy) {
    return (
      <div role="status" className="flex size-full min-h-48 flex-col items-center justify-center gap-2 text-13 text-white/80">
        <Spinner size={22} label={label ?? "Loading"} />
        <span>{label}</span>
      </div>
    );
  }
  return (
    <div role="alert" className="flex size-full min-h-48 flex-col items-center justify-center gap-3 p-6 text-center">
      <CircleAlert className="size-6 text-white/80" aria-hidden />
      <p className="text-14 font-semibold text-white">{title}</p>
      <p className="max-w-sm text-13 text-white/70">{text}</p>
      <div className="flex gap-2">
        {onRetry && (
          <Button size="sm" variant="secondary" onClick={onRetry}>
            <RotateCw aria-hidden /> Try again
          </Button>
        )}
        {action}
      </div>
    </div>
  );
}

function PdfDocument({
  a,
  initialUrl,
  canDownload,
  onRetry,
}: {
  a: Pick<Attachment, "id" | "filename">;
  initialUrl: string;
  canDownload: boolean;
  onRetry: () => void;
}) {
  // The signed URL only matters at the start: the whole file is read once.
  const [url] = useState(initialUrl);
  const [load, setLoad] = useState<LoadState>({ status: "loading", percent: null });

  useEffect(() => {
    let cancelled = false;
    let task: { destroy: () => Promise<void> } | null = null;
    void (async () => {
      try {
        const pdfjs = await loadPdfjs();
        if (cancelled) return;
        const t = pdfjs.getDocument({ url, disableRange: true, disableStream: true });
        task = t;
        t.onProgress = ({ loaded, total }: { loaded: number; total: number }) => {
          if (!cancelled && total > 0) setLoad({ status: "loading", percent: Math.min(99, Math.round((loaded / total) * 100)) });
        };
        const doc = await t.promise;
        if (!cancelled) setLoad({ status: "ready", doc });
      } catch (e) {
        if (cancelled) return;
        const name = (e as { name?: string } | null)?.name;
        setLoad({ status: "error", kind: name === "PasswordException" ? "password" : name === "InvalidPDFException" ? "invalid" : "network" });
      }
    })();
    return () => {
      cancelled = true;
      void task?.destroy().catch(() => {});
    };
  }, [url]);

  if (load.status === "loading") return <PdfNotice busy label={load.percent ? `Loading PDF, ${load.percent}%` : "Loading PDF"} />;
  if (load.status === "error") {
    const download = canDownload ? (
      <Button size="sm" onClick={() => void downloadFile(a.id).catch(() => {})}>
        <Download aria-hidden /> Download
      </Button>
    ) : undefined;
    return load.kind === "password" ? (
      <PdfNotice title="This PDF is password protected" text="It can't be shown here. Download it to open it with your PDF app." action={download} />
    ) : load.kind === "invalid" ? (
      <PdfNotice title="This file isn't a readable PDF" text="It may be damaged. Try downloading it." action={download} />
    ) : (
      <PdfNotice
        title="Couldn't show this PDF"
        text="The file didn't load. Check your connection and try again."
        onRetry={onRetry}
        action={download}
      />
    );
  }
  return <PdfPages doc={load.doc} />;
}

function PdfPages({ doc }: { doc: PDFDocumentProxy }) {
  const total = doc.numPages;
  const scroller = useRef<HTMLDivElement>(null);
  const pageEls = useRef<(HTMLDivElement | null)[]>([]);
  const [width, setWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [sizes, setSizes] = useState<Record<number, Size>>({});
  const [base, setBase] = useState<Size | null>(null);
  const [page, setPage] = useState(1);
  const [pageDraft, setPageDraft] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<{ q: string; matches: PdfMatch[] } | null>(null);
  const [active, setActive] = useState(0);
  const textCache = useRef(new Map<number, string[]>());
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    void doc.getPage(1).then((p) => {
      if (cancelled) return;
      const v = p.getViewport({ scale: 1 });
      setBase({ w: v.width, h: v.height });
    });
    return () => {
      cancelled = true;
    };
  }, [doc]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round((e?.contentRect.width ?? 0) / 8) * 8));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const fit = base ? pdfFitScale(width, base.w) : 1;
  const cssScale = fit * zoom;

  const goToPage = useCallback((n: number) => {
    const el = pageEls.current[n - 1];
    const sc = scroller.current;
    if (!el || !sc) return;
    sc.scrollTo({ top: Math.max(0, el.offsetTop - 12), behavior: "auto" });
  }, []);

  const rafScroll = useRef(0);
  const onScroll = () => {
    if (rafScroll.current) return;
    rafScroll.current = requestAnimationFrame(() => {
      rafScroll.current = 0;
      const sc = scroller.current;
      if (!sc) return;
      const tops = pageEls.current.map((el) => el?.offsetTop ?? 0);
      setPage(currentPage(tops, sc.scrollTop, sc.clientHeight));
    });
  };
  useEffect(() => () => cancelAnimationFrame(rafScroll.current), []);

  /* ---------- Search ---------- */

  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      const found: PdfMatch[] = [];
      for (let n = 1; n <= total; n++) {
        if (cancelled) return;
        let runs = textCache.current.get(n);
        if (!runs) {
          const p = await doc.getPage(n);
          const tc = await p.getTextContent();
          runs = tc.items.map((it) => ("str" in it ? it.str : ""));
          textCache.current.set(n, runs);
        }
        matchingRuns(runs, q).forEach((_, k) => found.push({ page: n, k }));
      }
      if (cancelled) return;
      setResult({ q, matches: found });
      setActive(0);
      if (found[0]) goToPage(found[0].page);
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, doc, total, goToPage]);

  const trimmed = query.trim();
  const ready = result && result.q === trimmed;
  const matches = ready ? result.matches : [];
  const searching = trimmed !== "" && !ready;
  const activeMatch = matches[active];

  function jump(dir: 1 | -1) {
    if (matches.length === 0) return;
    const next = stepMatch(active, matches.length, dir);
    setActive(next);
    const m = matches[next];
    if (m) goToPage(m.page);
  }

  const commitPage = () => {
    if (pageDraft !== null) {
      const n = clampPage(Number(pageDraft), total);
      setPage(n);
      goToPage(n);
    }
    setPageDraft(null);
  };

  const pageNumbers = useMemo(() => Array.from({ length: total }, (_, i) => i + 1), [total]);
  const onSize = useCallback((n: number, s: Size) => setSizes((prev) => (prev[n]?.w === s.w && prev[n]?.h === s.h ? prev : { ...prev, [n]: s })), []);

  return (
    <div className="flex size-full min-h-0 flex-col">
      <div role="toolbar" aria-label="PDF controls" className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-white/10 bg-black/30 px-2 py-1">
        <div className="flex items-center gap-1">
          <IconButton label="Previous page" size="sm" className={tool} disabled={page <= 1} onClick={() => goToPage(page - 1)}>
            <ChevronUp aria-hidden />
          </IconButton>
          <label className="flex items-center gap-1 text-12 text-white/80 tabular">
            <span className="sr-only">Page number</span>
            <input
              inputMode="numeric"
              value={pageDraft ?? String(page)}
              onChange={(e) => setPageDraft(e.target.value.replace(/\D/g, "").slice(0, 5))}
              onFocus={(e) => e.currentTarget.select()}
              onBlur={commitPage}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitPage();
                  e.currentTarget.blur();
                }
              }}
              className="h-7 w-11 rounded-sm border border-white/20 bg-black/30 px-1 text-center text-12 text-white focus-visible:outline-2 focus-visible:outline-white"
            />
            <span aria-hidden>of {total}</span>
            <span className="sr-only">of {total} pages</span>
          </label>
          <IconButton label="Next page" size="sm" className={tool} disabled={page >= total} onClick={() => goToPage(page + 1)}>
            <ChevronDown aria-hidden />
          </IconButton>
        </div>
        <div className="flex items-center gap-1">
          <IconButton label="Zoom out" size="sm" className={tool} disabled={zoom <= 0.5} onClick={() => setZoom((z) => clampZoom(z / 1.25))}>
            <Minus aria-hidden />
          </IconButton>
          <span className="min-w-10 text-center text-12 text-white/80 tabular" aria-live="polite">
            {Math.round(zoom * 100)}%
          </span>
          <IconButton label="Zoom in" size="sm" className={tool} disabled={zoom >= 4} onClick={() => setZoom((z) => clampZoom(z * 1.25))}>
            <Plus aria-hidden />
          </IconButton>
          <IconButton label="Fit to width" size="sm" className={tool} disabled={zoom === 1} onClick={() => setZoom(1)}>
            <StretchHorizontal aria-hidden />
          </IconButton>
        </div>
        <form
          role="search"
          className="ml-auto flex items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            jump(1);
          }}
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-white/60" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && e.shiftKey) {
                  e.preventDefault();
                  jump(-1);
                }
              }}
              placeholder="Find in document"
              aria-label="Find in document"
              className="h-7 w-36 rounded-sm border border-white/20 bg-black/30 pl-7 pr-2 text-12 text-white placeholder:text-white/50 focus-visible:outline-2 focus-visible:outline-white sm:w-48"
            />
          </div>
          {trimmed !== "" && (
            <span role="status" className="min-w-14 text-12 text-white/80 tabular">
              {searching ? "Searching" : matches.length === 0 ? "No matches" : `${active + 1} of ${matches.length}`}
            </span>
          )}
          <IconButton label="Previous match" size="sm" className={tool} disabled={matches.length === 0} onClick={() => jump(-1)}>
            <ChevronUp aria-hidden />
          </IconButton>
          <IconButton label="Next match" size="sm" className={tool} disabled={matches.length === 0} onClick={() => jump(1)}>
            <ChevronDown aria-hidden />
          </IconButton>
          {trimmed !== "" && (
            <IconButton label="Clear search" size="sm" className={tool} onClick={() => setQuery("")}>
              <X aria-hidden />
            </IconButton>
          )}
        </form>
      </div>
      <div
        ref={(el) => {
          scroller.current = el;
          setScrollEl(el);
        }}
        onScroll={onScroll}
        tabIndex={0}
        role="region"
        aria-label="PDF pages"
        data-testid="pdf-scroller"
        className="relative min-h-0 flex-1 overflow-auto bg-black/25 px-4 py-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
      >
        <div className="mx-auto flex w-max min-w-full flex-col items-center gap-3">
          {pageNumbers.map((n) => (
            <PdfPage
              key={n}
              doc={doc}
              n={n}
              cssScale={cssScale}
              size={sizes[n] ?? base}
              root={scrollEl}
              hitQuery={ready ? result.q : ""}
              activeK={activeMatch?.page === n ? activeMatch.k : null}
              onSize={onSize}
              elRef={(el) => {
                pageEls.current[n - 1] = el;
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

const PdfPage = memo(function PdfPage({
  doc,
  n,
  cssScale,
  size,
  root,
  hitQuery,
  activeK,
  onSize,
  elRef,
}: {
  doc: PDFDocumentProxy;
  n: number;
  cssScale: number;
  size: Size | null;
  root: HTMLElement | null;
  hitQuery: string;
  activeK: number | null;
  onSize: (n: number, s: Size) => void;
  elRef: (el: HTMLDivElement | null) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const textBox = useRef<HTMLDivElement>(null);
  const layer = useRef<{ textDivs: HTMLElement[]; textContentItemsStr: string[] } | null>(null);
  const [near, setNear] = useState(false);
  const [drawn, setDrawn] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = wrap.current;
    if (!el || !root) return;
    const io = new IntersectionObserver(([e]) => setNear(Boolean(e?.isIntersecting)), { root, rootMargin: "900px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [root]);

  useEffect(() => {
    const cv = canvas.current;
    const tb = textBox.current;
    if (!near || !cv || !tb) return;
    let cancelled = false;
    let render: RenderTask | null = null;
    let text: { cancel: () => void } | null = null;
    void (async () => {
      try {
        const pdfjs = await loadPdfjs();
        const page = await doc.getPage(n);
        if (cancelled) return;
        const natural = page.getViewport({ scale: 1 });
        onSize(n, { w: natural.width, h: natural.height });
        const viewport = page.getViewport({ scale: cssScale });
        const out = outputScale(window.devicePixelRatio || 1, viewport.width, viewport.height);
        cv.width = Math.floor(viewport.width * out);
        cv.height = Math.floor(viewport.height * out);
        cv.style.width = `${Math.floor(viewport.width)}px`;
        cv.style.height = `${Math.floor(viewport.height)}px`;
        render = page.render({ canvas: cv, viewport, transform: out === 1 ? undefined : [out, 0, 0, out, 0, 0] });
        await render.promise;
        if (cancelled) return;
        tb.replaceChildren();
        // The text layer sizes everything from this factor (see pdf.js web viewer CSS).
        tb.style.setProperty("--total-scale-factor", String(viewport.scale));
        tb.style.setProperty("--scale-round-x", "1px");
        tb.style.setProperty("--scale-round-y", "1px");
        const tl = new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container: tb, viewport });
        text = tl;
        await tl.render();
        if (cancelled) return;
        layer.current = tl;
        setFailed(false);
        setDrawn((d) => d + 1);
      } catch (e) {
        const name = (e as { name?: string } | null)?.name;
        if (!cancelled && name !== "RenderingCancelledException" && name !== "AbortException") setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      render?.cancel();
      text?.cancel();
      layer.current = null;
      // Free the bitmap of a page that scrolled far away.
      cv.width = 0;
      cv.height = 0;
      tb.replaceChildren();
    };
  }, [near, doc, n, cssScale, onSize]);

  useEffect(() => {
    const l = layer.current;
    if (!l) return;
    const idx = matchingRuns(l.textContentItemsStr, hitQuery);
    const set = new Set(idx);
    const activeIdx = activeK === null ? -1 : (idx[activeK] ?? -1);
    let target: Element | null = null;
    l.textDivs.forEach((div, i) => {
      const str = l.textContentItemsStr[i] ?? "";
      const marked = div.dataset.marked === "1";
      if (!set.has(i)) {
        if (marked) {
          div.textContent = str;
          delete div.dataset.marked;
        }
        return;
      }
      // Mark just the matched words. <mark> is not styled like the absolutely placed text spans.
      div.replaceChildren(
        ...splitByQuery(str, hitQuery).map((p) => {
          if (!p.hit) return document.createTextNode(p.text);
          const m = document.createElement("mark");
          m.className = i === activeIdx ? "pdf-hit pdf-hit-active" : "pdf-hit";
          m.textContent = p.text;
          if (i === activeIdx) target ??= m;
          return m;
        }),
      );
      div.dataset.marked = "1";
    });
    (target as Element | null)?.scrollIntoView({ block: "center", inline: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [drawn, hitQuery, activeK]);

  const w = size ? Math.floor(size.w * cssScale) : 612;
  const h = size ? Math.floor(size.h * cssScale) : 792;
  return (
    <div
      ref={(el) => {
        wrap.current = el;
        elRef(el);
      }}
      data-page={n}
      aria-label={`Page ${n}`}
      className="relative shrink-0 bg-white shadow-md"
      style={{ width: w, height: h }}
    >
      <canvas ref={canvas} className="block" />
      <div ref={textBox} className="textLayer pdf-text-layer" />
      {failed && (
        <p role="alert" className="absolute inset-0 flex items-center justify-center p-4 text-center text-13 text-neutral-600">
          This page couldn&apos;t be drawn.
        </p>
      )}
    </div>
  );
});
