import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ArchivedView } from "@/features/archive/archived-view";
import { FilesScreen } from "@/features/files/files-screen";
import { SpacesTree } from "@/components/shell/spaces-tree";
import { WorkspaceSettings } from "../../(app)/settings/workspace/workspace-settings";
import { EditsProviders } from "./providers";

export const metadata: Metadata = { title: "Edits preview" };

/** Development-only preview: ?view=files|archived|workspace|tree&role=owner|admin|member. 404 in production builds. */
export default async function DevEditsPage({ searchParams }: { searchParams: Promise<{ view?: string; role?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const q = await searchParams;
  const view = q.view ?? "files";
  return (
    <EditsProviders role={q.role ?? "owner"}>
      <Suspense fallback={null}>
        <div className="mx-auto max-w-4xl p-6">
          {view === "archived" ? <ArchivedView /> : view === "workspace" ? <WorkspaceSettings /> : view === "tree" ? <div className="w-64"><SpacesTree /></div> : <FilesScreen />}
        </div>
      </Suspense>
    </EditsProviders>
  );
}
