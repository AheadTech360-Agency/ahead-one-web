"use client";

import { useQuery } from "@tanstack/react-query";
import { CircleAlert, RotateCw } from "lucide-react";
import { Fragment, useMemo, useState } from "react";
import type { Attachment } from "@/lib/api/types";
import { formatBytes } from "@/lib/files/limits";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { Skeleton } from "@/ui/skeleton";
import { fetchDownloadUrl } from "../api";
import { FileInfoCard } from "./file-info-card";
import { overTextLimit, TEXT_LIMIT_BYTES, type ViewerKind } from "./kind";
import { parseInline, parseMarkdown, type Block } from "./markdown-lite";
import { detectDelimiter, lineCount, parseDelimited, prettyJson } from "./text-format";

type TextFile = Pick<Attachment, "id" | "filename" | "mime" | "size_bytes">;
type Loaded = { text: string } | { binary: true } | { tooBig: true };

/** Read a text file straight from its signed URL. Never cached: file contents stay out of the query cache. */
function useFileText(a: TextFile, enabled: boolean) {
  return useQuery<Loaded>({
    queryKey: ["viewer-text", a.id],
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
      if (buf.byteLength > TEXT_LIMIT_BYTES) return { tooBig: true };
      const text = new TextDecoder("utf-8").decode(buf);
      if (text.includes("\u0000")) return { binary: true };
      return { text };
    },
  });
}

/** Plain text, Markdown, CSV and TSV, JSON and code, shown read-only up to 1 MB. */
export function TextView({ a, kind, canDownload = true }: { a: TextFile; kind: ViewerKind; canDownload?: boolean }) {
  const big = overTextLimit(a.size_bytes);
  const q = useFileText(a, !big);
  if (big) {
    return <FileInfoCard a={a} canDownload={canDownload} text={`This file is ${formatBytes(a.size_bytes)}. Files over 1 MB aren't shown in the app.`} />;
  }
  if (q.isPending) return <TextSkeleton />;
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
  if ("tooBig" in d) return <FileInfoCard a={a} canDownload={canDownload} text="This file is over 1 MB, so it isn't shown in the app." />;
  if ("binary" in d) return <FileInfoCard a={a} canDownload={canDownload} text="This file doesn't look like text, so it can't be shown here." />;
  if (d.text.trim() === "") {
    return <p className="flex size-full min-h-48 items-center justify-center p-6 text-13 text-fg-muted">This file is empty.</p>;
  }
  if (kind === "csv") return <CsvTable a={a} text={d.text} />;
  if (kind === "markdown") return <MarkdownDoc text={d.text} />;
  if (kind === "json") return <CodeBlock text={prettyJson(d.text).text} numbered />;
  return <CodeBlock text={d.text} numbered={kind === "code"} wrap={kind === "text"} />;
}

function TextSkeleton() {
  return (
    <div role="status" aria-label="Loading file" className="flex flex-col gap-2 p-5">
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-5/6" />
      <Skeleton className="h-4 w-1/2" />
    </div>
  );
}

function Shell({ children, footer }: { children: React.ReactNode; footer?: string }) {
  return (
    <div className="flex size-full min-h-0 flex-col bg-surface text-fg">
      <div className="min-h-0 flex-1 overflow-auto" tabIndex={0} role="region" aria-label="File contents" data-testid="text-scroller">
        {children}
      </div>
      {footer && <p className="border-t border-border-subtle px-3 py-1.5 text-12 text-fg-muted tabular">{footer}</p>}
    </div>
  );
}

function CodeBlock({ text, numbered, wrap }: { text: string; numbered?: boolean; wrap?: boolean }) {
  const lines = lineCount(text);
  const gutter = useMemo(() => (numbered ? Array.from({ length: lines }, (_, i) => i + 1).join("\n") : ""), [numbered, lines]);
  return (
    <Shell footer={`${lines} ${lines === 1 ? "line" : "lines"}`}>
      <div className="flex min-w-fit font-mono text-13 leading-5">
        {numbered && (
          <pre aria-hidden className="sticky left-0 select-none border-r border-border-subtle bg-surface-sunken px-3 py-3 text-right text-fg-faint tabular">
            {gutter}
          </pre>
        )}
        <pre className={cn("min-w-0 flex-1 px-4 py-3", wrap ? "whitespace-pre-wrap break-words" : "whitespace-pre")} data-testid="text-body">
          {text}
        </pre>
      </div>
    </Shell>
  );
}

function CsvTable({ a, text }: { a: TextFile; text: string }) {
  const table = useMemo(() => parseDelimited(text, detectDelimiter(a.filename, text)), [a.filename, text]);
  const [head, ...rows] = table.rows;
  if (!head) return <p className="p-6 text-13 text-fg-muted">This file is empty.</p>;
  const notes = [table.truncatedRows && "Showing the first rows only.", table.truncatedCols && "Showing the first columns only."].filter(Boolean);
  return (
    <Shell footer={`${rows.length} ${rows.length === 1 ? "row" : "rows"}, ${head.length} ${head.length === 1 ? "column" : "columns"}${notes.length ? `. ${notes.join(" ")}` : ""}`}>
      <table className="min-w-full border-separate border-spacing-0 text-13" data-testid="csv-table">
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 top-0 z-[2] border-b border-border bg-surface-sunken px-2 py-1.5 text-right text-12 font-medium text-fg-faint tabular">
              #
            </th>
            {head.map((c, i) => (
              <th key={i} scope="col" className="sticky top-0 z-[1] max-w-64 truncate whitespace-nowrap border-b border-border bg-surface-sunken px-3 py-1.5 text-left font-semibold" title={c}>
                {c || <span className="text-fg-faint">Column {i + 1}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} className="hover:bg-surface-sunken">
              <td className="sticky left-0 border-b border-border-subtle bg-surface px-2 py-1 text-right text-12 text-fg-faint tabular">{ri + 1}</td>
              {head.map((_, ci) => (
                <td key={ci} className="max-w-64 truncate whitespace-nowrap border-b border-border-subtle px-3 py-1 text-fg" title={r[ci] ?? ""}>
                  {r[ci] ?? ""}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Shell>
  );
}

function Inlines({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((p, i) => {
        switch (p.t) {
          case "code":
            return (
              <code key={i} className="rounded-xs bg-surface-sunken px-1 font-mono text-[0.92em]">
                {p.v}
              </code>
            );
          case "bold":
            return <strong key={i}>{p.v}</strong>;
          case "italic":
            return <em key={i}>{p.v}</em>;
          case "link":
            return (
              <a key={i} href={p.href} target="_blank" rel="noopener noreferrer nofollow" className="text-accent-text underline underline-offset-2">
                {p.v}
              </a>
            );
          default:
            return <Fragment key={i}>{p.v}</Fragment>;
        }
      })}
    </>
  );
}

function MarkdownBlock({ b }: { b: Block }) {
  switch (b.t) {
    case "heading": {
      const size = ["text-24", "text-20", "text-16", "text-16", "text-14", "text-14"][b.level - 1];
      return (
        <p role="heading" aria-level={b.level} className={cn("mt-5 font-semibold first:mt-0", size)}>
          <Inlines text={b.text} />
        </p>
      );
    }
    case "paragraph":
      return (
        <p className="mt-3 text-14 leading-6 first:mt-0">
          <Inlines text={b.text} />
        </p>
      );
    case "code":
      return <pre className="mt-3 overflow-x-auto rounded-sm bg-surface-sunken p-3 font-mono text-13 leading-5">{b.text}</pre>;
    case "quote":
      return (
        <blockquote className="mt-3 border-l-2 border-border-strong pl-3 text-14 text-fg-muted">
          <Inlines text={b.text} />
        </blockquote>
      );
    case "rule":
      return <hr className="my-4 border-border" />;
    case "list": {
      const Tag = b.ordered ? "ol" : "ul";
      return (
        <Tag className={cn("mt-3 flex flex-col gap-1 pl-5 text-14 leading-6", b.ordered ? "list-decimal" : "list-disc")}>
          {b.items.map((it, i) => (
            <li key={i}>
              <Inlines text={it} />
            </li>
          ))}
        </Tag>
      );
    }
  }
}

function MarkdownDoc({ text }: { text: string }) {
  const [source, setSource] = useState(false);
  const blocks = useMemo(() => parseMarkdown(text), [text]);
  return (
    <div className="flex size-full min-h-0 flex-col bg-surface text-fg">
      <div className="flex items-center gap-1 border-b border-border-subtle px-3 py-1.5" role="group" aria-label="Markdown view">
        {[
          ["Formatted", false],
          ["Source", true],
        ].map(([label, v]) => (
          <button
            key={String(label)}
            type="button"
            aria-pressed={source === v}
            onClick={() => setSource(v as boolean)}
            className={cn(
              "h-7 rounded-sm px-2 text-12 font-medium focus-visible:outline-2 focus-visible:outline-ring",
              source === v ? "bg-active text-fg" : "text-fg-muted hover:bg-hover hover:text-fg",
            )}
          >
            {String(label)}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1">
        {source ? (
          <CodeBlock text={text} numbered />
        ) : (
          <div className="size-full overflow-auto" tabIndex={0} role="region" aria-label="File contents" data-testid="text-scroller">
            <article className="mx-auto max-w-2xl px-5 py-5" data-testid="markdown-body">
              {blocks.map((b, i) => (
                <MarkdownBlock key={i} b={b} />
              ))}
            </article>
          </div>
        )}
      </div>
    </div>
  );
}
