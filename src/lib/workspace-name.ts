export const WORKSPACE_NAME_MAX = 80;

export type WorkspaceNameCheck = { ok: true; name: string } | { ok: false; reason: string };

export function checkWorkspaceName(raw: string): WorkspaceNameCheck {
  const name = raw.trim();
  if (!name) return { ok: false, reason: "Enter a name." };
  if ([...name].length > WORKSPACE_NAME_MAX) return { ok: false, reason: `Use ${WORKSPACE_NAME_MAX} characters or fewer.` };
  return { ok: true, name };
}
