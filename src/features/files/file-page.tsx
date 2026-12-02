"use client";

import { useQuery } from "@tanstack/react-query";
import { CircleAlert, Copy, Download, Share2 } from "lucide-react";
import { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api, ApiRequestError, errorMessage } from "@/lib/api/client";
import type { Attachment } from "@/lib/api/types";
import { formatBytes } from "@/lib/files/limits";
import { Button } from "@/ui/button";
import { Skeleton } from "@/ui/skeleton";
import { downloadFile, useFileSharing } from "./api";
import { copyFileLink } from "./copy-link";
import { MediaPlayer } from "./media-player";
import { RecordingMeta, VisibilityBadge } from "./parts";
import { ShareDialog } from "./share-dialog";
import { visibilityLabel } from "@/lib/files/sharing";

const previewable = (mime: string) => mime.startsWith("video/") || mime.startsWith("audio/") || mime.startsWith("image/");

/** One file on its own page: what a copied link opens. */
export function FilePage() {
  const { id } = useParams<{ id: string }>();
  const q = useQuery({
    queryKey: ["file-page", id],
    queryFn: ({ signal }) => api<Attachment>(`/v1/attachments/${id}`, { signal }),
    staleTime: 30_000,
    retry: (n, e) => !(e instanceof ApiRequestError && [403, 404].includes(e.status)) && n < 1,
  });

  const sharing = useFileSharing(id);
  const [sharingOpen, setSharingOpen] = useState(false);

  if (q.isPending) {
    return (
      <div className="mx-auto w-full max-w-3xl p-6" role="status" aria-label="Loading file">
        <Skeleton className="h-6 w-64" />
        <Skeleton className="mt-4 aspect-video w-full" />
      </div>
    );
  }
  if (q.isError) {
    const gone = q.error instanceof ApiRequestError && [403, 404].includes(q.error.status);
    return (
      <div className="mx-auto flex w-full max-w-md flex-col items-center gap-3 p-10 text-center" role="alert">
        <CircleAlert className="size-6 text-danger-text" aria-hidden />
        <h1 className="text-16 font-semibold text-fg">{gone ? "You can't open this file" : "Couldn't load this file"}</h1>
        <p className="text-14 text-fg-muted">
          {gone
            ? "It may have been deleted, or it was shared somewhere you don't have access to. Ask the person who sent the link."
            : errorMessage(q.error)}
        </p>
        <div className="flex gap-2">
          {!gone && <Button onClick={() => void q.refetch()}>Try again</Button>}
          <Button variant="secondary" asChild>
            <Link href="/files">Go to Files</Link>
          </Button>
        </div>
      </div>
    );
  }
  const a = q.data;
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-6">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="min-w-0 flex-1 truncate text-18 font-semibold text-fg" title={a.filename}>
          {a.filename}
        </h1>
        {sharing.data?.can_manage && (
          <Button variant="secondary" onClick={() => setSharingOpen(true)} data-testid="file-share">
            <Share2 aria-hidden /> Share
          </Button>
        )}
        <Button variant="secondary" onClick={() => void copyFileLink(a)}>
          <Copy aria-hidden /> Copy link
        </Button>
        <Button variant="secondary" onClick={() => void downloadFile(a.id)}>
          <Download aria-hidden /> Download
        </Button>
      </div>
      {previewable(a.mime) ? (
        <MediaPlayer a={a} />
      ) : (
        <p className="rounded-md border border-border bg-surface px-4 py-6 text-14 text-fg-muted">
          This type of file can&apos;t be previewed here. Use Download to open it.
        </p>
      )}
      <p className="flex flex-wrap items-center gap-x-3 text-12 text-fg-muted tabular">
        <span>{formatBytes(a.size_bytes)}</span>
        {a.uploader && <span>Uploaded by {a.uploader.full_name || a.uploader.email}</span>}
        <RecordingMeta a={a} />
        {sharing.data && (
          <span className="inline-flex items-center gap-1.5" data-testid="file-visibility">
            <VisibilityBadge visibility={sharing.data.visibility} />
            {visibilityLabel(sharing.data.visibility)}
            {sharing.data.public_link ? ", public link on" : ""}
          </span>
        )}
      </p>
      <ShareDialog file={sharingOpen ? { id: a.id, filename: a.filename } : null} onOpenChange={setSharingOpen} />
    </div>
  );
}
