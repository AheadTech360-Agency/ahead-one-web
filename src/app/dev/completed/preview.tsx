"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Suspense, useState } from "react";
import { qk } from "@/lib/api/keys";
import { HomeDashboard } from "@/features/tasks/screens/home-dashboard";
import { MyTasksScreen } from "@/features/tasks/screens/my-tasks-screen";
import { RecorderProvider } from "@/features/recorder/provider";
import { ShellProvider } from "@/components/shell/shell-context";
import { WorkspaceProvider } from "@/lib/workspace";
import { Toaster } from "@/ui/toaster";

const WS = "55555555-0000-4000-8000-000000000001";

export function CompletedPreview({ view }: { view: "tasks" | "home" }) {
  const [qc] = useState(() => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    client.setQueryData(qk.me(), {
      user: { id: "44444444-0000-4000-8000-000000000001", full_name: "Preview User", email: "preview@example.test", avatar_url: null, timezone: "UTC" },
      memberships: [{ workspace: { id: WS, name: "AheadTech360", slug: "aheadtech360" }, role: "member" }],
      aal: "aal2",
      mfa_required: false,
      two_factor_enabled: true,
      two_factor_required: true,
    });
    for (const b of ["today", "upcoming", "overdue", "all"]) client.setQueryData(qk.workspace(WS).myTasks(b), []);
    client.setQueryData(qk.workspace(WS).dashboard(), { kind: "personal", today: [], upcoming: [], overdue: [], mentions: [], activity: [] });
    return client;
  });
  return (
    <QueryClientProvider client={qc}>
      <WorkspaceProvider>
        <ShellProvider>
          <RecorderProvider>
            <Suspense fallback={null}>{view === "home" ? <HomeDashboard /> : <MyTasksScreen />}</Suspense>
          </RecorderProvider>
        </ShellProvider>
        <Toaster />
      </WorkspaceProvider>
    </QueryClientProvider>
  );
}
