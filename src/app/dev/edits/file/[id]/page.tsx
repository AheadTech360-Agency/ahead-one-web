import { notFound } from "next/navigation";
import { FilePage } from "@/features/files/file-page";
import { EditsProviders } from "../../providers";

export default async function DevEditsFilePage({ searchParams }: { searchParams: Promise<{ role?: string }> }) {
  if (process.env.NODE_ENV === "production") notFound();
  const q = await searchParams;
  return (
    <EditsProviders role={q.role ?? "owner"}>
      <FilePage />
    </EditsProviders>
  );
}
