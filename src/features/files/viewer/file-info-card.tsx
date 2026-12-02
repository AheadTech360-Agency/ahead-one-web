"use client";

import { Download, File as FileIcon, FileArchive, FileSpreadsheet, FileText, Presentation } from "lucide-react";
import { useState } from "react";
import { errorMessage } from "@/lib/api/client";
import type { Attachment } from "@/lib/api/types";
import { formatBytes } from "@/lib/files/limits";
import { Button } from "@/ui/button";
import { Spinner } from "@/ui/spinner";
import { toast } from "@/ui/toaster";
import { downloadFile } from "../api";
import { kindLabel, viewerKind } from "./kind";

type CardFile = Pick<Attachment, "id" | "filename" | "mime" | "size_bytes">;

function KindIcon({ a }: { a: CardFile }) {
  const cls = "size-6";
  const label = kindLabel(a.mime, a.filename);
  if (label === "Excel workbook" || viewerKind(a.mime, a.filename) === "csv") return <FileSpreadsheet className={cls} aria-hidden />;
  if (label === "PowerPoint deck") return <Presentation className={cls} aria-hidden />;
  if (a.mime === "application/zip" || a.mime.includes("7z")) return <FileArchive className={cls} aria-hidden />;
  if (label === "Word document" || label === "PDF document" || a.mime.startsWith("text/")) return <FileText className={cls} aria-hidden />;
  return <FileIcon className={cls} aria-hidden />;
}

/** Download a file from a viewer, with the same failure toast everywhere. */
export function useDownload(a: Pick<Attachment, "id" | "filename">) {
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try {
      await downloadFile(a.id);
    } catch (e) {
      toast.error(`Couldn't download ${a.filename}`, { description: `${errorMessage(e)} Try again.` });
    } finally {
      setBusy(false);
    }
  }
  return { busy, run };
}

/**
 * What a file shows when it can't be drawn in the app: its name, type and size, why, and Download.
 * Nothing is sent to an outside viewer.
 */
export function FileInfoCard({ a, canDownload = true, heading, text }: { a: CardFile; canDownload?: boolean; heading?: string; text: string }) {
  const dl = useDownload(a);
  return (
    <div className="flex size-full min-h-48 items-center justify-center p-4">
      <div className="flex w-full max-w-sm flex-col items-center gap-3 rounded-lg border border-border bg-surface px-6 py-7 text-center text-fg" data-testid="file-info-card">
        <span className="inline-flex size-12 items-center justify-center rounded-md bg-surface-sunken text-fg-muted">
          <KindIcon a={a} />
        </span>
        <div className="min-w-0 max-w-full">
          <p className="truncate text-14 font-semibold" title={a.filename}>
            {heading ?? a.filename}
          </p>
          <p className="mt-0.5 text-12 text-fg-muted tabular">
            {heading ? `${a.filename}, ` : ""}
            {kindLabel(a.mime, a.filename)}, {formatBytes(a.size_bytes)}
          </p>
        </div>
        <p className="text-13 text-fg-muted">{text}</p>
        {canDownload ? (
          <Button onClick={() => void dl.run()} disabled={dl.busy}>
            {dl.busy ? <Spinner label="Preparing download" /> : <Download aria-hidden />} Download
          </Button>
        ) : (
          <p className="text-12 text-fg-faint">Downloads are turned off for this file.</p>
        )}
      </div>
    </div>
  );
}
