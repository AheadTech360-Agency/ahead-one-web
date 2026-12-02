import type { ProjectPermission, Role, UserSummary, Visibility } from "@/lib/api/types";

export const VISIBILITY_OPTIONS: { value: Visibility; title: string; line: string }[] = [
  { value: "workspace", title: "Everyone in the workspace", line: "Anyone who works here can find this client and its projects." },
  { value: "private", title: "Private: only people you add", line: "Only the people on the list below can find it. Owners always see everything." },
];

export const PRIVATE_WARNING =
  "People who are not on the list will lose access to this client, its projects and its tasks. Owners keep access. You can add people right after saving.";

/** Making a space private (from open) cuts people off: the dialog asks first. */
export function needsPrivateWarning(before: Visibility, after: Visibility): boolean {
  return before !== "private" && after === "private";
}

type WorkspaceMember = { user: UserSummary; role: Role };

/** People who can be added to a private space: not already on it, and not Owners (who always see every client). */
export function spaceMemberCandidates(workspace: readonly WorkspaceMember[], current: readonly { user: { id: string } }[]): UserSummary[] {
  const on = new Set(current.map((m) => m.user.id));
  return workspace.filter((m) => m.role !== "owner" && !on.has(m.user.id)).map((m) => m.user);
}

/** Guests can be given at most edit. */
export function clampPermission(role: Role | undefined, permission: ProjectPermission): ProjectPermission {
  return role === "guest" && permission === "manage" ? "edit" : permission;
}
