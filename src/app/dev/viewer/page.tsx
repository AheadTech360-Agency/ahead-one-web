import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ViewerPreview } from "./preview";

export const metadata: Metadata = { title: "File viewer preview" };

/** Development-only preview of the file viewer: ?view=chat|page&file=<name>. Data comes from intercepted API calls. 404 in production builds. */
export default async function DevViewerPage({ searchParams }: { searchParams: Promise<{ view?: string; file?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const q = await searchParams;
  return <ViewerPreview view={q.view ?? "chat"} file={q.file ?? "photo-1.png"} />;
}
