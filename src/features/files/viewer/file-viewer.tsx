"use client";

import { ChevronLeft, ChevronRight, CircleAlert, Copy, Download, ExternalLink, ImageOff, RotateCw, Share2, X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/api/client";
import type { Attachment } from "@/lib/api/types";
import { formatBytes } from "@/lib/files/limits";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { ViewerButton as IconButton } from "./viewer-button";
import { Spinner } from "@/ui/spinner";
import { copyFileLink, fileLink } from "../copy-link";
import { MediaPlayer } from "../media-player";
import { FileInfoCard, useDownload } from "./file-info-card";
import { ImageStage, type ImageStageHandle } from "./image-stage";
import { isTextKind, kindLabel, viewerKind } from "./kind";
import { HtmlView } from "./html-view";
import { PdfView } from "./pdf-view";
import { TextView } from "./text-view";
import { prefersReducedMotion, useSignedUrl } from "./use-signed-url";

const dark = "text-white/85 hover:bg-white/12 hover:text-white active:bg-white/20 focus-visible:outline-white";

/** Never grab keys that belong to a text field. */
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

function ImageView({ a, canDownload, onSwipe, stage }: { a: Attachment; canDownload: boolean; onSwipe?: (d: -1 | 1) => void; stage: React.Ref<ImageStageHandle> }) {
  const q = useSignedUrl(a.id);
  const [failures, setFailures] = useState(0);
  const dl = useDownload(a);
  const refetch = q.refetch;
  const failed = useCallback(() => {
    setFailures((n) => n + 1);
    // A signed link lives a minute: the first failure may just be an expired one.
    if (failures === 0) void refetch();
  }, [failures, refetch]);

  if (q.isPending) {
    return (
      <div role="status" className="flex size-full items-center justify-center text-white/80">
        <Spinner size={22} label="Loading image" />
      </div>
    );
  }
  if (q.isError || !q.data || failures >= 2) {
    const decode = !q.isError && failures >= 2;
    return (
      <div role="alert" className="flex size-full flex-col items-center justify-center gap-3 p-6 text-center">
        {decode ? <ImageOff className="size-6 text-white/80" aria-hidden /> : <CircleAlert className="size-6 text-white/80" aria-hidden />}
        <p className="text-14 font-semibold text-white">{decode ? "This image can't be shown" : "Couldn't load this image"}</p>
        <p className="max-w-sm text-13 text-white/70">
          {decode ? "Your browser can't display this type of image." + (canDownload ? " Download it to open it in another app." : "") : q.isError ? errorMessage(q.error) : "Try again in a moment."}
        </p>
        <div className="flex gap-2">
          {!decode && (
            <Button size="sm" variant="secondary" onClick={() => void q.refetch()}>
              <RotateCw aria-hidden /> Try again
            </Button>
          )}
          {canDownload && (
            <Button size="sm" onClick={() => void dl.run()} disabled={dl.busy}>
              <Download aria-hidden /> Download
            </Button>
          )}
        </div>
      </div>
    );
  }
  return <ImageStage key={q.data.url} ref={stage} src={q.data.url} alt={a.filename} onSwipe={onSwipe} onFailed={failed} />;
}

/**
 * The one viewer for any file. It picks the view from the type: images zoom and pan, PDFs page and search,
 * text, Markdown, CSV, JSON and code read inline (up to 1 MB), HTML shows its source beside the page in a
 * sandbox (up to 2 MB), video and audio play, and Word, Excel and PowerPoint show an info card with Download. Files are never sent to an outside viewer.
 */
export function FileViewer({
  a,
  canDownload = true,
  variant = "page",
  onSwipe,
  rootRef,
}: {
  a: Attachment;
  canDownload?: boolean;
  variant?: "page" | "overlay";
  onSwipe?: (dir: -1 | 1) => void;
  rootRef?: React.Ref<HTMLDivElement>;
}) {
  const kind = viewerKind(a.mime, a.filename);
  const stage = useRef<ImageStageHandle>(null);
  const tall = variant === "page" && (kind === "image" || kind === "pdf" || kind === "html" || isTextKind(kind));
  const dark_ = kind === "image" || kind === "pdf";

  function onKeyDown(e: React.KeyboardEvent) {
    if (kind !== "image" || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    const s = stage.current;
    if (!s) return;
    if (e.key === "+" || e.key === "=") s.zoomIn();
    else if (e.key === "-" || e.key === "_") s.zoomOut();
    else if (e.key === "0") s.fit();
    else if (e.key === "1") s.actual();
    else if (e.key === "r" || e.key === "R") s.rotate();
    else return;
    e.preventDefault();
  }

  let body: React.ReactNode;
  switch (kind) {
    case "image":
      body = <ImageView a={a} canDownload={canDownload} onSwipe={onSwipe} stage={stage} />;
      break;
    case "pdf":
      body = <PdfView a={a} canDownload={canDownload} />;
      break;
    case "media":
      body = (
        <div className={cn("flex w-full items-center justify-center p-4", variant === "overlay" && "size-full")}>
          <div className="w-full max-w-3xl">
            <MediaPlayer a={a} autoPlay={a.mime.startsWith("audio/") || a.mime.startsWith("video/")} />
          </div>
        </div>
      );
      break;
    case "office":
      body = (
        <FileInfoCard
          a={a}
          canDownload={canDownload}
          text="Word, Excel and PowerPoint files can't be previewed in the app. Download it to open it in the program you use for these files."
        />
      );
      break;
    case "html":
      body = <HtmlView a={a} canDownload={canDownload} />;
      break;
    case "other":
      body = <FileInfoCard a={a} canDownload={canDownload} text="This type of file can't be previewed here." />;
      break;
    default:
      body = <TextView a={a} kind={kind} canDownload={canDownload} />;
  }

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      data-viewer-kind={kind}
      data-testid="file-viewer"
      className={cn(
        "relative min-h-0 outline-none",
        variant === "overlay" && "size-full",
        tall && "h-[72vh] min-h-[360px] overflow-hidden rounded-md border border-border",
        dark_ && variant === "page" && "bg-navy-deep text-white",
      )}
    >
      {body}
    </div>
  );
}

/* ---------- The overlay ---------- */

function Thumb({ a, active, onPick }: { a: Attachment; active: boolean; onPick: () => void }) {
  const q = useSignedUrl(a.id);
  const ref = useRef<HTMLButtonElement>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: "nearest", inline: "center", behavior: prefersReducedMotion() ? "auto" : "smooth" });
  }, [active]);
  return (
    <button
      ref={ref}
      type="button"
      onClick={onPick}
      aria-label={`Show ${a.filename}`}
      aria-current={active ? "true" : undefined}
      className={cn(
        "relative size-14 shrink-0 overflow-hidden rounded-sm bg-white/10 outline-offset-2 focus-visible:outline-2 focus-visible:outline-white",
        active ? "ring-2 ring-white" : "opacity-70 hover:opacity-100",
      )}
    >
      {q.data && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={q.data.url} alt="" loading="lazy" draggable={false} onError={() => setBroken(true)} className="size-full object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center text-white/60">{broken || q.isError ? <ImageOff className="size-4" aria-hidden /> : null}</span>
      )}
    </button>
  );
}

/** Full-screen viewer over the page for one file or a set (the images of a message, a task or a list). */
export function FileViewerOverlay({
  items,
  index,
  onIndexChange,
  onClose,
  canDownload = true,
}: {
  items: Attachment[];
  index: number;
  onIndexChange: (i: number) => void;
  onClose: () => void;
  canDownload?: boolean;
}) {
  const a = items[index];
  const viewer = useRef<HTMLDivElement>(null);
  const dl = useDownload(a ?? { id: "", filename: "" });
  const many = items.length > 1;
  const allImages = many && items.every((x) => viewerKind(x.mime, x.filename) === "image");
  const go = useCallback(
    (dir: -1 | 1) => {
      const next = index + dir;
      if (next >= 0 && next < items.length) onIndexChange(next);
    },
    [index, items.length, onIndexChange],
  );
  // Where focus was when the viewer opened: Radix only returns it to a trigger, and this has none.
  const [opener] = useState(() => (typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null)));
  const [canShare] = useState(() => typeof navigator !== "undefined" && typeof navigator.share === "function");
  if (!a) return null;

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    // Arrow keys scroll documents and tables; the buttons and swipes still move between files.
    if (e.target instanceof HTMLElement && e.target.closest("[data-testid=text-scroller], [data-testid=pdf-scroller]")) return;
    e.preventDefault();
    go(e.key === "ArrowLeft" ? -1 : 1);
  }

  async function share() {
    try {
      await navigator.share({ title: a!.filename, url: fileLink(a!.id) });
    } catch {
      /* Cancelled, or not allowed: nothing to report. */
    }
  }

  const meta = [kindLabel(a.mime, a.filename), formatBytes(a.size_bytes)].join(", ");
  const link = "inline-flex size-8 shrink-0 items-center justify-center rounded-sm transition-colors duration-[var(--dur-fast)] focus-visible:outline-2 focus-visible:outline-offset-2 " + dark;

  return (
    <DialogPrimitive.Root open onOpenChange={(o) => !o && onClose()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[var(--z-overlay)] bg-[color-mix(in_srgb,var(--navy-deep)_86%,black)] data-[state=open]:animate-in-fade" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            viewer.current?.focus({ preventScroll: true });
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            if (opener?.isConnected) opener.focus({ preventScroll: true });
          }}
          onKeyDown={onKeyDown}
          data-testid="file-viewer-overlay"
          className="fixed inset-0 z-[var(--z-modal)] flex flex-col text-white outline-none data-[state=open]:animate-in-fade"
        >
          <div className="flex items-center gap-2 border-b border-white/10 bg-black/25 px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
            <div className="min-w-0 flex-1">
              <DialogPrimitive.Title className="truncate text-14 font-semibold" title={a.filename}>
                {a.filename}
              </DialogPrimitive.Title>
              <p className="truncate text-12 text-white/65 tabular">
                {many ? `${index + 1} of ${items.length}, ` : ""}
                {meta}
              </p>
            </div>
            <IconButton label="Copy link" size="md" className={dark} onClick={() => void copyFileLink(a)}>
              <Copy aria-hidden />
            </IconButton>
            {canShare && (
              <IconButton label="Share" size="md" className={dark} onClick={() => void share()}>
                <Share2 aria-hidden />
              </IconButton>
            )}
            <a href={`/files/${a.id}`} target="_blank" rel="noopener" aria-label="Open in new tab" title="Open in new tab" className={link}>
              <ExternalLink className="size-4" aria-hidden />
            </a>
            {canDownload && (
              <IconButton label="Download" size="md" className={dark} onClick={() => void dl.run()} disabled={dl.busy}>
                {dl.busy ? <Spinner label="Preparing download" /> : <Download aria-hidden />}
              </IconButton>
            )}
            <DialogPrimitive.Close aria-label="Close" title="Close (Esc)" className={link}>
              <X className="size-4" aria-hidden />
            </DialogPrimitive.Close>
          </div>
          <div className="relative min-h-0 flex-1">
            <FileViewer key={a.id} a={a} canDownload={canDownload} variant="overlay" onSwipe={many ? (d) => go(d === -1 ? 1 : -1) : undefined} rootRef={viewer} />
            {many && (
              <>
                <button
                  type="button"
                  aria-label="Previous file"
                  onClick={() => go(-1)}
                  disabled={index === 0}
                  className="absolute left-2 top-1/2 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm hover:bg-black/65 focus-visible:outline-2 focus-visible:outline-white disabled:opacity-30 max-sm:size-9"
                >
                  <ChevronLeft className="size-5" aria-hidden />
                </button>
                <button
                  type="button"
                  aria-label="Next file"
                  onClick={() => go(1)}
                  disabled={index === items.length - 1}
                  className="absolute right-2 top-1/2 inline-flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm hover:bg-black/65 focus-visible:outline-2 focus-visible:outline-white disabled:opacity-30 max-sm:size-9"
                >
                  <ChevronRight className="size-5" aria-hidden />
                </button>
              </>
            )}
          </div>
          {allImages && items.length <= 40 && (
            <div className="flex gap-2 overflow-x-auto border-t border-white/10 bg-black/25 px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]" data-testid="viewer-thumbs">
              {items.map((x, i) => (
                <Thumb key={x.id} a={x} active={i === index} onPick={() => onIndexChange(i)} />
              ))}
            </div>
          )}
          <p className="sr-only" role="status" aria-live="polite">
            {many ? `${index + 1} of ${items.length}: ` : ""}
            {a.filename}
          </p>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/**
 * Open the overlay from anywhere: `open(items, index)` then render `node` once. Pass the images of the
 * message, task or list so left and right move through them.
 */
export function useFileViewer() {
  const [state, setState] = useState<{ items: Attachment[]; index: number; canDownload: boolean } | null>(null);
  const open = useCallback((items: Attachment[], index = 0, opts?: { canDownload?: boolean }) => {
    if (items.length === 0) return;
    setState({ items, index: Math.min(Math.max(index, 0), items.length - 1), canDownload: opts?.canDownload ?? true });
  }, []);
  const close = useCallback(() => setState(null), []);
  const node = state ? (
    <FileViewerOverlay
      items={state.items}
      index={state.index}
      canDownload={state.canDownload}
      onIndexChange={(i) => setState((s) => (s ? { ...s, index: i } : s))}
      onClose={close}
    />
  ) : null;
  return { open, close, node };
}
