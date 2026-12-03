"use client";

import { ListChecks, Plus } from "lucide-react";
import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import type { Conversation, UserSummary } from "@/lib/api/types";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { useStatuses, useTasks } from "@/features/tasks/api";
import { TaskViews } from "@/features/tasks/components/task-views";
import type { ViewKind } from "@/features/tasks/components/toolbar";
import { useScopeData } from "@/features/tasks/lib/use-scope-data";
import { openTaskCount } from "./chat-tasks";
import { useChatTasks } from "./chat-tasks-api";
import { ChatTaskDialog } from "./chat-task-dialog";
import { conversationName } from "./format";

// The task screen loads when the first task opens, as everywhere else.
const TaskSlideOver = dynamic(() => import("@/features/tasks/components/task-slide-over").then((m) => m.TaskSlideOver), { ssr: false });

const VIEWS: readonly ViewKind[] = ["list", "board"];

/** Where this chat's task list lives. The conversation carries the ids; the endpoint covers a stale copy. */
export function useChatListId(c: Conversation) {
  const where = useChatTasks(c.id, c.tasks_enabled && c.is_member && !c.tasks_list_id);
  return {
    listId: c.tasks_list_id ?? where.data?.list_id ?? null,
    projectId: c.tasks_project_id ?? where.data?.project_id ?? undefined,
    where,
  };
}

/** Open tasks for the badge on the Tasks tab (shares its cache with the list view's unfiltered query). */
export function useChatOpenCount(c: Conversation): number | undefined {
  const { listId } = useChatListId(c);
  const on = c.tasks_enabled && c.is_member && listId !== null;
  const tasks = useTasks(on && listId ? { kind: "list", id: listId } : undefined, { include_done: true }, on);
  const statuses = useStatuses(on && listId ? listId : undefined);
  const all = useMemo(() => tasks.data?.pages.flatMap((p) => p.items), [tasks.data]);
  if (!all || !statuses.data) return undefined;
  return openTaskCount(all, statuses.data);
}

/**
 * The Tasks tab: the project task views (List and Board, filters, sort, task slide-over) driven by the chat's
 * hidden project and its one list. Assignees are the chat's members.
 */
export function ChatTasksView({ c, meId, people }: { c: Conversation; meId: string | undefined; people: UserSummary[] }) {
  const { listId, projectId, where } = useChatListId(c);
  const hint = useMemo(() => (listId ? [{ id: listId, name: "Tasks" }] : undefined), [listId]);
  const scope = useMemo(() => ({ kind: "list" as const, id: listId ?? "" }), [listId]);
  const scopeData = useScopeData(scope, projectId, hint);
  const data = useMemo(() => ({ ...scopeData, people: people.length ? people : scopeData.people }), [scopeData, people]);
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState("");
  const name = conversationName(c, meId);

  const body = !listId ? (
    where.isError && where.data === undefined ? (
      <EmptyState tone="danger" icon={ListChecks} title="Couldn't load the tasks" action={<Button onClick={() => void where.refetch()}>Try again</Button>} />
    ) : (
      <div role="status" aria-label="Loading tasks" className="flex flex-col gap-2">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-10 animate-pulse rounded-sm bg-surface-sunken" />
        ))}
      </div>
    )
  ) : (
    <TaskViews
      data={data}
      views={VIEWS}
      defaultView="list"
      search={{ value: search, onChange: setSearch }}
      onCreate={() => setCreating(true)}
      emptyTitle="No tasks in this chat yet"
      emptyDescription={data.access.canEdit ? "Add the first one. Everyone in this chat can see, assign and update them." : "Tasks show up here as soon as someone in the chat adds them."}
    />
  );

  return (
    <section aria-label={`Tasks in ${name}`} className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-4 px-3 py-4 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="min-w-0 truncate text-16 font-semibold text-fg">
            <span className="text-fg-muted">{name}</span>
            <span aria-hidden className="mx-1.5 text-fg-faint">/</span>
            Tasks
          </h2>
          {data.access.canEdit && listId && (
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus aria-hidden /> New task
            </Button>
          )}
        </div>
        {body}
      </div>
      <ChatTaskDialog open={creating} onOpenChange={setCreating} listId={listId} statuses={data.statuses} people={data.people} />
      <TaskSlideOver />
    </section>
  );
}
