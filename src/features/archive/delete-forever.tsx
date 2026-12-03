"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { api, ApiRequestError, errorMessage } from "@/lib/api/client";
import { deleteFailure, deletePath, deleteSummary, KIND_NOUN, nameMatches, type DeletableKind } from "@/lib/archive/delete-forever";
import { roleAtLeast, useWorkspace } from "@/lib/workspace";
import { Button } from "@/ui/button";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter } from "@/ui/dialog";
import { Field } from "@/ui/field";
import { Input } from "@/ui/input";
import { toast } from "@/ui/toaster";

export type DeleteTarget = { kind: DeletableKind; id: string; name: string; /** Spaces: how many projects it still holds. */ projects?: number };

/** Only Admins and Owners can delete for good. Everyone else never sees the button. */
export function useCanDeleteForever() {
  const { role } = useWorkspace();
  return roleAtLeast(role, "admin");
}

const WS_KEYS = new Set(["tree", "dashboard", "team-dashboard", "my-tasks", "search", "files", "conversations"]);

export function useDeleteForever() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (t: DeleteTarget) => api<void>(deletePath(t.kind, t.id), { method: "DELETE" }),
    onSuccess: (_d, t) => {
      qc.removeQueries({ queryKey: [t.kind, t.id] });
      void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === "ws" && typeof q.queryKey[2] === "string" && WS_KEYS.has(q.queryKey[2]) });
      void qc.invalidateQueries({ queryKey: ["tasks"] });
      void qc.invalidateQueries({ queryKey: ["project"] });
    },
  });
}

/**
 * The strong confirmation: says what goes, and the button stays off until the item's name is typed.
 * Render it only while there is a target. `onDeleted` is where to navigate if the item was open.
 */
export function DeleteForeverDialog({ target, onOpenChange, onDeleted }: { target: DeleteTarget | null; onOpenChange: (o: boolean) => void; onDeleted?: (t: DeleteTarget) => void }) {
  return (
    <Dialog open={Boolean(target)} onOpenChange={onOpenChange}>
      {target && <Body key={target.id} target={target} onClose={() => onOpenChange(false)} onDeleted={onDeleted} />}
    </Dialog>
  );
}

function Body({ target, onClose, onDeleted }: { target: DeleteTarget; onClose: () => void; onDeleted?: (t: DeleteTarget) => void }) {
  const del = useDeleteForever();
  const inputRef = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");
  const noun = KIND_NOUN[target.kind];
  const blocked = target.kind === "space" && (target.projects ?? 0) > 0;

  function run() {
    if (!nameMatches(typed, target.name) || blocked) return;
    del.mutate(target, {
      onSuccess: () => {
        toast.success(`Deleted ${target.name}`);
        onClose();
        onDeleted?.(target);
      },
      onError: (e) => {
        toast.error(`Couldn't delete ${target.name}`, { description: deleteFailure(target.kind, e instanceof ApiRequestError ? e.status : undefined, errorMessage(e)) });
        if (e instanceof ApiRequestError && [403, 404, 409].includes(e.status)) onClose();
      },
    });
  }

  return (
    <DialogContent
      size="sm"
      title={`Delete ${target.name} permanently?`}
      description={deleteSummary(target.kind, target.name)}
      onOpenAutoFocus={(e) => {
        e.preventDefault();
        inputRef.current?.focus();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run();
        }}
      >
        <DialogBody className="flex flex-col gap-3">
          {blocked && (
            <p role="alert" className="rounded-sm bg-warning-subtle px-3 py-2 text-13 text-warning-text">
              This client still holds {target.projects} {target.projects === 1 ? "project" : "projects"}. Delete those first.
            </p>
          )}
          <Field label={`Type the ${noun} name to confirm`} hint={target.name}>
            <Input ref={inputRef} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" disabled={del.isPending} data-testid="delete-confirm-input" />
          </Field>
        </DialogBody>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="ghost">
              Cancel
            </Button>
          </DialogClose>
          <Button type="submit" variant="danger" loading={del.isPending} disabled={!nameMatches(typed, target.name) || blocked} data-testid="delete-confirm-button">
            Delete permanently
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
