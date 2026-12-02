import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BoardPreview } from "./preview";

export const metadata: Metadata = { title: "Board preview" };

/** Development-only preview of the task board on fixture data. 404 in production builds. */
export default function DevBoardPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <BoardPreview />;
}
