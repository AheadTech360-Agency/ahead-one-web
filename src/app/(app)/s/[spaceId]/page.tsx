import type { Metadata } from "next";
import { Suspense } from "react";
import { ListPageSkeleton } from "@/components/skeletons";
import { SpaceScreen } from "@/features/tasks/screens/space-screen";

export const metadata: Metadata = { title: "Client" };

export default function SpacePage() {
  return (
    <Suspense fallback={<ListPageSkeleton label="Loading client" />}>
      <SpaceScreen />
    </Suspense>
  );
}
