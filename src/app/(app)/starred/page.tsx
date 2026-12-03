import type { Metadata } from "next";
import { StarredView } from "@/features/messages/starred-view";

export const metadata: Metadata = { title: "Starred" };

export default function StarredPage() {
  return <StarredView />;
}
