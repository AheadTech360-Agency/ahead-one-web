/** Pure rules for the permanent-delete confirmation. */

export type DeletableKind = "space" | "project" | "list";

export const KIND_NOUN: Record<DeletableKind, string> = { space: "client", project: "project", list: "list" };
const PATH: Record<DeletableKind, string> = { space: "spaces", project: "projects", list: "lists" };

export const deletePath = (kind: DeletableKind, id: string) => `/v1/${PATH[kind]}/${id}`;

/** The button stays off until the typed text is exactly the name (surrounding spaces ignored). */
export function nameMatches(typed: string, name: string): boolean {
  const n = name.trim();
  return n.length > 0 && typed.trim() === n;
}

/** What is deleted, in the words the confirmation shows. */
export function deleteSummary(kind: DeletableKind, name: string): string {
  if (kind === "space") return `This permanently deletes the client “${name}”. It can only go once it has no projects left. Nothing can be recovered.`;
  return `This permanently deletes the ${KIND_NOUN[kind]} “${name}”, including all tasks, comments and files in it. Nothing can be recovered.`;
}

/** A clear toast message for a failed delete. `serverMessage` is the API's own text. */
export function deleteFailure(kind: DeletableKind, status: number | undefined, serverMessage: string): string {
  if (status === 403) {
    return kind === "list"
      ? "This one can't be deleted, and only an Admin or Owner can delete things. Lists in private task projects are never deleted."
      : "This one can't be deleted. Only an Admin or Owner can delete, and private task spaces and chat task projects stay.";
  }
  if (status === 409) {
    if (kind === "space") return "Delete the projects inside this client first, and make sure it is archived. Then try again.";
    return `Archive the ${KIND_NOUN[kind]} first. Only archived ones can be deleted.`;
  }
  return serverMessage;
}
