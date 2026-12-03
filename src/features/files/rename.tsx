"use client";

import { type InfiniteData, useMutation, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, ApiRequestError, errorMessage } from "@/lib/api/client";
import { chatKeys, qk } from "@/lib/api/keys";
import type { Attachment, AttachmentDetail, FileItem, RenameAttachment } from "@/lib/api/types";
import { checkFilename, renameFailure } from "@/lib/files/rename";
import { useWorkspace } from "@/lib/workspace";
import { Button } from "@/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter } from "@/ui/dialog";
import { Field } from "@/ui/field";
import { IconButton } from "@/ui/icon-button";
import { Input } from "@/ui/input";
import { toast } from "@/ui/toaster";

/** The single-file page's query (see file-page.tsx). */
export const filePageKey = (id: string) => ["file-page", id] as const;

type FilesData = InfiniteData<FileItem[]>;

/** Rename a file or recording. Files lists and the single-file query update at once and roll back on failure. */
export function useRenameFile() {
  const { workspaceId: ws } = useWorkspace();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: { id: string; filename: string }) => {
      const body: RenameAttachment = { filename: p.filename };
      return api<Attachment>(`/v1/attachments/${p.id}`, { method: "PATCH", body });
    },
    onMutate: async (p) => {
      const listKey = qk.workspace(ws ?? "").filesAll();
      await qc.cancelQueries({ queryKey: listKey });
      await qc.cancelQueries({ queryKey: filePageKey(p.id) });
      const lists = qc.getQueriesData<FilesData>({ queryKey: listKey });
      const page = qc.getQueryData<AttachmentDetail>(filePageKey(p.id));
      qc.setQueriesData<FilesData>({ queryKey: listKey }, (old) =>
        old && Array.isArray(old.pages)
          ? { ...old, pages: old.pages.map((pg) => (Array.isArray(pg) ? pg.map((f) => (f.attachment?.id === p.id ? { ...f, attachment: { ...f.attachment, filename: p.filename } } : f)) : pg)) }
          : old,
      );
      if (page) qc.setQueryData<AttachmentDetail>(filePageKey(p.id), { ...page, filename: p.filename });
      return { lists, page };
    },
    onError: (e, p, ctx) => {
      ctx?.lists.forEach(([key, data]) => qc.setQueryData(key, data));
      if (ctx?.page) qc.setQueryData(filePageKey(p.id), ctx.page);
      toast.error("Couldn't rename it", { description: renameFailure(e instanceof ApiRequestError ? e.status : undefined, errorMessage(e)) });
    },
    onSuccess: (saved, p) => {
      // Use the name the API settled on (it strips path separators).
      const page = qc.getQueryData<AttachmentDetail>(filePageKey(p.id));
      if (page) qc.setQueryData<AttachmentDetail>(filePageKey(p.id), { ...page, filename: saved.filename });
    },
    onSettled: (_d, _e, p) => {
      if (ws) void qc.invalidateQueries({ queryKey: qk.workspace(ws).filesAll() });
      void qc.invalidateQueries({ queryKey: filePageKey(p.id) });
      void qc.invalidateQueries({ queryKey: ["task"] });
      void qc.invalidateQueries({ queryKey: chatKeys.all });
    },
  });
}

/** A small dialog: Enter saves, Escape cancels. Render it only while there is a file to rename. */
export function RenameFileDialog({ file, onOpenChange, onRenamed }: { file: { id: string; filename: string } | null; onOpenChange: (o: boolean) => void; onRenamed?: (a: Attachment) => void }) {
  return (
    <Dialog open={Boolean(file)} onOpenChange={onOpenChange}>
      {file && <RenameBody key={file.id} file={file} onClose={() => onOpenChange(false)} onRenamed={onRenamed} />}
    </Dialog>
  );
}

function RenameBody({ file, onClose, onRenamed }: { file: { id: string; filename: string }; onClose: () => void; onRenamed?: (a: Attachment) => void }) {
  const rename = useRenameFile();
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(file.filename);
  // The dialog focuses its first control; put focus in the name field with the name selected.
  useEffect(() => {
    const t = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 50);
    return () => window.clearTimeout(t);
  }, []);
  const check = checkFilename(value, file.filename);
  const unchanged = value.trim() === file.filename;
  const error = !check.ok && !unchanged ? check.reason : undefined;

  function save() {
    if (!check.ok) return;
    rename.mutate(
      { id: file.id, filename: check.name },
      {
        onSuccess: (a) => {
          toast.success("Renamed");
          onRenamed?.(a);
          onClose();
        },
      },
    );
  }

  return (
    <DialogContent
      title="Rename"
      description="Only the name changes. Everyone who can open it sees the new name."
      size="sm"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <DialogBody>
          <Field label="Name" error={error}>
            <Input
              ref={inputRef}
              value={value}
              maxLength={260}
              onChange={(e) => setValue(e.target.value)}
              disabled={rename.isPending}
              data-testid="rename-input"
            />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={rename.isPending} disabled={!check.ok}>
            Save name
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

/** The page title. With `canRename` it edits in place: Enter saves, Escape cancels, leaving the field saves. */
export function FileTitle({ id, filename, canRename }: { id: string; filename: string; canRename: boolean }) {
  const rename = useRenameFile();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(filename);
  const done = useRef(false);

  if (!editing) {
    return (
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <h1 className="min-w-0 truncate text-18 font-semibold text-fg" title={filename}>
          {filename}
        </h1>
        {canRename && (
          <IconButton
            label="Rename"
            size="sm"
            onClick={() => {
              done.current = false;
              setValue(filename);
              setEditing(true);
            }}
            data-testid="file-rename"
          >
            <Pencil aria-hidden />
          </IconButton>
        )}
      </div>
    );
  }

  const check = checkFilename(value, filename);
  function finish(save: boolean) {
    if (done.current) return;
    done.current = true;
    setEditing(false);
    if (save && check.ok) rename.mutate({ id, filename: check.name });
  }
  return (
    <div className="min-w-0 flex-1">
      <Input
        ref={(el) => {
          if (el && !el.dataset.focused) {
            el.dataset.focused = "1";
            el.focus();
            el.select();
          }
        }}
        aria-label="File name"
        size="lg"
        value={value}
        aria-invalid={!check.ok && value.trim() !== filename}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            finish(true);
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            finish(false);
          }
        }}
        onBlur={() => finish(true)}
        data-testid="file-title-input"
      />
      {!check.ok && value.trim() !== filename && (
        <p role="alert" className="mt-1 text-12 text-danger-text">
          {check.reason}
        </p>
      )}
    </div>
  );
}
