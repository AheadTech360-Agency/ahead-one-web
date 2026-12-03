"use client";

import { useState } from "react";
import { errorMessage } from "@/lib/api/client";
import type { ListStatus, Priority, UserSummary } from "@/lib/api/types";
import { PRIORITIES, priorityLabel } from "@/ui/badge";
import { Button } from "@/ui/button";
import { DatePicker } from "@/ui/date-picker";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter } from "@/ui/dialog";
import { Field } from "@/ui/field";
import { Input } from "@/ui/input";
import { Select } from "@/ui/select";
import { toast } from "@/ui/toaster";
import { UserPicker } from "@/ui/user-picker";
import { useCreateTask } from "@/features/tasks/api";
import { dateOnlyIso } from "@/features/tasks/lib/dates";
import { openStatusFor } from "@/features/tasks/lib/groups";
import { useTaskLink } from "@/features/tasks/lib/use-task-filters";

/** New task for one chat. The list is fixed; only the chat's members can be assigned. */
export function ChatTaskDialog({
  open,
  onOpenChange,
  listId,
  statuses,
  people,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  listId: string | null;
  statuses: ListStatus[];
  people: UserSummary[];
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="New task" size="md">
        {open && <Form listId={listId} statuses={statuses} people={people} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function Form({ listId, statuses, people, onDone }: { listId: string | null; statuses: ListStatus[]; people: UserSummary[]; onDone: () => void }) {
  const create = useCreateTask();
  const link = useTaskLink();
  const firstOpen = listId ? openStatusFor(statuses, listId) : undefined;
  const [title, setTitle] = useState("");
  const [statusId, setStatusId] = useState<string | undefined>();
  const [priority, setPriority] = useState<Priority>("normal");
  const [due, setDue] = useState<Date | null>(null);
  const [assignees, setAssignees] = useState<string[]>([]);
  const [error, setError] = useState<{ title?: string; form?: string }>({});
  const status = statusId ?? firstOpen?.id;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return setError({ title: "Give the task a title." });
    if (!listId) return setError({ form: "This chat's task list isn't ready yet. Try again in a moment." });
    setError({});
    create.mutate(
      {
        listId,
        body: {
          title: title.trim(),
          priority,
          ...(status ? { status_id: status } : {}),
          ...(due ? { due_at: dateOnlyIso(due), due_has_time: false } : {}),
          ...(assignees.length ? { assignee_ids: assignees } : {}),
        },
      },
      {
        onSuccess: (task) => {
          toast.success("Task added", { description: task.title, action: { label: "Open", onClick: () => link.open(task.id) } });
          onDone();
        },
        onError: (err) => setError({ form: errorMessage(err) }),
      },
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <DialogBody className="flex flex-col gap-4">
        <Field label="Title" error={error.title}>
          <Input autoFocus size="lg" value={title} maxLength={500} onChange={(e) => setTitle(e.target.value)} placeholder="Confirm the launch date with the client" />
        </Field>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Status">
            <Select value={status} onValueChange={setStatusId} options={statuses.map((s) => ({ value: s.id, label: s.name }))} placeholder="Choose a status" />
          </Field>
          <Field label="Priority">
            <Select value={priority} onValueChange={(v) => setPriority(v as Priority)} options={PRIORITIES.map((p) => ({ value: p, label: priorityLabel(p) }))} />
          </Field>
          <Field label="Due date" optional>
            <DatePicker value={due} onChange={setDue} className="w-full" />
          </Field>
          <Field label="Assignees" optional hint="Only people in this chat.">
            <UserPicker users={people} value={assignees} onChange={setAssignees} className="w-full" />
          </Field>
        </div>
        {error.form && (
          <p role="alert" className="rounded-sm bg-danger-subtle px-3 py-2 text-13 text-danger-text">
            {error.form}
          </p>
        )}
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="ghost">Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={create.isPending}>
          Add task
        </Button>
      </DialogFooter>
    </form>
  );
}
