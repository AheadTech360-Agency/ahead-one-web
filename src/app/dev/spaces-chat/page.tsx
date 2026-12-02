import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PreviewFromUrl } from "./preview";

export const metadata: Metadata = { title: "Spaces and chat tasks preview" };

/** Development-only preview: ?view=tree|chat|team and &tasks=1 for a chat with Tasks on. 404 in production builds. */
export default function DevSpacesChatPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense fallback={null}>
      <PreviewFromUrl />
    </Suspense>
  );
}
