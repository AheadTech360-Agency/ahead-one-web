import type { Metadata } from "next";
import { Suspense } from "react";
import { DetailSkeleton } from "@/components/skeletons";
import { FilePage } from "@/features/files/file-page";

export const metadata: Metadata = { title: "File" };

export default function FileDetailPage() {
  return (
    <Suspense fallback={<DetailSkeleton label="Loading file" />}>
      <FilePage />
    </Suspense>
  );
}
