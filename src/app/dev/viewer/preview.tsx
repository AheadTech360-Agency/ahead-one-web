"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { FileViewer } from "@/features/files/viewer/file-viewer";
import { Attachments } from "@/features/messages/message-body";
import { qk } from "@/lib/api/keys";
import type { Attachment } from "@/lib/api/types";
import { WorkspaceProvider } from "@/lib/workspace";
import { TooltipProvider } from "@/ui/tooltip";
import { Toaster } from "@/ui/toaster";

/* Development-only fixtures. Every request (download URLs and the file bytes) is answered by the test script. */

const WS = "55555555-0000-4000-8000-000000000001";
const ME = { id: "44444444-0000-4000-8000-000000000001", full_name: "Jordan Ellis", email: "jordan@aheadtech360.com", avatar_url: null };

const fixture = (id: string, filename: string, mime: string, size_bytes: number): Attachment => ({
  id: `f0000000-0000-4000-8000-0000000000${id}`,
  filename,
  mime,
  size_bytes,
  uploader: ME,
  created_at: "2026-12-01T10:00:00Z",
  kind: "file",
  duration_secs: null,
  has_audio: null,
  waveform: null,
  played_by: [],
} as Attachment);

export const FIXTURES: Attachment[] = [
  fixture("01", "photo-1.png", "image/png", 400_000),
  fixture("02", "photo-2.png", "image/png", 300_000),
  fixture("03", "photo-3.png", "image/png", 250_000),
  fixture("04", "brief.pdf", "application/pdf", 90_000),
  fixture("05", "export.csv", "text/csv", 2_000),
  fixture("06", "notes.md", "text/markdown", 800),
  fixture("07", "data.json", "application/json", 300),
  fixture("08", "proposal.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", 54_000),
  fixture("09", "theme.liquid", "text/plain", 1_200),
  fixture("10", "huge.txt", "text/plain", 3_000_000),
  fixture("11", "broken.png", "image/png", 1_000),
  fixture("12", "landing.html", "text/html", 4_000),
  fixture("13", "latin1.htm", "text/html", 300),
  fixture("14", "huge.html", "text/html", 2_600_000),
  fixture("15", "big-source.html", "text/html", 1_900_000),
];

export function ViewerPreview({ view, file }: { view: string; file: string }) {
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
  const one = FIXTURES.find((f) => f.filename === file) ?? FIXTURES[0]!;
  return (
    <QueryClientProvider client={qc}>
      <WorkspaceProvider>
        <TooltipProvider>
          <div className="mx-auto max-w-5xl p-6">
            {view === "page" ? (
              <>
                <h1 className="mb-3 truncate text-16 font-semibold">{one.filename}</h1>
                <FileViewer a={one} />
              </>
            ) : (
              <div className="max-w-lg">
                <Attachments items={FIXTURES.filter((f) => view === "chat-docs" ? !f.mime.startsWith("image/") : true)} />
              </div>
            )}
          </div>
        </TooltipProvider>
        <Toaster />
      </WorkspaceProvider>
    </QueryClientProvider>
  );
}
