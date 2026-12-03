import type { ListStatus, Role, Task } from "@/lib/api/types";
import { isDoneCategory } from "../tasks/lib/groups.ts";

/** Only an Owner can switch Tasks on or off for a chat. */
export const canToggleChatTasks = (role: Role | undefined): boolean => role === "owner";

/** Split a chat's tasks into open (in the list's order) and done (newest first), ignoring subtasks. */
export function splitChatTasks(tasks: readonly Task[], statuses: readonly ListStatus[]): { open: Task[]; done: Task[] } {
  const byId = new Map(statuses.map((s) => [s.id, s]));
  const open: Task[] = [];
  const done: Task[] = [];
  for (const t of tasks) {
    if (t.parent_task_id) continue;
    if (isDoneCategory(byId.get(t.status_id)?.category) || t.completed_at) done.push(t);
    else open.push(t);
  }
  done.sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));
  return { open, done };
}

/** A title worth adding: trimmed, not empty, within the API's limit. */
export function quickAddTitle(raw: string): string | null {
  const t = raw.trim();
  return t.length > 0 && t.length <= 500 ? t : null;
}

export type ChatTab = "messages" | "tasks";

/** Where the Messages | Tasks switch sits: the URL wins (deep links), then the last tab used in this chat. Tasks only exists while it is on. */
export function resolveChatTab(param: string | null, stored: string | null, tasksOn: boolean): ChatTab {
  if (!tasksOn) return "messages";
  if (param === "tasks" || param === "messages") return param;
  return stored === "tasks" ? "tasks" : "messages";
}

/** Params that belong to the Tasks tab's own state (open task, filters, sort) and do not carry over a tab switch. */
const TASK_PARAMS = ["tab", "task", "assignee", "status", "priority", "due_from", "due_to", "sort", "dir", "done"];

/** The conversation URL for a tab. Other params stay; the Tasks tab's own (task, filters) are dropped. Messages is the bare URL. */
export function chatTabHref(pathname: string, search: string, tab: ChatTab): string {
  const next = new URLSearchParams(search);
  for (const k of TASK_PARAMS) next.delete(k);
  if (tab === "tasks") next.set("tab", "tasks");
  const qs = next.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

export const chatTabStorageKey = (conversationId: string) => `ahead-one.chat-tab.${conversationId}`;

/** Open top-level tasks, for the badge on the Tasks tab. */
export function openTaskCount(tasks: readonly Task[], statuses: readonly ListStatus[]): number {
  return splitChatTasks(tasks, statuses).open.length;
}
