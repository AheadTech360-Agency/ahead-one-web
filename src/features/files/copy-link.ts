import { publicLinkUrl } from "@/lib/files/sharing";
import type { Attachment } from "@/lib/api/types";
import { toast } from "@/ui/toaster";

/** The address of one file's page. Only people who can see the file can open it; everyone else gets "not found". */
export function fileLink(id: string): string {
  return `${window.location.origin}/files/${id}`;
}

export async function copyFileLink(a: Pick<Attachment, "id" | "filename">) {
  try {
    await navigator.clipboard.writeText(fileLink(a.id));
    toast.success("Link copied", { description: "People who can see this file can open it with the link." });
  } catch {
    toast.error("Couldn't copy the link", { description: "Your browser blocked copying. Copy the address from the file's page instead." });
  }
}

export async function copyPublicLink(token: string) {
  try {
    await navigator.clipboard.writeText(publicLinkUrl(window.location.origin, token));
    toast.success("Public link copied", { description: "Anyone with this link can view the file, no sign-in needed." });
  } catch {
    toast.error("Couldn't copy the link", { description: "Your browser blocked copying. Try again from the Share dialog." });
  }
}
