"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { qk } from "@/lib/api/keys";
import type { ListStatus, Task } from "@/lib/api/types";
import { WorkspaceProvider } from "@/lib/workspace";
import { BoardView } from "@/features/tasks/components/board-view";
import { buildGroups, statusIndex } from "@/features/tasks/lib/groups";
import type { ScopeData } from "@/features/tasks/lib/use-scope-data";
import { Toaster } from "@/ui/toaster";

const LIST = "11111111-0000-4000-8000-000000000001";
const status = (id: string, name: string, category: ListStatus["category"], color: string, position: string): ListStatus => ({
  id,
  list_id: LIST,
  position,
  name,
  color,
  category,
});
const STATUSES = [
  status("22222222-0000-4000-8000-000000000001", "To do", "todo", "#64748b", "a"),
  status("22222222-0000-4000-8000-000000000002", "In progress", "active", "#2563eb", "b"),
  status("22222222-0000-4000-8000-000000000003", "Done", "done", "#16a34a", "c"),
];

function task(n: number, title: string, statusId: string, position: string): Task {
  return {
    id: `33333333-0000-4000-8000-00000000000${n}`,
    list_id: LIST,
    status_id: statusId,
    title,
    position,
    priority: "normal",
    assignees: [],
    due_at: null,
    due_has_time: false,
    completed_at: null,
    subtask_count: 0,
    done_subtask_count: 0,
    comment_count: 0,
    attachment_count: 0,
  } as unknown as Task;
}

const TASKS: Task[] = [
  task(1, "Write the launch email", STATUSES[0].id, "a"),
  task(2, "Review the homepage copy", STATUSES[0].id, "b"),
  task(3, "Fix the checkout bug", STATUSES[1].id, "a"),
  task(4, "Publish the case study", STATUSES[2].id, "a"),
];

/** ?readonly=1 shows the board for someone who can only comment. */
export function BoardPreview() {
  const [qc] = useState(() => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    client.setQueryData(qk.me(), {
      user: { id: "44444444-0000-4000-8000-000000000001", full_name: "Preview User", email: "preview@example.test", avatar_url: null, timezone: "UTC" },
      memberships: [{ workspace: { id: "55555555-0000-4000-8000-000000000001", name: "AheadTech360", slug: "aheadtech360" }, role: "admin" }],
      aal: "aal2",
      mfa_required: false,
      two_factor_enabled: true,
      two_factor_required: true,
    });
    return client;
  });
  const lists = [{ id: LIST, name: "Launch" }];
  const data: ScopeData = {
    scope: { kind: "list", id: LIST },
    project: undefined,
    projectStatus: "success",
    projectError: null,
    lists,
    statuses: STATUSES,
    statusesPending: false,
    groups: buildGroups(STATUSES, lists),
    statusById: statusIndex(STATUSES),
    access: {
      permission: "edit",
      archived: false,
      canEdit: true,
      canManage: false,
      canComment: true,
      canChangeStatus: () => true,
      readOnlyReason: null,
    },
    people: [],
    meId: undefined,
    me: undefined,
  };
  return (
    <QueryClientProvider client={qc}>
      <WorkspaceProvider>
        <div className="p-6">
          <BoardView data={data} tasks={TASKS} manualOrder />
        </div>
        <Toaster />
      </WorkspaceProvider>
    </QueryClientProvider>
  );
}
