import { notFound } from "next/navigation";
import { ProjectSettingsScreen } from "@/features/tasks/screens/project-settings-screen";
import { EditsProviders } from "../../../providers";

export default async function DevEditsProjectSettingsPage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const q = await searchParams;
  return (
    <EditsProviders role={q.role ?? "owner"}>
      <ProjectSettingsScreen />
    </EditsProviders>
  );
}
