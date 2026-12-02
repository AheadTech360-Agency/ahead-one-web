import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SpacePreview } from "./preview";

export const metadata: Metadata = { title: "Client page preview" };

/** Development-only preview of a client (space) page on fixture data. 404 in production builds. */
export default function DevSpacePage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <SpacePreview />;
}
