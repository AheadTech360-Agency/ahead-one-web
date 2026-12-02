"use client";

import { CircleAlert, FileSearch, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { errorMessage } from "@/lib/api/client";
import type { FileItem } from "@/lib/api/types";
import { EMPTY_FILTERS, TYPES, type FileFilters } from "@/lib/files/files-query";
import { formatBytes } from "@/lib/files/limits";
import { cn } from "@/lib/utils";
import { useWorkspace } from "@/lib/workspace";
import { Button } from "@/ui/button";
import { Checkbox } from "@/ui/checkbox";
import { Dialog, DialogBody, DialogContent, DialogFooter } from "@/ui/dialog";
import { EmptyState } from "@/ui/empty-state";
import { Input } from "@/ui/input";
import { Select } from "@/ui/select";
import { Skeleton } from "@/ui/skeleton";
import { relativeTime } from "../tasks/lib/dates";
import { useFiles } from "./api";
import { FileTypeTile } from "./parts";

const ALL = "all";
const TYPE_LABEL: Record<string, string> = { image: "Images", video: "Videos", audio: "Audio", document: "Documents", other: "Other" };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** Verb for the confirm button, e.g. "Add to message". */
  confirmLabel: string;
  /** Most files that can be picked at once. */
  maxSelect: number;
  /**
   * Copy the chosen files. Resolves with the ids of the files that were copied; those leave the selection and,
   * when none are left, the dialog closes.
   */
  onConfirm: (files: FileItem[]) => Promise<string[]>;
};

/** Search the files you can see (view-only shares left out) and pick one or several to copy somewhere. */
export function ChooseFilesDialog(props: Props) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      {props.open && <Picker {...props} />}
    </Dialog>
  );
}

function Picker({ onOpenChange, title, description, confirmLabel, maxSelect, onConfirm }: Props) {
  const { workspaceId } = useWorkspace();
  const [text, setText] = useState("");
  const [q, setQ] = useState("");
  const [type, setType] = useState<FileFilters["type"]>("");
  const [picked, setPicked] = useState<Map<string, FileItem>>(new Map());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const id = window.setTimeout(() => setQ(text.trim()), 250);
    return () => window.clearTimeout(id);
  }, [text]);

  const filters = useMemo<FileFilters>(() => ({ ...EMPTY_FILTERS, q, type, attachable: true }), [q, type]);
  const files = useFiles(workspaceId, filters);
  const items = useMemo(() => (files.data?.pages ?? []).flat().filter((f) => !f.view_only), [files.data]);
  // An error on a new search shows the error, not the previous search's list.
  const failedFirstLoad = files.isError && (files.data === undefined || files.isPlaceholderData);
  const full = picked.size >= maxSelect;

  function toggle(f: FileItem) {
    setPicked((m) => {
      const next = new Map(m);
      if (next.has(f.attachment.id)) next.delete(f.attachment.id);
      else if (next.size < maxSelect) next.set(f.attachment.id, f);
      return next;
    });
  }

  async function confirm() {
    setBusy(true);
    try {
      const done = new Set(await onConfirm([...picked.values()]));
      const left = new Map([...picked].filter(([id]) => !done.has(id)));
      setPicked(left);
      if (left.size === 0) onOpenChange(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogContent title={title} description={description ?? "Pick files you already have in AheadOne. Each one is copied, so the original stays where it is."} size="lg">
      <DialogBody className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2" role="search" aria-label="Find a file">
          <div className="min-w-0 flex-1 basis-56">
            <Input
              type="search"
              autoFocus
              aria-label="Search files by name"
              placeholder="Search file names"
              leading={<Search aria-hidden />}
              value={text}
              disabled={busy}
              onChange={(e) => setText(e.target.value)}
            />
          </div>
          <Select
            aria-label="File type"
            className="w-36"
            value={type || ALL}
            disabled={busy}
            onValueChange={(v) => setType(v === ALL ? "" : (v as FileFilters["type"]))}
            options={[{ value: ALL, label: "All types" }, ...TYPES.map((t) => ({ value: t, label: TYPE_LABEL[t] }))]}
          />
        </div>

        <div className="min-h-48 overflow-y-auto rounded-sm border border-border-subtle" aria-live="polite" data-testid="choose-files-list">
          {files.isPending ? (
            <div role="status" aria-label="Loading files" className="flex flex-col gap-2 p-3">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : failedFirstLoad ? (
            <div role="alert" className="flex flex-col items-start gap-2 p-4 text-13 text-danger-text">
              <span className="flex items-start gap-2">
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {errorMessage(files.error, "Couldn't load your files.")}
              </span>
              <Button size="sm" onClick={() => void files.refetch()}>
                Try again
              </Button>
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={FileSearch}
              compact
              title={q || type ? "No files match" : "No files to choose from"}
              description={q || type ? "Try a different name or type." : "Files you upload, record or that are shared with you to attach will show up here."}
            />
          ) : (
            <ul>
              {items.map((f) => {
                const on = picked.has(f.attachment.id);
                const id = `pick-${f.attachment.id}`;
                return (
                  <li key={f.attachment.id}>
                    <label
                      htmlFor={id}
                      className={cn(
                        "flex min-h-11 cursor-pointer items-center gap-2.5 px-3 py-1.5 hover:bg-hover has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-[-2px] has-[:focus-visible]:outline-ring",
                        on && "bg-accent-subtle",
                        !on && full && "cursor-not-allowed opacity-60",
                      )}
                    >
                      <Checkbox id={id} checked={on} disabled={busy || (!on && full)} onCheckedChange={() => toggle(f)} />
                      <FileTypeTile a={f.attachment} className="size-8" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-13 font-medium text-fg">{f.attachment.filename}</span>
                        <span className="block truncate text-12 text-fg-muted tabular">
                          {f.source.kind === "recording" ? "Recording" : f.source.name}, {formatBytes(f.attachment.size_bytes)}, {relativeTime(f.attachment.created_at)}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          {files.hasNextPage && !failedFirstLoad && (
            <div className="flex flex-col items-center gap-1 p-2">
              {files.isFetchNextPageError && <p className="text-12 text-danger-text">Couldn&apos;t load more files.</p>}
              <Button size="sm" variant="ghost" loading={files.isFetchingNextPage} onClick={() => void files.fetchNextPage()}>
                Load more
              </Button>
            </div>
          )}
        </div>
        {full && <p className="text-12 text-fg-muted">You can add up to {maxSelect} {maxSelect === 1 ? "file" : "files"} here.</p>}
      </DialogBody>
      <DialogFooter>
        <span className="mr-auto text-12 text-fg-muted tabular" aria-live="polite">
          {picked.size === 0 ? "Nothing selected" : `${picked.size} selected`}
        </span>
        <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
          Cancel
        </Button>
        <Button variant="primary" disabled={picked.size === 0} loading={busy} onClick={() => void confirm()} data-testid="choose-files-confirm">
          {confirmLabel}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
