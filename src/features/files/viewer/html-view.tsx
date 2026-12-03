"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeftRight, CircleAlert, Copy, Download, ExternalLink, RotateCw, Search, WrapText } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Attachment } from "@/lib/api/types";
import { formatBytes } from "@/lib/files/limits";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { Skeleton } from "@/ui/skeleton";
import { Spinner } from "@/ui/spinner";
import { toast } from "@/ui/toaster";
import { fetchDownloadUrl } from "../api";
import { HtmlCodePane, type CodePaneHandle } from "./html-code-pane";
import { clampRatio, decodeHtml, HTML_LIMIT_BYTES, isNarrow, overHtmlLimit, ratioForKey } from "./html-doc";
import { HtmlPreviewPane } from "./html-preview-pane";
import { Segmented } from "./html-ui";
import { FileInfoCard, useDownload } from "./file-info-card";
import { ViewerButton as IconButton } from "./viewer-button";

type HtmlFile = Pick<Attachment, "id" | "filename" | "mime" | "size_bytes">;
type Loaded = { text: string } | { binary: true } | { tooBig: true };
type Mode = "split" | "code" | "preview";

/** The page's HTML, read straight from the signed URL (a plain GET) and decoded by its own declared charset. Never cached. */
function useHtmlText(a: HtmlFile, enabled: boolean) {
  return useQuery<Loaded>({
    queryKey: ["viewer-html", a.id],
    enabled,
    gcTime: 0,
    staleTime: 0,
    retry: 1,
    refetchOnWindowFocus: false,
    queryFn: async ({ signal }) => {
      const { url } = await fetchDownloadUrl(a.id, false, signal);
      const res = await fetch(url, { signal });
      if (!res.ok) throw new Error(`The file storage answered ${res.status}.`);
      const buf = await res.arrayBuffer();
      if (buf.byteLength > HTML_LIMIT_BYTES) return { tooBig: true };
      const head = new Uint8Array(buf, 0, Math.min(buf.byteLength, 8192));
      if (head.includes(0) && !(head[0] === 0xff || head[0] === 0xfe)) return { binary: true };
      return { text: decodeHtml(buf).text };
    },
  });
}

const SESSION_KEY = "ahead-one.html-viewer.run-scripts";

/** Run scripts is off by default and remembered for this browser session only. */
function useRunScripts(): [boolean, (v: boolean) => void] {
  const [on, setOn] = useState(false);
  useEffect(() => {
    try {
      // Reading storage needs the browser, so it happens after mount; until then scripts stay off.
      if (window.sessionStorage.getItem(SESSION_KEY) === "1") setOn(true); // eslint-disable-line react-hooks/set-state-in-effect
    } catch {
      /* Storage blocked: stay off. */
    }
  }, []);
  return [
    on,
    (v) => {
      setOn(v);
      try {
        if (v) window.sessionStorage.setItem(SESSION_KEY, "1");
        else window.sessionStorage.removeItem(SESSION_KEY);
      } catch {
        /* Not remembered. */
      }
    },
  ];
}

/** HTML files: source and rendered page side by side (stacked or tabbed on narrow screens). */
export function HtmlView({ a, canDownload = true }: { a: HtmlFile; canDownload?: boolean }) {
  const big = overHtmlLimit(a.size_bytes);
  const q = useHtmlText(a, !big);
  if (big) return <FileInfoCard a={a} canDownload={canDownload} text={`This file is ${formatBytes(a.size_bytes)}. HTML files over 2 MB aren't shown in the app.`} />;
  if (q.isPending) {
    return (
      <div role="status" aria-label="Loading file" className="flex flex-col gap-2 p-5">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-1/2" />
      </div>
    );
  }
  if (q.isError) {
    return (
      <div role="alert" className="flex size-full min-h-48 flex-col items-center justify-center gap-3 p-6 text-center text-fg">
        <CircleAlert className="size-5 text-danger-text" aria-hidden />
        <p className="max-w-sm text-13 text-fg-muted">We couldn&apos;t load this file. Check your connection and try again.</p>
        <Button size="sm" variant="secondary" onClick={() => void q.refetch()}>
          <RotateCw aria-hidden /> Try again
        </Button>
      </div>
    );
  }
  const d = q.data;
  if ("tooBig" in d) return <FileInfoCard a={a} canDownload={canDownload} text="HTML files over 2 MB aren't shown in the app." />;
  if ("binary" in d) return <FileInfoCard a={a} canDownload={canDownload} text="This file doesn't look like HTML text, so it can't be shown here." />;
  if (d.text.trim() === "") return <p className="flex size-full min-h-48 items-center justify-center p-6 text-13 text-fg-muted">This file is empty.</p>;
  return <HtmlWorkspace a={a} source={d.text} canDownload={canDownload} />;
}

function HtmlWorkspace({ a, source, canDownload }: { a: HtmlFile; source: string; canDownload: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const code = useRef<CodePaneHandle>(null);
  const [width, setWidth] = useState(0);
  const [mode, setMode] = useState<Mode>("split");
  const [swap, setSwap] = useState(false);
  const [wrap, setWrap] = useState(false);
  const [ratio, setRatio] = useState(0.5);
  const [dragging, setDragging] = useState(false);
  const [scripts, setScripts] = useRunScripts();
  const dl = useDownload(a);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const read = () => setWidth(el.clientWidth);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const narrow = isNarrow(width);
  const stacked = narrow;
  const both = mode === "split";
  const first = swap ? "preview" : "code";

  async function copy() {
    try {
      await navigator.clipboard.writeText(source);
      toast.success("Source copied");
    } catch {
      toast.error("Couldn't copy the source", { description: "Your browser blocked access to the clipboard." });
    }
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "f" && mode !== "preview" && !(e.target instanceof HTMLElement && e.target.closest("[data-testid=html-preview]"))) {
      e.preventDefault();
      code.current?.openFind();
    }
  }

  // Divider: drag with a pointer, or use the arrow keys, Home and End.
  function onDividerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.preventDefault();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    setDragging(true);
  }
  function onDividerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging || !body.current) return;
    const r = body.current.getBoundingClientRect();
    setRatio(clampRatio(stacked ? (e.clientY - r.top) / r.height : (e.clientX - r.left) / r.width));
  }
  function onDividerKey(e: React.KeyboardEvent) {
    const next = ratioForKey(ratio, e.key, e.shiftKey, !stacked);
    if (next === null) return;
    e.preventDefault();
    setRatio(next);
  }

  const modeOptions: { value: Mode; label: string }[] = narrow
    ? [
        { value: "code", label: "Code" },
        { value: "preview", label: "Preview" },
        { value: "split", label: "Split" },
      ]
    : [
        { value: "split", label: "Split" },
        { value: "code", label: "Code only" },
        { value: "preview", label: "Preview only" },
      ];

  const pane = (which: "code" | "preview") => {
    const shown = mode === "split" || mode === which;
    const isFirst = first === which;
    const order = isFirst ? 0 : 2;
    const style: React.CSSProperties = both ? { order, flexBasis: `${(isFirst ? ratio : 1 - ratio) * 100}%`, flexGrow: 0, flexShrink: 1 } : { order };
    return (
      <section
        key={which}
        aria-label={which === "code" ? "Source code" : "Rendered page"}
        style={style}
        className={cn("min-h-0 min-w-0 overflow-hidden", both ? "" : "flex-1", dragging && "[&_iframe]:pointer-events-none", !shown && "hidden")}
      >
        {which === "code" ? <HtmlCodePane ref={code} source={source} wrap={wrap} /> : <HtmlPreviewPane source={source} title={a.filename} scripts={scripts} onScripts={setScripts} />}
      </section>
    );
  };

  const divider = both && (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation={stacked ? "horizontal" : "vertical"}
      aria-label="Resize the code and preview panes"
      aria-valuemin={15}
      aria-valuemax={85}
      aria-valuenow={Math.round(ratio * 100)}
      data-testid="html-divider"
      style={{ order: 1 }}
      onPointerDown={onDividerDown}
      onPointerMove={onDividerMove}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
      onKeyDown={onDividerKey}
      onDoubleClick={() => setRatio(0.5)}
      className={cn(
        "group relative z-[3] shrink-0 touch-none bg-border outline-offset-0 hover:bg-border-strong focus-visible:bg-accent focus-visible:outline-none",
        dragging && "bg-accent",
        stacked ? "h-1.5 cursor-row-resize" : "w-1.5 cursor-col-resize",
      )}
    >
      <span aria-hidden className={cn("absolute rounded-full bg-fg-faint group-hover:bg-fg group-focus-visible:bg-fg-on-accent", stacked ? "left-1/2 top-1/2 h-0.5 w-8 -translate-x-1/2 -translate-y-1/2" : "left-1/2 top-1/2 h-8 w-0.5 -translate-x-1/2 -translate-y-1/2")} />
    </div>
  );

  return (
    <div ref={root} onKeyDown={onKeyDown} data-testid="html-view" data-layout={narrow ? "narrow" : "wide"} data-mode={mode} className="flex size-full min-h-0 flex-col bg-surface text-fg">
      <div role="toolbar" aria-label="HTML viewer" className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border px-2 py-1.5">
        <Segmented label="Layout" value={mode} onChange={setMode} options={modeOptions} />
        <div className="inline-flex items-center gap-0.5">
          <IconButton label="Swap sides" size="sm" onClick={() => setSwap((s) => !s)} disabled={!both}>
            <ArrowLeftRight aria-hidden />
          </IconButton>
          <IconButton label="Wrap lines" size="sm" aria-pressed={wrap} className={wrap ? "bg-active text-fg" : ""} onClick={() => setWrap((w) => !w)} disabled={mode === "preview"}>
            <WrapText aria-hidden />
          </IconButton>
          <IconButton label="Find in source" shortcut={["Ctrl+F"]} size="sm" onClick={() => code.current?.openFind()} disabled={mode === "preview"}>
            <Search aria-hidden />
          </IconButton>
          <IconButton label="Copy source" size="sm" onClick={() => void copy()}>
            <Copy aria-hidden />
          </IconButton>
        </div>
        <div className="ml-auto inline-flex items-center gap-0.5">
          <a
            href={`/files/${a.id}`}
            target="_blank"
            rel="noopener"
            aria-label="Open in new tab"
            title="Open in new tab"
            className="inline-flex size-7 items-center justify-center rounded-sm text-fg-muted hover:bg-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring [&_svg]:size-3.5"
          >
            <ExternalLink aria-hidden />
          </a>
          {canDownload && (
            <IconButton label="Download" size="sm" onClick={() => void dl.run()} disabled={dl.busy}>
              {dl.busy ? <Spinner label="Preparing download" /> : <Download aria-hidden />}
            </IconButton>
          )}
        </div>
      </div>
      <div ref={body} className={cn("flex min-h-0 flex-1", stacked ? "flex-col" : "flex-row")}>
        {pane("code")}
        {divider}
        {pane("preview")}
      </div>
    </div>
  );
}
