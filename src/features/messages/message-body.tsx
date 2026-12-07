"use client";

import { Copy, Download, Eye, Maximize2, Play, FileArchive, FileSpreadsheet, FileText, FileVideo, File as FileIcon, ImageOff } from "lucide-react";
import { Fragment, useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/api/client";
import type { Attachment } from "@/lib/api/types";
import { useWorkspace } from "@/lib/workspace";
import { asVoice, VOICE_ENABLED } from "@/features/voice/contract";
import { VoiceBubble } from "@/features/voice/voice-bubble";
import { cn } from "@/lib/utils";
import { toast } from "@/ui/toaster";
import { MediaPlayer } from "@/features/files/media-player";
import { useFileViewer } from "@/features/files/viewer/file-viewer";
import { canPreview } from "@/features/files/viewer/kind";
import { copyFileLink } from "@/features/files/copy-link";
import { RecordingMeta } from "@/features/files/parts";
import { fetchAttachmentUrl, useAttachmentUrl } from "./api";
import { displayName, formatBytes, type People } from "./format";
import { parseMarkdown, type Inline } from "./markdown";
import { internalPath } from "./references";
import { useRouter } from "next/navigation";

/** Message text: a safe subset of Markdown, @mention chips and clickable links. Line breaks are kept. */
export function MessageText({
  body,
  people,
  meId,
  className,
  edited,
}: {
  body: string;
  people: People;
  meId?: string;
  className?: string;
  edited?: boolean;
}) {
  const blocks = parseMarkdown(body);
  const tag = edited ? <span className="ml-1 align-baseline text-11 text-fg-faint">(edited)</span> : null;
  const last = blocks.length - 1;
  return (
    <div className={cn("break-words [overflow-wrap:anywhere]", className)}>
      {blocks.map((b, i) => {
        const suffix = i === last ? tag : null;
        switch (b.kind) {
          case "code":
            return (
              <pre key={i} className="my-1 overflow-x-auto rounded-md border border-border bg-surface-sunken p-2.5 font-mono text-13 leading-5 text-fg">
                <code>{b.text}</code>
              </pre>
            );
          case "quote":
            return (
              <blockquote key={i} className="my-1 border-l-2 border-border-strong pl-3 text-fg-muted">
                <Lines lines={b.lines} people={people} meId={meId} />
                {suffix}
              </blockquote>
            );
          case "list": {
            const List = b.ordered ? "ol" : "ul";
            return (
              <List key={i} className={cn("my-1 space-y-0.5 pl-5", b.ordered ? "list-decimal" : "list-disc")}>
                {b.items.map((it, j) => (
                  <li key={j}>
                    <Inlines nodes={it} people={people} meId={meId} />
                  </li>
                ))}
              </List>
            );
          }
          default:
            return b.lines.length === 0 ? (
              <div key={i} className="h-2" aria-hidden />
            ) : (
              <p key={i} className="whitespace-pre-wrap">
                <Lines lines={b.lines} people={people} meId={meId} />
                {suffix}
              </p>
            );
        }
      })}
      {last >= 0 && blocks[last].kind === "list" ? tag : null}
      {last >= 0 && blocks[last].kind === "code" ? tag : null}
    </div>
  );
}

function Lines({ lines, people, meId }: { lines: Inline[][]; people: People; meId?: string }) {
  return (
    <>
      {lines.map((l, i) => (
        <Fragment key={i}>
          {i > 0 ? "\n" : null}
          <Inlines nodes={l} people={people} meId={meId} />
        </Fragment>
      ))}
    </>
  );
}

function Inlines({ nodes, people, meId }: { nodes: Inline[]; people: People; meId?: string }) {
  const router = useRouter();
  return (
    <>
      {nodes.map((n, i) => {
        switch (n.kind) {
          case "text":
            return <Fragment key={i}>{n.text}</Fragment>;
          case "bold":
            return (
              <strong key={i} className="font-semibold">
                <Inlines nodes={n.children} people={people} meId={meId} />
              </strong>
            );
          case "italic":
            return (
              <em key={i}>
                <Inlines nodes={n.children} people={people} meId={meId} />
              </em>
            );
          case "strike":
            return (
              <s key={i} className="text-fg-muted">
                <Inlines nodes={n.children} people={people} meId={meId} />
              </s>
            );
          case "code":
            return (
              <code key={i} className="rounded-xs bg-surface-sunken px-1 py-px font-mono text-[0.92em]">
                {n.text}
              </code>
            );
          case "link":
            return (
              <a
                key={i}
                href={n.href}
                target="_blank"
                rel="noopener noreferrer nofollow"
                onClick={(e) => {
                  // A link to a task, channel or message of this portal opens in this tab; everything else opens a new one.
                  if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
                  const path = internalPath(n.href, window.location.origin);
                  if (path) {
                    e.preventDefault();
                    router.push(path);
                  }
                }}
                className="text-accent-text underline decoration-[color-mix(in_srgb,var(--accent)_40%,transparent)] hover:decoration-current"
              >
                <Inlines nodes={n.children} people={people} meId={meId} />
              </a>
            );
          default: {
            const u = people.get(n.id);
            const isMe = n.id === meId;
            return (
              <span
                key={i}
                className={cn("rounded-xs px-0.5 font-medium", isMe ? "bg-warning-subtle text-warning-text" : "bg-accent-subtle text-accent-text")}
              >
                @{u ? displayName(u) : "unknown"}
              </span>
            );
          }
        }
      })}
    </>
  );
}

function FileTypeIcon({ mime }: { mime: string }) {
  const cls = "size-4";
  if (mime.startsWith("video/")) return <FileVideo className={cls} aria-hidden />;
  if (mime === "application/zip") return <FileArchive className={cls} aria-hidden />;
  if (mime.includes("sheet") || mime.includes("excel") || mime === "text/csv") return <FileSpreadsheet className={cls} aria-hidden />;
  if (mime === "application/pdf" || mime.startsWith("text/") || mime.includes("word")) return <FileText className={cls} aria-hidden />;
  return <FileIcon className={cls} aria-hidden />;
}

async function download(a: Attachment) {
  try {
    const { url } = await fetchAttachmentUrl(a.id);
    // The signed URL forces Content-Disposition: attachment, so this downloads in place.
    window.location.assign(url);
  } catch (e) {
    toast.error(`Couldn't download ${a.filename}`, { description: errorMessage(e) });
  }
}

/** Load the preview only once it scrolls near view: signed URLs are short-lived. */
function useNearView<T extends Element>() {
  const ref = useRef<T>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    const io = new IntersectionObserver(
      (entries) => entries.some((e) => e.isIntersecting) && setNear(true),
      { rootMargin: "400px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [near]);
  return [ref, near] as const;
}

function ImagePreview({ a, onOpen }: { a: Attachment; onOpen: () => void }) {
  const [ref, near] = useNearView<HTMLButtonElement>();
  const q = useAttachmentUrl(a.id, near);
  const [failed, setFailed] = useState(false);
  return (
    <>
    <button
      ref={ref}
      type="button"
      onClick={onOpen}
      aria-label={`View ${a.filename}`}
      title={a.filename}
      className="group/img relative block h-48 w-72 max-w-full overflow-hidden rounded-md border border-border bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {q.data && !failed ? (
        // Signed, short-lived storage URL: next/image can't optimise it.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={q.data.url}
          alt=""
          className="size-full object-cover"
          onError={() => setFailed(true)}
          loading="lazy"
        />
      ) : (
        <span className="flex size-full items-center justify-center text-fg-faint">
          {failed || q.isError ? <ImageOff className="size-5" aria-hidden /> : null}
        </span>
      )}
      <span className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 bg-[color-mix(in_srgb,var(--surface-raised)_92%,transparent)] px-2 py-1 text-11 text-fg-muted opacity-0 transition-opacity duration-[var(--dur-fast)] group-hover/img:opacity-100 group-focus-visible/img:opacity-100">
        <span className="min-w-0 flex-1 truncate text-left">{a.filename}</span>
        <Maximize2 className="size-3.5 shrink-0" aria-hidden />
      </span>
    </button>
    </>
  );
}

/** A document chip. Types the viewer can draw (PDF, text, CSV, JSON, Markdown, code) open in the viewer; the rest download. */
function FileCard({ a, onPreview }: { a: Attachment; onPreview: () => void }) {
  const preview = canPreview(a.mime, a.filename);
  return (
    <div className="group/file flex h-12 w-72 max-w-full items-center rounded-md border border-border bg-surface text-left hover:border-border-strong hover:bg-surface-sunken">
      <button
        type="button"
        onClick={() => (preview ? onPreview() : void download(a))}
        aria-label={`${preview ? "Preview" : "Download"} ${a.filename}`}
        title={`${preview ? "Preview" : "Download"} ${a.filename}`}
        className="flex h-full min-w-0 flex-1 items-center gap-2.5 rounded-md pl-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <span className="flex size-6 shrink-0 items-center justify-center text-fg-muted">
          <FileTypeIcon mime={a.mime} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-13 font-medium text-fg">{a.filename}</span>
          <span className="block text-11 text-fg-faint tabular">{formatBytes(a.size_bytes)}</span>
        </span>
        {preview && <Eye className="size-4 shrink-0 text-fg-faint group-hover/file:text-fg" aria-hidden />}
      </button>
      {preview ? (
        <button
          type="button"
          onClick={() => void download(a)}
          aria-label={`Download ${a.filename}`}
          title={`Download ${a.filename}`}
          className="mr-1 inline-flex size-8 shrink-0 items-center justify-center rounded-sm text-fg-faint hover:bg-hover hover:text-fg focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Download className="size-4" aria-hidden />
        </button>
      ) : (
        <Download className="mr-2.5 size-4 shrink-0 text-fg-faint group-hover/file:text-fg" aria-hidden />
      )}
    </div>
  );
}

/**
 * Video and audio play in place. The signed URL is only requested on click: opening a file restarts its
 * retention clock, so scrolling past a message must not.
 */
function MediaCard({ a }: { a: Attachment }) {
  const [playing, setPlaying] = useState(false);
  const video = a.mime.startsWith("video/");
  if (playing) {
    return (
      <div className="flex w-full max-w-[480px] flex-col gap-1">
        <MediaPlayer a={a} autoPlay />
        <span className="flex items-center gap-2 text-11 text-fg-faint tabular">
          <span className="min-w-0 truncate">{a.filename}</span>
          <span>{formatBytes(a.size_bytes)}</span>
          <RecordingMeta a={a} />
          <button type="button" onClick={() => void copyFileLink(a)} className="ml-auto inline-flex items-center gap-1 text-fg-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-ring">
            <Copy className="size-3" aria-hidden /> Copy link
          </button>
          <button type="button" onClick={() => void download(a)} className="inline-flex items-center gap-1 text-fg-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-ring">
            <Download className="size-3" aria-hidden /> Download
          </button>
        </span>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => setPlaying(true)}
      aria-label={`Play ${a.filename}`}
      data-testid="chat-media"
      className="group/media flex h-14 w-72 max-w-full items-center gap-3 overflow-hidden rounded-md border border-border bg-surface pr-3 text-left hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <span className={cn("flex h-full w-14 shrink-0 items-center justify-center", a.kind === "recording" ? "bg-band text-band-fg" : "bg-surface-sunken text-fg-muted")}>
        <span className="inline-flex size-8 items-center justify-center rounded-full bg-green text-navy-deep transition-transform duration-[var(--dur-fast)] motion-safe:group-hover/media:scale-105">
          <Play className="size-3.5" fill="currentColor" aria-hidden />
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-13 font-medium text-fg">{a.filename}</span>
        <span className="flex items-center gap-2 text-11 text-fg-faint tabular">
          {video ? "Video" : "Audio"}, {formatBytes(a.size_bytes)}
          <RecordingMeta a={a} />
        </span>
      </span>
    </button>
  );
}

export function Attachments({ items }: { items: Attachment[] }) {
  const { me } = useWorkspace();
  const viewer = useFileViewer();
  if (items.length === 0) return null;
  const voices = VOICE_ENABLED ? items.flatMap((a) => (asVoice(a) ? [asVoice(a)!] : [])) : [];
  if (voices.length === items.length) {
    return (
      <div className="mt-1.5 flex flex-col gap-1.5">
        {voices.map((v) => (
          <VoiceBubble key={v.id} a={v} mine={v.uploader?.id === me?.user.id} meId={me?.user.id} />
        ))}
      </div>
    );
  }
  const images = items.filter((a) => a.mime.startsWith("image/"));
  const media = items.filter((a) => a.mime.startsWith("video/") || a.mime.startsWith("audio/"));
  const files = items.filter((a) => !a.mime.startsWith("image/") && !a.mime.startsWith("video/") && !a.mime.startsWith("audio/"));
  return (
    <div className="mt-1.5 flex flex-col gap-1.5">
      {images.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {images.map((a, i) => (
            <ImagePreview key={a.id} a={a} onOpen={() => viewer.open(images, i)} />
          ))}
        </div>
      )}
      {media.map((a) => (
        <MediaCard key={a.id} a={a} />
      ))}
      {files.map((a) => (
        <FileCard key={a.id} a={a} onPreview={() => viewer.open([a])} />
      ))}
      {viewer.node}
    </div>
  );
}
