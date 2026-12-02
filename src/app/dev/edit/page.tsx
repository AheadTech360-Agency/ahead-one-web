import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EditPreview } from "./preview";

export const metadata: Metadata = { title: "Edit preview" };

/** Development-only preview of subtask rename and delete and the move-task dialog. 404 in production builds. */
export default function DevEditPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <EditPreview />;
}
