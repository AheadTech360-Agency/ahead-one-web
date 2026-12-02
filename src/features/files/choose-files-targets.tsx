"use client";

import { useQueryClient } from "@tanstack/react-query";
import { ApiRequestError, errorMessage } from "@/lib/api/client";
import { qk } from "@/lib/api/keys";
import type { Attachment, FileItem } from "@/lib/api/types";
import { useWorkspace } from "@/lib/workspace";
import { toast } from "@/ui/toaster";
import { tk } from "../tasks/api";
import { copyToConversation, copyToTask } from "./api";
import { ChooseFilesDialog } from "./choose-files-dialog";

/** What to tell the person when a copy is refused. */
export function copyFailure(e: unknown): string {
  if (e instanceof ApiRequestError) {
    if (e.status === 403) return "It was shared with you as view only, so it can't be copied.";
    if (e.status === 404) return "It was deleted or you can no longer open it.";
    if (e.status === 429) return "Too many copies at once. Wait a moment and try again.";
  }
  return errorMessage(e);
}

/**
 * Copy each file in turn, collecting the ones that worked. One failure never stops the rest: it gets its own
 * toast and stays selected in the picker so it can be retried.
 */
async function copyAll(files: FileItem[], copy: (id: string) => Promise<Attachment>, onCopied: (a: Attachment, source: FileItem) => void) {
  const done: string[] = [];
  for (const f of files) {
    try {
      onCopied(await copy(f.attachment.id), f);
      done.push(f.attachment.id);
    } catch (e) {
      toast.error(`Couldn't add ${f.attachment.filename}`, { description: copyFailure(e) });
    }
  }
  return done;
}

/** "Choose from files" for a task: each file is copied onto the task at once. */
export function ChooseFilesForTask({ taskId, open, onOpenChange }: { taskId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { workspaceId } = useWorkspace();
  const qc = useQueryClient();
  return (
    <ChooseFilesDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Choose from files"
      confirmLabel="Attach to task"
      maxSelect={20}
      onConfirm={async (files) => {
        const done = await copyAll(files, (id) => copyToTask(id, taskId), () => undefined);
        if (done.length > 0) {
          toast.success(done.length === 1 ? "File attached" : `${done.length} files attached`);
          void qc.invalidateQueries({ queryKey: tk.task(taskId) });
          void qc.invalidateQueries({ queryKey: tk.activity(taskId) });
          void qc.invalidateQueries({ queryKey: ["tasks"] });
          if (workspaceId) void qc.invalidateQueries({ queryKey: qk.workspace(workspaceId).filesAll() });
        }
        return done;
      }}
    />
  );
}

/** "Choose from files" for a chat: copies land in the composer's pending attachments, nothing is sent yet. */
export function ChooseFilesForChat({
  conversationId,
  room,
  open,
  onOpenChange,
  onAdded,
}: {
  conversationId: string;
  /** How many more files the message can hold. */
  room: number;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onAdded: (a: Attachment) => void;
}) {
  const { workspaceId } = useWorkspace();
  const qc = useQueryClient();
  return (
    <ChooseFilesDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Choose from files"
      description="Pick files you already have in AheadOne. They are added to your message, and nothing is sent until you press send."
      confirmLabel="Add to message"
      maxSelect={Math.max(1, room)}
      onConfirm={async (files) => {
        const done = await copyAll(files, (id) => copyToConversation(id, conversationId), (a) => onAdded(a));
        if (done.length > 0 && workspaceId) void qc.invalidateQueries({ queryKey: qk.workspace(workspaceId).filesAll() });
        return done;
      }}
    />
  );
}
