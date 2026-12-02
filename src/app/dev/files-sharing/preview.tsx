"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Suspense, useState } from "react";
import { ShellProvider } from "@/components/shell/shell-context";
import { FilesScreen } from "@/features/files/files-screen";
import { ShareDialog } from "@/features/files/share-dialog";
import { Composer } from "@/features/messages/composer";
import { RecorderProvider } from "@/features/recorder/provider";
import { Attachments } from "@/features/tasks/components/attachments";
import { qk } from "@/lib/api/keys";
import type { UserSummary } from "@/lib/api/types";
import { WorkspaceProvider } from "@/lib/workspace";
import { Toaster } from "@/ui/toaster";

/* Development-only preview of file sharing and "Choose from files". Every request is answered by the test script. */

const WS = "55555555-0000-4000-8000-000000000001";
const u = (id: string, full_name: string): UserSummary => ({ id, full_name, email: `${full_name.split(" ")[0].toLowerCase()}@aheadtech360.com`, avatar_url: null });
const ME = u("44444444-0000-4000-8000-000000000001", "Jordan Ellis");
const MAYA = u("44444444-0000-4000-8000-000000000002", "Maya Okafor");

export function FilesSharingPreview({ view }: { view: string }) {
  const [qc] = useState(() => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(qk.me(), {
      user: { ...ME, timezone: "UTC" },
      memberships: [{ workspace: { id: WS, name: "AheadTech360", slug: "aheadtech360" }, role: "owner" }],
      aal: "aal2",
      mfa_required: false,
      two_factor_enabled: true,
      two_factor_required: true,
    });
    return client;
  });
  return (
    <QueryClientProvider client={qc}>
      <WorkspaceProvider>
        <ShellProvider>
          <RecorderProvider>
            <Suspense fallback={null}>
              {view === "share" ? (
                <ShareDialog file={{ id: "f0000000-0000-4000-8000-000000000001", filename: "launch-walkthrough.mp4" }} onOpenChange={() => undefined} />
              ) : view === "composer" ? (
                <div className="mx-auto mt-40 max-w-2xl px-4">
                  <Composer conversationId="aaaaaaa1-0000-4000-8000-000000000001" candidates={[ME, MAYA]} meId={ME.id} placeholder="Message #northwind-launch" onSubmit={(body, a) => console.log("SUBMIT", JSON.stringify({ body, ids: a.map((x) => x.id) }))} />
                </div>
              ) : view === "task" ? (
                <div className="mx-auto mt-10 max-w-2xl px-4">
                  <Attachments taskId="bbbbbbb1-0000-4000-8000-000000000001" taskTitle="Launch checklist" attachments={[]} me={ME} canUpload canManage />
                </div>
              ) : (
                <FilesScreen />
              )}
            </Suspense>
          </RecorderProvider>
        </ShellProvider>
        <Toaster />
      </WorkspaceProvider>
    </QueryClientProvider>
  );
}
