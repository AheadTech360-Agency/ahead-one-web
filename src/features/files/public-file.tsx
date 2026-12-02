"use client";

import { useQuery } from "@tanstack/react-query";
import { CircleAlert, Download, LinkIcon } from "lucide-react";
import { useState } from "react";
import { env } from "@/lib/env";
import { formatBytes } from "@/lib/files/limits";
import { isPlausibleToken, publicKind } from "@/lib/files/sharing";
import type { PublicFile } from "@/lib/api/types";
import { BrandMark } from "@/ui/brand-mark";
import { Button } from "@/ui/button";
import { Skeleton } from "@/ui/skeleton";

class PublicError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Plain fetch: this page has no session, so it never goes through the authenticated API client. */
async function fetchPublicFile(token: string, inline: boolean, signal?: AbortSignal): Promise<PublicFile> {
  if (!env.apiUrl) throw new PublicError(0, "This site isn't connected to its server.");
  if (!isPlausibleToken(token)) throw new PublicError(404, "not found");
  const url = `${env.apiUrl}/v1/public/files/${encodeURIComponent(token)}${inline ? "?inline=true" : ""}`;
  let res: Response;
  try {
    res = await fetch(url, { signal, credentials: "omit", referrerPolicy: "no-referrer" });
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    throw new PublicError(0, "Couldn't reach the server. Check your connection and try again.");
  }
  if (res.status === 404) throw new PublicError(404, "not found");
  if (res.status === 429) throw new PublicError(429, "Too many requests. Wait a minute and try again.");
  if (!res.ok) throw new PublicError(res.status, "Something went wrong on our side. Try again in a moment.");
  return (await res.json()) as PublicFile;
}

export function PublicFileView({ token }: { token: string }) {
  const q = useQuery({
    queryKey: ["public-file", token],
    queryFn: ({ signal }) => fetchPublicFile(token, true, signal),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
    retry: (n, e) => !(e instanceof PublicError && [404, 429].includes(e.status)) && n < 1,
  });

  return (
    <>
      <header className="flex items-center gap-2.5 px-5 py-4 sm:px-8">
        <BrandMark className="size-6" />
        <span className="font-display text-16 font-semibold tracking-[-0.01em] text-fg">AheadOne</span>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 pb-12 pt-2 sm:items-center sm:pt-0">
        {q.isPending ? (
          <div className="flex w-full max-w-3xl flex-col gap-4" role="status" aria-label="Loading file">
            <Skeleton className="h-6 w-64" />
            <Skeleton className="aspect-video w-full" />
          </div>
        ) : q.isError ? (
          <Unavailable error={q.error} onRetry={() => void q.refetch()} />
        ) : (
          <Loaded file={q.data} token={token} onExpired={() => void q.refetch()} />
        )}
      </main>
    </>
  );
}

function Unavailable({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const gone = error instanceof PublicError && error.status === 404;
  return (
    <div className="flex w-full max-w-md flex-col items-center gap-3 text-center" role="alert">
      {gone ? <LinkIcon className="size-6 text-fg-faint" aria-hidden /> : <CircleAlert className="size-6 text-danger-text" aria-hidden />}
      <h1 className="text-18 font-semibold text-fg">{gone ? "This link is no longer available" : "Couldn't load this file"}</h1>
      <p className="text-14 text-fg-muted">
        {gone
          ? "The file may have been deleted, or the person who shared it turned the link off. Ask them for a new one."
          : error instanceof Error
            ? error.message
            : "Try again."}
      </p>
      {!gone && <Button onClick={onRetry}>Try again</Button>}
    </div>
  );
}

function Loaded({ file, token, onExpired }: { file: PublicFile; token: string; onExpired: () => void }) {
  const kind = publicKind(file.mime);
  const [mediaFailed, setMediaFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  async function download() {
    setBusy(true);
    setDownloadError(null);
    try {
      // The inline address of a video plays in the page; a plain one forces a download.
      const f = kind === "video" || kind === "audio" ? await fetchPublicFile(token, false) : file;
      window.location.assign(f.url);
    } catch (e) {
      setDownloadError(e instanceof Error ? e.message : "Couldn't start the download.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex w-full max-w-3xl flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 flex-1 truncate text-18 font-semibold text-fg" title={file.filename}>
          {file.filename}
        </h1>
        <Button variant="secondary" onClick={() => void download()} loading={busy} data-testid="public-download">
          <Download aria-hidden /> Download
        </Button>
      </div>
      {mediaFailed ? (
        <div className="flex flex-col items-start gap-2 rounded-md border border-border bg-surface px-4 py-5 text-14 text-fg-muted" role="alert">
          The preview expired or couldn&apos;t load.
          <Button
            size="sm"
            onClick={() => {
              setMediaFailed(false);
              onExpired();
            }}
          >
            Reload preview
          </Button>
        </div>
      ) : kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element -- a short-lived signed URL on another origin
        <img
          src={file.url}
          alt={file.filename}
          onError={() => setMediaFailed(true)}
          className="max-h-[75vh] w-full rounded-sm bg-surface-sunken object-contain"
          data-testid="public-image"
        />
      ) : kind === "video" ? (
        <video
          src={file.url}
          controls
          playsInline
          preload="metadata"
          aria-label={file.filename}
          onError={() => setMediaFailed(true)}
          className="aspect-video w-full rounded-sm bg-navy-deep"
          data-testid="public-video"
        />
      ) : kind === "audio" ? (
        <audio src={file.url} controls preload="metadata" aria-label={file.filename} onError={() => setMediaFailed(true)} className="w-full" data-testid="public-audio" />
      ) : (
        <p className="rounded-md border border-border bg-surface px-4 py-6 text-14 text-fg-muted" data-testid="public-nopreview">
          This type of file can&apos;t be previewed here. Use Download to get it.
        </p>
      )}
      {downloadError && (
        <p role="alert" className="text-13 text-danger-text">
          {downloadError}
        </p>
      )}
      <p className="text-12 text-fg-muted tabular">{formatBytes(file.size_bytes)}. Shared through a public link.</p>
    </div>
  );
}
