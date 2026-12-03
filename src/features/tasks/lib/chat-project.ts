"use client";

import { useConversations } from "@/lib/api/hooks";
import { useWorkspace } from "@/lib/workspace";

/** The chat a project belongs to, when it is a chat's hidden task project (null for every ordinary project). */
export function useChatOfProject(projectId: string | undefined): { id: string; href: string } | null {
  const { workspaceId } = useWorkspace();
  const list = useConversations(workspaceId);
  const c = projectId ? list.data?.find((x) => x.tasks_project_id === projectId) : undefined;
  return c ? { id: c.id, href: `/messages/${c.id}?tab=tasks` } : null;
}
