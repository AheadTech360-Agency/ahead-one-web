import type { Metadata } from "next";
import { PublicFileView } from "@/features/files/public-file";

/* A shared file, open to anyone with the link. Outside the (app) shell: no sign-in, no workspace data. */
export const metadata: Metadata = {
  title: "Shared file",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function PublicFilePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <PublicFileView token={token} />
    </div>
  );
}
