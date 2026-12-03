"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { ShellProvider } from "@/components/shell/shell-context";
import { RecorderProvider } from "@/features/recorder/provider";
import { qk } from "@/lib/api/keys";
import { WorkspaceProvider } from "@/lib/workspace";
import { Toaster } from "@/ui/toaster";

/* Development-only wrapper for the rename, list colour, permanent delete and workspace rename previews. Requests are answered by the test script. */

export const WS = "55555555-0000-4000-8000-000000000001";

export function EditsProviders({ role, children }: { role: string; children: React.ReactNode }) {
  const [qc] = useState(() => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(qk.me(), {
      user: { id: "44444444-0000-4000-8000-000000000001", full_name: "Jordan Ellis", email: "jordan@aheadtech360.com", avatar_url: null, timezone: "UTC" },
      memberships: [{ workspace: { id: WS, name: "AheadTech360", slug: "aheadtech360" }, role }],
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
          <RecorderProvider>{children}</RecorderProvider>
        </ShellProvider>
        <Toaster />
      </WorkspaceProvider>
    </QueryClientProvider>
  );
}
