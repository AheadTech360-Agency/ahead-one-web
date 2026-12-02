"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { moveErrorMessage, shareTargets } from "@/features/personal/logic";
import { errorMessage, isApiError } from "@/lib/api/client";
import { useTree } from "@/lib/api/hooks";
import type { Task } from "@/lib/api/types";
import { useWorkspace } from "@/lib/workspace";
import { Button } from "@/ui/button";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter } from "@/ui/dialog";
import { Field } from "@/ui/field";
import { Select } from "@/ui/select";
import { toast } from "@/ui/toaster";
import { tk, useUpdateTask } from "../api";

/** Move a task (and its subtasks) to another list, in this project or any other you can add to. */
export function MoveTaskDialog({ task, open, onOpenChange }: { task: Task; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { workspaceId } = useWorkspace();
  const tree = useTree(workspaceId);
  const qc = useQueryClient();
  const update = useUpdateTask();
  const targets = useMemo(() => shareTargets(tree.data).filter((t) => t.value !== task.list_id), [tree.data, task.list_id]);
  const [listId, setListId] = useState<string | undefined>();
  const target = targets.find((t) => t.value === listId);

  function move() {
    if (!listId || !target) return;
    update.mutate(
      { task, patch: { list_id: listId }, failure: "Couldn't move the task" },
      {
        onSuccess: () => {
          void qc.invalidateQueries({ queryKey: tk.task(task.id) });
          toast.success(`Moved to ${target.label}`, { description: "Its status carries over by name when the new list has the same one." });
          onOpenChange(false);
          setListId(undefined);
        },
        onError: (e) =>
          toast.error("Couldn't move the task", { description: moveErrorMessage(isApiError(e) ? e.status : undefined, errorMessage(e)) }),
      },
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) setListId(undefined);
      }}
    >
      <DialogContent title="Move task" description="Choose the list this task and its subtasks move to." size="md">
        <DialogBody>
          <Field label="Destination list" hint={targets.length === 0 && !tree.isPending ? "There is no other list you can move this to." : undefined}>
            <Select
              value={listId}
              onValueChange={setListId}
              options={targets}
              placeholder={tree.isPending ? "Loading lists" : "Choose a list"}
              disabled={targets.length === 0}
            />
          </Field>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="ghost">Cancel</Button>
          </DialogClose>
          <Button variant="primary" disabled={!listId} loading={update.isPending} onClick={move}>
            Move task
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
