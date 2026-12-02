/*
 * What each number on the dashboard opens: a popup with the complete list of tasks behind it.
 *
 * The workspace task list can filter by person, open/done, project and a due date, but not by client or
 * "nobody", and it has no "completed this week". Those three are narrowed in the browser: `keep` drops
 * tasks that don't belong, and `within` stops paging once a newest-first list runs past the window.
 */

import type { MyTask } from "@/lib/api/types";

export type TaskListSpec = {
  /** Cache key: same key, same list. */
  key: string;
  title: string;
  description: string;
  query: { assignee?: string; state: "open" | "done"; due_to?: string; sort: "due" | "updated"; project_id?: string };
  /** Narrowing the API cannot do. */
  keep?: (t: MyTask) => boolean;
  /** For lists sorted newest first: tasks stop counting once this is false. */
  within?: (t: MyTask) => boolean;
  empty: string;
};

/** Where the dashboard is looking: everything, one client's projects, or one project. */
export type DashboardScope = {
  label?: string;
  projectId?: string;
  projectIds?: ReadonlySet<string>;
  /** People's private projects. Team figures never count them, so the lists behind the figures leave them out too. */
  exclude?: ReadonlySet<string>;
};

export type ListKind = "open" | "overdue" | "done";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function inScope(scope: DashboardScope): ((t: MyTask) => boolean) | undefined {
  const ids = scope.projectIds;
  const out = scope.exclude && scope.exclude.size > 0 ? scope.exclude : undefined;
  if (ids && out) return (t) => ids.has(t.task.project_id) && !out.has(t.task.project_id);
  if (ids) return (t) => ids.has(t.task.project_id);
  if (out) return (t) => !out.has(t.task.project_id);
  return undefined;
}

function both(a: ((t: MyTask) => boolean) | undefined, b: ((t: MyTask) => boolean) | undefined) {
  if (a && b) return (t: MyTask) => a(t) && b(t);
  return a ?? b;
}

const scopeKey = (scope: DashboardScope) =>
  (scope.projectId ? `project=${scope.projectId}` : scope.projectIds ? `projects=${[...scope.projectIds].sort().join(",")}` : "all") +
  (scope.exclude && scope.exclude.size > 0 ? `;without=${[...scope.exclude].sort().join(",")}` : "");

const where = (scope: DashboardScope) => (scope.label ? ` in ${scope.label}` : "");

const NOUN: Record<ListKind, string> = { open: "Open tasks", overdue: "Overdue tasks", done: "Completed in the last 7 days" };
const EMPTY: Record<ListKind, string> = { open: "Nothing open.", overdue: "Nothing overdue.", done: "Nothing was completed this week." };

function base(kind: ListKind, scope: DashboardScope, now: Date): Pick<TaskListSpec, "query" | "keep" | "within"> {
  const cutoff = now.getTime() - WEEK_MS;
  return {
    query: {
      state: kind === "done" ? "done" : "open",
      sort: kind === "done" ? "updated" : "due",
      ...(kind === "overdue" ? { due_to: now.toISOString() } : {}),
      ...(scope.projectId ? { project_id: scope.projectId } : {}),
    },
    keep: inScope(scope),
    within: kind === "done" ? (t) => Boolean(t.task.completed_at) && new Date(t.task.completed_at as string).getTime() >= cutoff : undefined,
  };
}

/** A figure in the KPI strip: all open, all overdue, or everything finished this week. */
export function kpiSpec(kind: ListKind, scope: DashboardScope, now: Date): TaskListSpec {
  return {
    key: `kpi:${kind}:${scopeKey(scope)}`,
    title: NOUN[kind],
    description: scope.label ? `Across ${scope.label}.` : "Across all clients.",
    empty: EMPTY[kind],
    ...base(kind, scope, now),
  };
}

/** One person's row: their open, overdue or recently finished tasks. */
export function personSpec(user: { id: string; full_name: string | null; email: string }, kind: ListKind, scope: DashboardScope, now: Date): TaskListSpec {
  const name = user.full_name || user.email;
  const b = base(kind, scope, now);
  return {
    key: `person:${user.id}:${kind}:${scopeKey(scope)}`,
    title: `${name}'s ${kind === "open" ? "open tasks" : kind === "overdue" ? "overdue tasks" : "tasks completed this week"}`,
    description: `Everything assigned to ${name}${where(scope)}.`,
    empty: kind === "open" ? `${name} has nothing open.` : kind === "overdue" ? `${name} has nothing overdue.` : `${name} hasn't completed anything this week.`,
    ...b,
    query: { ...b.query, assignee: user.id },
  };
}

/** The Unassigned row: open tasks nobody owns. */
export function unassignedSpec(scope: DashboardScope, now: Date): TaskListSpec {
  const b = base("open", scope, now);
  return {
    key: `unassigned:${scopeKey(scope)}`,
    title: "Unassigned tasks",
    description: `Open tasks with nobody on them${where(scope)}.`,
    empty: "Every open task has someone on it.",
    ...b,
    keep: both(b.keep, (t) => t.task.assignees.length === 0),
  };
}

/** One project's open or overdue tasks. */
export function projectSpec(project: { id: string; name: string }, kind: "open" | "overdue", now: Date): TaskListSpec {
  const b = base(kind, { projectId: project.id }, now);
  return {
    key: `project:${project.id}:${kind}`,
    title: `${project.name}: ${kind === "open" ? "open tasks" : "overdue tasks"}`,
    description: "Every task in this project that is still to do.",
    empty: kind === "open" ? "Nothing open." : "Nothing overdue.",
    ...b,
  };
}

/** The tasks left after narrowing, in the order the API gave them, cut off where `within` ends. */
export function narrow(items: MyTask[], spec: Pick<TaskListSpec, "keep" | "within">): { items: MyTask[]; exhausted: boolean } {
  let exhausted = false;
  const out: MyTask[] = [];
  for (const t of items) {
    if (spec.within && !spec.within(t)) {
      exhausted = true;
      break;
    }
    if (!spec.keep || spec.keep(t)) out.push(t);
  }
  return { items: out, exhausted };
}

/** What the dashboard's click targets call. The team page builds these once for the current scope. */
export type ListHandlers = {
  kpi: (kind: ListKind) => void;
  person: (user: { id: string; full_name: string | null; email: string }, kind: ListKind) => void;
  unassigned: () => void;
  project: (project: { id: string; name: string }, kind: "open" | "overdue") => void;
  /** The Active projects figure has no task list; it takes you to the projects panel. */
  projects: () => void;
  /** The Chats group: one chat's figure, or the whole group's when `chat` is left out. */
  chats: (kind: ListKind, chat?: { projectId: string; name: string }) => void;
};

/** The Chats group figures: every chat task, or (with `chat`) one chat's own list. */
export function chatsSpec(kind: ListKind, projectIds: readonly string[], now: Date, chat?: { projectId: string; name: string }): TaskListSpec {
  const scope: DashboardScope = chat ? { projectId: chat.projectId, label: `#${chat.name}` } : { projectIds: new Set(projectIds), label: "Chats" };
  const spec = kpiSpec(kind, scope, now);
  return { ...spec, key: `chats:${spec.key}`, description: chat ? `Tasks in the #${chat.name} chat.` : "Tasks across every chat with Tasks switched on." };
}

/** Chat task lists are not clients: their projects stay out of every other list on the dashboard. */
export function withoutChats(exclude: ReadonlySet<string> | undefined, chatProjectIds: readonly string[]): ReadonlySet<string> {
  return new Set([...(exclude ?? []), ...chatProjectIds]);
}
