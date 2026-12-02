/*
 * DELETE AFTER SYNC. Local stand-ins for the API's private spaces and chat tasks types until
 * `npm run sync-types` brings them in (SpaceMember, ChatTasks, ChatsGroup, ChatProjectRow, and the new fields
 * on Space, TreeSpace, Conversation and TeamDashboard). After the sync, import the generated types and
 * delete this file.
 */
import type { Conversation, ProjectPermission, Space, TeamDashboard, TreeSpace, UserSummary, Visibility } from "@/lib/api/types";

/** GET /v1/spaces/{id}/members, PUT /v1/spaces/{id}/members/{user_id} {permission}. */
export type SpaceMember = { user: UserSummary; permission: ProjectPermission };

/** GET and PUT /v1/conversations/{id}/tasks-enabled. Ids are null until Tasks has been switched on. */
export type ChatTasks = { enabled: boolean; project_id: string | null; list_id: string | null };

export type ChatProjectRow = {
  project_id: string;
  is_chat: boolean;
  conversation_id: string;
  /** Channel name without the `#`. */
  chat_name: string;
  is_private: boolean;
  open: number;
  overdue: number;
  done_7d: number;
};

export type ChatsGroup = { name: string; open: number; overdue: number; done_7d: number; projects: ChatProjectRow[] };

type WithVisibility = { visibility?: Visibility };
export type SpaceX = Space & WithVisibility;
export type TreeSpaceX = TreeSpace & WithVisibility;

/** Spaces from an API that predates private spaces have no field: they are open to the workspace. */
export const spaceVisibility = (s: object | undefined): Visibility => (s as WithVisibility | undefined)?.visibility ?? "workspace";

type ConversationTasksFields = { tasks_enabled?: boolean; tasks_project_id?: string | null; tasks_list_id?: string | null };

export const tasksEnabledOf = (c: Conversation): boolean => (c as Conversation & ConversationTasksFields).tasks_enabled === true;
export const tasksListIdOf = (c: Conversation): string | null => (c as Conversation & ConversationTasksFields).tasks_list_id ?? null;
export const tasksProjectIdOf = (c: Conversation): string | null => (c as Conversation & ConversationTasksFields).tasks_project_id ?? null;

/** The Owner dashboard's "Chats" group (Owners only, complete view only). */
export const chatsOf = (d: TeamDashboard): ChatsGroup | null => (d as TeamDashboard & { chats?: ChatsGroup | null }).chats ?? null;
