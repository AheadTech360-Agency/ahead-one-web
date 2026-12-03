import type { Metadata } from "next";
import { ArchivedView } from "@/features/archive/archived-view";

export const metadata: Metadata = { title: "Archived" };

export default function ArchivedPage() {
  return <ArchivedView />;
}
