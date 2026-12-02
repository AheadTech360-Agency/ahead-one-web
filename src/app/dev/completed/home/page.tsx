import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CompletedPreview } from "../preview";

export const metadata: Metadata = { title: "Completed preview" };

/** Development-only preview of the Completed tab and the Home figure on fixture data. 404 in production builds. */
export default function DevCompletedPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <CompletedPreview view="home" />;
}
