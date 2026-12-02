"use client";

import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { STALE } from "@/lib/cache/stale";
import type { Conversation } from "@/lib/api/types";
import type { ChatTasks } from "../spaces-chat-contract";
import { updateConversation } from "./cache";

export const chatTasksKey = (id: string) => ["chat", id, "tasks"] as const;

export const chatTasksOptions = (id: string, enabled = true) =>
  queryOptions({
    queryKey: chatTasksKey(id),
    queryFn: ({ signal }) => api<ChatTasks>(`/v1/conversations/${id}/tasks-enabled`, { signal }),
    enabled,
    staleTime: STALE.PEOPLE,
  });

/** Where the chat's tasks live (list and project ids), while Tasks is on. */
export function useChatTasks(id: string, enabled: boolean) {
  return useQuery(chatTasksOptions(id, enabled));
}

/** Owner only. Keeps the conversation (and so the Tasks panel) in step with the answer. */
export function useSetChatTasks(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (enabled: boolean) => api<ChatTasks>(`/v1/conversations/${id}/tasks-enabled`, { method: "PUT", body: { enabled } }),
    onSuccess: (r) => {
      qc.setQueryData(chatTasksKey(id), r);
      const patch = (c: Conversation) => ({ ...c, tasks_enabled: r.enabled, tasks_project_id: r.project_id, tasks_list_id: r.list_id }) as Conversation;
      updateConversation(qc, id, patch);
      qc.setQueryData<Conversation>(["chat", id, "detail"], (c) => (c ? patch(c) : c));
      void qc.invalidateQueries({ queryKey: ["ws"], predicate: (q) => q.queryKey[2] === "team-dashboard" });
    },
  });
}
