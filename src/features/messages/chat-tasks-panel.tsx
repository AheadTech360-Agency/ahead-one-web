"use client";

import { ChevronRight, CircleAlert, ListChecks, Plus, RotateCw, X } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useMemo, useState } from "react";
import { errorMessage } from "@/lib/api/client";
import type { Conversation, ListStatus, Task, UserSummary } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { IconButton } from "@/ui/icon-button";
import { Input } from "@/ui/input";
import { Skeleton } from "@/ui/skeleton";
import { toast } from "@/ui/toaster";
import { useCreateTask, useStatuses, useTasks } from "@/features/tasks/api";
import { AssigneeControl, CompleteToggle } from "@/features/tasks/components/task-controls";
import { DUE_TONE_CLASS, dueTone, formatDue } from "@/features/tasks/lib/dates";
import { openStatusFor } from "@/features/tasks/lib/groups";
import { useTaskLink } from "@/features/tasks/lib/use-task-filters";
import { tasksListIdOf } from "../spaces-chat-contract";
import { useChatTasks } from "./chat-tasks-api";
import { quickAddTitle, splitChatTasks } from "./chat-tasks";

// The task screen loads when the first task opens, as everywhere else.
const TaskSlideOver = dynamic(() => import("@/features/tasks/components/task-slide-over").then((m) => m.TaskSlideOver), { ssr: false });

const FILTERS = { include_done: true } as const;

/** The chat's task list beside its messages: quick add, assign, tick off, open the full task. */
export function ChatTasksPanel({ c, people, onClose, className }: { c: Conversation; people: UserSummary[]; onClose: () => void; className?: string }) {
  const where = useChatTasks(c.id, true);
  const listId = tasksListIdOf(c) ?? where.data?.list_id ?? null;
  const tasks = useTasks(listId ? { kind: "list", id: listId } : undefined, FILTERS);
  const statuses = useStatuses(listId ?? undefined);
  const create = useCreateTask();
  const [title, setTitle] = useState("");
  const [showDone, setShowDone] = useState(false);

  const all = useMemo(() => tasks.data?.pages.flatMap((p) => p.items) ?? [], [tasks.data]);
  const { open, done } = useMemo(() => splitChatTasks(all, statuses.data ?? []), [all, statuses.data]);

  const pending = !listId ? where.isPending : tasks.isPending || statuses.isPending;
  const failed = !listId ? where.isError && where.data === undefined : (tasks.isError && tasks.data === undefined) || (statuses.isError && statuses.data === undefined);
  const error = where.error ?? tasks.error ?? statuses.error;

  function add(e: React.FormEvent) {
    e.preventDefault();
    const t = quickAddTitle(title);
    if (!t || !listId) return;
    const status = openStatusFor(statuses.data ?? [], listId);
    setTitle("");
    create.mutate(
      { listId, body: { title: t, ...(status ? { status_id: status.id } : {}) } },
      {
        onError: (err) => {
          setTitle(t);
          toast.error("Couldn't add the task", { description: errorMessage(err) });
        },
      },
    );
  }

  return (
    <aside aria-label="Chat tasks" className={cn("flex min-h-0 flex-col border-l border-border-subtle bg-surface", className)}>
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-border-subtle px-3">
        <ListChecks className="size-4 text-fg-muted" aria-hidden />
        <h2 className="flex-1 text-14 font-semibold text-fg">
          Tasks <span className="font-normal text-fg-muted tabular">{open.length}</span>
        </h2>
        <IconButton label="Close tasks" size="sm" onClick={onClose}>
          <X aria-hidden />
        </IconButton>
      </div>

      <form onSubmit={add} className="shrink-0 border-b border-border-subtle p-3">
        <Input
          aria-label="Add a task"
          placeholder="Add a task and press Enter"
          value={title}
          maxLength={500}
          leading={<Plus />}
          disabled={!listId}
          onChange={(e) => setTitle(e.target.value)}
        />
      </form>

      <div className="min-h-0 flex-1 overflow-y-auto" aria-busy={pending || undefined}>
        {pending ? (
          <div role="status" aria-label="Loading tasks" className="flex flex-col gap-1 p-3">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : failed ? (
          <EmptyState
            compact
            tone="danger"
            icon={CircleAlert}
            title="Couldn't load the tasks"
            description={errorMessage(error)}
            action={
              <Button
                size="sm"
                onClick={() => {
                  void where.refetch();
                  void tasks.refetch();
                }}
              >
                <RotateCw aria-hidden /> Try again
              </Button>
            }
          />
        ) : all.length === 0 ? (
          <EmptyState compact icon={ListChecks} title="No tasks yet" description="Add the first one above. Everyone in this chat can see and update them." />
        ) : (
          <>
            {open.length === 0 && <p className="px-4 py-3 text-13 text-fg-muted">Nothing open. Nice.</p>}
            <ul className="flex flex-col">
              {open.map((t) => (
                <TaskRow key={t.id} task={t} people={people} statuses={statuses.data ?? []} />
              ))}
            </ul>
            {done.length > 0 && (
              <div className="border-t border-border-subtle">
                <button
                  type="button"
                  aria-expanded={showDone}
                  onClick={() => setShowDone((v) => !v)}
                  className="flex h-9 w-full items-center gap-1.5 px-3 text-12 font-medium text-fg-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
                >
                  <ChevronRight className={cn("size-3.5 transition-transform", showDone && "rotate-90")} aria-hidden />
                  Done <span className="tabular">{done.length}</span>
                </button>
                {showDone && (
                  <ul className="flex flex-col">
                    {done.map((t) => (
                      <TaskRow key={t.id} task={t} people={people} statuses={statuses.data ?? []} />
                    ))}
                  </ul>
                )}
              </div>
            )}
            {tasks.hasNextPage && (
              <div className="p-3">
                <Button size="sm" variant="ghost" loading={tasks.isFetchingNextPage} onClick={() => void tasks.fetchNextPage()}>
                  Show more
                </Button>
              </div>
            )}
          </>
        )}
      </div>
      <TaskSlideOver />
    </aside>
  );
}

function TaskRow({ task, people, statuses }: { task: Task; people: UserSummary[]; statuses: ListStatus[] }) {
  const link = useTaskLink();
  const tone = dueTone(task);
  const isDone = Boolean(task.completed_at);
  return (
    <li className="group/row flex min-h-11 items-center gap-2 px-3 py-1.5 hover:bg-surface-sunken">
      <CompleteToggle task={task} statuses={statuses} />
      <Link
        href={link.href(task.id)}
        scroll={false}
        className="min-w-0 flex-1 rounded-xs py-1 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className={cn("block truncate text-13 text-fg", isDone && "text-fg-muted line-through")}>{task.title}</span>
        {task.due_at && !isDone && <span className={cn("block text-12 tabular", DUE_TONE_CLASS[tone])}>{formatDue(task)}</span>}
      </Link>
      <AssigneeControl task={task} users={people} compact />
    </li>
  );
}
