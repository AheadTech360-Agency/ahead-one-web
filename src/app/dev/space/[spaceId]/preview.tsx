"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { qk } from "@/lib/api/keys";
import { SpaceScreen } from "@/features/tasks/screens/space-screen";
import { WorkspaceProvider } from "@/lib/workspace";
import { Toaster } from "@/ui/toaster";

const WS = "55555555-0000-4000-8000-000000000001";
const list = (n: number) => ({ id: `77777777-0000-4000-8000-00000000000${n}`, name: `List ${n}` });

export function SpacePreview() {
  const [qc] = useState(() => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    client.setQueryData(qk.me(), {
      user: { id: "44444444-0000-4000-8000-000000000001", full_name: "Preview User", email: "preview@example.test", avatar_url: null, timezone: "UTC" },
      memberships: [{ workspace: { id: WS, name: "AheadTech360", slug: "aheadtech360" }, role: "admin" }],
      aal: "aal2",
      mfa_required: false,
      two_factor_enabled: true,
      two_factor_required: true,
    });
    client.setQueryData(qk.workspace(WS).tree(false), [
      {
        id: "66666666-0000-4000-8000-000000000001",
        name: "Northwind Freight",
        color: "#2563eb",
        personal: false,
        visibility: "private",
        projects: [
          { id: "88888888-0000-4000-8000-000000000001", name: "Portal launch", color: "#16a34a", visibility: "workspace", archived: false, lists: [list(1), list(2)] },
          { id: "88888888-0000-4000-8000-000000000002", name: "Board reporting", color: "#ca8a04", visibility: "private", archived: false, lists: [list(3)] },
        ],
      },
    ]);
    return client;
  });
  return (
    <QueryClientProvider client={qc}>
      <WorkspaceProvider>
        <SpaceScreen />
        <Toaster />
      </WorkspaceProvider>
    </QueryClientProvider>
  );
}
