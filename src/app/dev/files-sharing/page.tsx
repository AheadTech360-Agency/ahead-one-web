import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FilesSharingPreview } from "./preview";

export const metadata: Metadata = { title: "Files sharing preview" };

/** Development-only preview: ?view=files|share|composer|task. Data comes from intercepted API calls. 404 in production builds. */
export default async function DevFilesSharingPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const q = await searchParams;
  return <FilesSharingPreview view={q.view ?? "files"} />;
}
