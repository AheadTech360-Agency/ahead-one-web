"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { qk } from "@/lib/api/keys";
import type { ListStatus, Task, TaskDetail, TreeSpace } from "@/lib/api/types";
import { WorkspaceProvider } from "@/lib/workspace";
import { MoveTaskDialog } from "@/features/tasks/components/move-task-dialog";
import { Subtasks } from "@/features/tasks/components/subtasks";
import { Button } from "@/ui/button";
import { Toaster } from "@/ui/toaster";

const WS = "55555555-0000-4000-8000-000000000001";
const LIST = "11111111-0000-4000-8000-000000000001";
const LIST2 = "11111111-0000-4000-8000-000000000002";
const STATUSES: ListStatus[] = [
  { id: "22222222-0000-4000-8000-000000000001", list_id: LIST, name: "To do", color: "#64748b", category: "todo", position: "a" },
  { id: "22222222-0000-4000-8000-000000000003", list_id: LIST, name: "Done", color: "#16a34a", category: "done", position: "c" },
];

const task = (n: number, title: string, parent: string | null = null): Task =>
  ({
    id: `33333333-0000-4000-8000-00000000000${n}`,
    list_id: LIST,
    parent_task_id: parent,
    status_id: STATUSES[0].id,
    title,
    position: String(n),
    priority: "normal",
    assignees: [],
    due_at: null,
    due_has_time: false,
    completed_at: null,
    subtask_count: 0,
    done_subtask_count: 0,
    comment_count: 0,
    attachment_count: 0,
  }) as unknown as Task;

const PARENT = task(1, "Launch the spring drop");
const SUBS = [task(2, "Write the email", PARENT.id), task(3, "Book the photographer", PARENT.id)];

const TREE = [
  {
    id: "66666666-0000-4000-8000-000000000001",
    name: "Acme Apparel",
    color: "#3d68b0",
    archived: false,
    personal: false,
    projects: [
      { id: "77777777-0000-4000-8000-000000000001", name: "Spring drop", color: "#1d8a57", archived: false, visibility: "workspace", lists: [{ id: LIST, name: "Tasks" }, { id: LIST2, name: "Backlog" }] },
    ],
  },
] as unknown as TreeSpace[];

export function EditPreview() {
  const [moveOpen, setMoveOpen] = useState(false);
  const [qc] = useState(() => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    client.setQueryData(qk.me(), {
      user: { id: "44444444-0000-4000-8000-000000000001", full_name: "Preview User", email: "preview@example.test", avatar_url: null, timezone: "UTC" },
      memberships: [{ workspace: { id: WS, name: "AheadTech360", slug: "aheadtech360" }, role: "admin" }],
      aal: "aal2",
      mfa_required: false,
      two_factor_enabled: true,
      two_factor_required: true,
    });
    client.setQueryData(["ws", WS, "tree", { includeArchived: false }], TREE);
    client.setQueryData(["task", PARENT.id], { task: PARENT, description: null, subtasks: SUBS, attachments: [], list: { id: LIST, name: "Tasks" }, statuses: STATUSES } as unknown as TaskDetail);
    return client;
  });
  const detail = { task: PARENT, description: null, subtasks: SUBS, attachments: [], statuses: STATUSES } as unknown as TaskDetail;
  const access = {
    permission: "edit" as const,
    archived: false,
    canEdit: true,
    canManage: false,
    canComment: true,
    canChangeStatus: () => true,
    readOnlyReason: null,
  };
  return (
    <QueryClientProvider client={qc}>
      <WorkspaceProvider>
        <div className="mx-auto flex max-w-md flex-col gap-4 p-6">
          <Subtasks detail={detail} statuses={STATUSES} access={access} hrefFor={(id) => `/t/${id}`} />
          <Button onClick={() => setMoveOpen(true)}>Open move dialog</Button>
          <MoveTaskDialog task={PARENT} open={moveOpen} onOpenChange={setMoveOpen} />
        </div>
        <Toaster />
      </WorkspaceProvider>
    </QueryClientProvider>
  );
}
