"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ShellProvider } from "@/components/shell/shell-context";
import { SpacesTree } from "@/components/shell/spaces-tree";
import { ConversationView } from "@/features/messages/conversation-view";
import { RecorderProvider } from "@/features/recorder/provider";
import { TeamHome } from "@/features/team/team-home";
import { chatKeys, qk } from "@/lib/api/keys";
import type { Conversation, Member, TeamDashboard, TreeSpace, UserSummary } from "@/lib/api/types";
import { WorkspaceProvider } from "@/lib/workspace";
import { Toaster } from "@/ui/toaster";

/* Development-only preview of private clients (sidebar tree and Edit client), chat Tasks and the Chats group. */

const WS = "55555555-0000-4000-8000-000000000001";
export const CHAT_ID = "aaaaaaa1-0000-4000-8000-000000000001";
export const SPACE_OPEN = "66666666-0000-4000-8000-000000000001";
export const SPACE_PRIVATE = "66666666-0000-4000-8000-000000000002";
const u = (id: string, full_name: string): UserSummary => ({ id, full_name, email: `${full_name.split(" ")[0].toLowerCase()}@aheadtech360.com`, avatar_url: null });
const ME = u("44444444-0000-4000-8000-000000000001", "Jordan Ellis");
const MAYA = u("44444444-0000-4000-8000-000000000002", "Maya Okafor");
const DANIEL = u("44444444-0000-4000-8000-000000000003", "Daniel Reyes");
const PRIYA = u("44444444-0000-4000-8000-000000000004", "Priya Raman");

const members: Member[] = [ME, MAYA, DANIEL, PRIYA].map((user, i) => ({ user, role: i === 0 ? "owner" : "member", joined_at: "2026-01-01T00:00:00Z" })) as Member[];

const tree = [
  { id: SPACE_OPEN, name: "Northwind Freight", color: "#2563eb", archived: false, personal: false, visibility: "workspace", projects: [] },
  { id: SPACE_PRIVATE, name: "Harbor Denim", color: "#9333ea", archived: false, personal: false, visibility: "private", projects: [] },
] as unknown as TreeSpace[];

const conversation = (over: Partial<Conversation> & Record<string, unknown>) =>
  ({
    id: CHAT_ID,
    workspace_id: WS,
    kind: "channel",
    name: "northwind-launch",
    topic: "Portal launch for Northwind Freight",
    is_private: false,
    members: [],
    member_count: 4,
    is_member: true,
    created_by: ME.id,
    last_message: null,
    unread_count: 0,
    last_read_message_id: null,
    muted: false,
    pinned_at: null,
    created_at: "2026-01-01T00:00:00Z",
    ...over,
  }) as unknown as Conversation;

const zero = { total: 0, items: [] };
const team = {
  scope: { space_id: null, space_name: null, project_id: null, project_name: null },
  clients: [],
  projects_in_scope: [],
  timeline: { overdue: zero, today: zero, tomorrow: zero, this_week: zero },
  unassigned_open: 0,
  totals: { open_tasks: 12, overdue_tasks: 3, completed_7d: 8, completed_prev_7d: 5, active_projects: 4, members: 4, pending_invites: 0 },
  completed_by_day: [],
  projects: [],
  workload: [],
  recent_activity: [],
  files: { count: 0, total_bytes: 0, expiring_soon: 0 },
  owner: null,
  chats: {
    name: "Chats",
    open: 9,
    overdue: 2,
    done_7d: 4,
    projects: [
      { project_id: "bbbbbbb1-0000-4000-8000-000000000001", is_chat: true, conversation_id: CHAT_ID, chat_name: "northwind-launch", is_private: false, open: 6, overdue: 2, done_7d: 3 },
      { project_id: "bbbbbbb1-0000-4000-8000-000000000002", is_chat: true, conversation_id: "aaaaaaa1-0000-4000-8000-000000000002", chat_name: "leadership", is_private: true, open: 3, overdue: 0, done_7d: 1 },
    ],
  },
} as unknown as TeamDashboard;

export function SpacesChatPreview({ view, tasks }: { view: string; tasks: boolean }) {
  const [qc] = useState(() => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    client.setQueryData(qk.me(), {
      user: { ...ME, timezone: "UTC" },
      memberships: [{ workspace: { id: WS, name: "AheadTech360", slug: "aheadtech360" }, role: "owner" }],
      aal: "aal2",
      mfa_required: false,
      two_factor_enabled: true,
      two_factor_required: true,
    });
    client.setQueryData(qk.workspace(WS).members(), members);
    client.setQueryData(qk.workspace(WS).tree(false), tree);
    client.setQueryData(
      qk.workspace(WS).conversations(),
      [conversation(tasks ? { tasks_enabled: true, tasks_project_id: "bbbbbbb1-0000-4000-8000-000000000001", tasks_list_id: "ccccccc1-0000-4000-8000-000000000001" } : { tasks_enabled: false })],
    );
    client.setQueryData(chatKeys.messages(CHAT_ID), { pages: [{ items: [], next_cursor: null }], pageParams: [undefined] });
    client.setQueryData(chatKeys.members(CHAT_ID), [ME, MAYA, DANIEL, PRIYA]);
    client.setQueryData(chatKeys.readStates(CHAT_ID), []);
    client.setQueryData(qk.workspace(WS).teamDashboard(undefined, undefined), team);
    return client;
  });
  return (
    <QueryClientProvider client={qc}>
      <WorkspaceProvider>
        <ShellProvider>
          <RecorderProvider>
            <Suspense fallback={null}>
              {view === "chat" ? (
                <div className="h-screen">
                  <ConversationView conversationId={CHAT_ID} />
                </div>
              ) : view === "team" ? (
                <TeamHome />
              ) : (
                <div className="w-72 p-3">
                  <SpacesTree />
                </div>
              )}
            </Suspense>
          </RecorderProvider>
        </ShellProvider>
        <Toaster />
      </WorkspaceProvider>
    </QueryClientProvider>
  );
}

export function PreviewFromUrl() {
  const q = useSearchParams();
  return <SpacesChatPreview view={q.get("view") ?? "tree"} tasks={q.get("tasks") === "1"} />;
}
