import type { ListStatus, Role, Task } from "@/lib/api/types";
import { isDoneCategory } from "@/features/tasks/lib/groups";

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
