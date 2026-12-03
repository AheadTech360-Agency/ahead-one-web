import type { Metadata } from "next";
import { Suspense } from "react";
import { PublicFileView } from "@/features/files/public-file";
import { Skeleton } from "@/ui/skeleton";

/* A shared file, open to anyone with the link. Outside the (app) shell: no sign-in, no workspace data. */
export const metadata: Metadata = {
  title: "Shared file",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

async function PublicFileLoader({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <PublicFileView token={token} />;
}

export default function PublicFilePage({ params }: { params: Promise<{ token: string }> }) {
  return (
    <div className="flex min-h-dvh flex-col bg-bg">
      <Suspense fallback={<Skeleton className="m-6 h-64 w-full max-w-3xl" />}>
        <PublicFileLoader params={params} />
      </Suspense>
    </div>
  );
}
