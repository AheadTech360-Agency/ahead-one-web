/** Client-side checks for a file or recording name. The API strips path separators and refuses blocked types, and has the last word. */
export const FILENAME_MAX = 200;

export type NameCheck = { ok: true; name: string } | { ok: false; reason: string };

export function checkFilename(raw: string, current?: string): NameCheck {
  const name = raw.trim();
  if (!name) return { ok: false, reason: "Enter a name." };
  if ([...name].length > FILENAME_MAX) return { ok: false, reason: `Use ${FILENAME_MAX} characters or fewer.` };
  if (current !== undefined && name === current) return { ok: false, reason: "That is already the name." };
  return { ok: true, name };
}

/** What a rename failure should say. `status` is the HTTP status, `message` the server's own text. */
export function renameFailure(status: number | undefined, message: string): string {
  if (status === 403) return "Only the person who uploaded it, or an admin, can rename.";
  return message;
}
