/* File sharing: pure helpers for the Share dialog, public links and the attach picker. Unit tested. */

import type { FileSharing, FileVisibility, SetFileSharing } from "../api/types.ts";

export const VISIBILITIES: { value: FileVisibility; label: string; hint: string }[] = [
  { value: "private", label: "Only me", hint: "Only you and people who can already see where the file lives." },
  { value: "people", label: "Specific people", hint: "Pick the teammates who can open it." },
  { value: "workspace", label: "Everyone in the workspace", hint: "Every member can find and open it." },
];

export const MAX_SHARED_PEOPLE = 100;

export function visibilityLabel(v: FileVisibility): string {
  return VISIBILITIES.find((x) => x.value === v)?.label ?? "Only me";
}

export type SharePerson = { userId: string; viewOnly: boolean };
export type ShareDraft = { visibility: FileVisibility; people: SharePerson[]; publicLink: boolean };

/** What a new recording starts with: nobody but you, no public link. */
export const PRIVATE_DRAFT: ShareDraft = { visibility: "private", people: [], publicLink: false };

/** True when the draft is the default, so a new file needs no sharing call at all. */
export function isPrivateDraft(d: ShareDraft): boolean {
  return d.visibility === "private" && !d.publicLink;
}

/** Why a draft can't be applied yet, or null when it is fine. */
export function draftProblem(d: ShareDraft): string | null {
  if (d.visibility === "people" && d.people.length === 0) return "Pick at least one person, or choose Only me.";
  return null;
}

/** One plain sentence for what a draft means, for helper text. */
export function draftSummary(d: ShareDraft): string {
  const who =
    d.visibility === "workspace"
      ? "Everyone in the workspace can watch it."
      : d.visibility === "people"
        ? d.people.length === 0
          ? "Only you can see it until you pick people."
          : `You and ${d.people.length} ${d.people.length === 1 ? "person" : "people"} you picked can watch it.`
        : "Only you can see it.";
  return d.publicLink ? `${who} Anyone with the link can watch it too, no account needed.` : who;
}

export function draftFromSharing(s: FileSharing): ShareDraft {
  return {
    visibility: s.visibility,
    people: s.people.map((p) => ({ userId: p.user.id, viewOnly: p.view_only })),
    publicLink: s.public_link !== null,
  };
}

/** Body for PUT /sharing. `people` is only sent for "Specific people". */
export function buildSharingBody(d: ShareDraft, rotate = false): SetFileSharing {
  const body: SetFileSharing = { visibility: d.visibility, public_link: d.publicLink };
  if (d.visibility === "people") body.people = d.people.map((p) => ({ user_id: p.userId, view_only: p.viewOnly }));
  if (rotate && d.publicLink) body.rotate_public_link = true;
  return body;
}

export function togglePerson(people: SharePerson[], userId: string): SharePerson[] {
  if (people.some((p) => p.userId === userId)) return people.filter((p) => p.userId !== userId);
  if (people.length >= MAX_SHARED_PEOPLE) return people;
  return [...people, { userId, viewOnly: false }];
}

export function setViewOnly(people: SharePerson[], userId: string, viewOnly: boolean): SharePerson[] {
  return people.map((p) => (p.userId === userId ? { ...p, viewOnly } : p));
}

/** Whether the draft differs from what the server holds. */
export function isDirty(draft: ShareDraft, saved: FileSharing): boolean {
  const a = buildSharingBody(draft);
  const b = buildSharingBody(draftFromSharing(saved));
  const norm = (x: typeof a) => JSON.stringify({ ...x, people: [...(x.people ?? [])].sort((p, q) => p.user_id.localeCompare(q.user_id)) });
  return norm(a) !== norm(b);
}

/** The address anyone can open without signing in. */
export function publicLinkUrl(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, "")}/p/files/${encodeURIComponent(token)}`;
}

/** Tokens are 43 url-safe characters; anything else is not worth a request. */
export function isPlausibleToken(token: string): boolean {
  return /^[A-Za-z0-9_-]{16,128}$/.test(token);
}

export type PublicKind = "image" | "video" | "audio" | "pdf" | "other";

export function publicKind(mime: string): PublicKind {
  if (mime.startsWith("image/") && mime !== "image/svg+xml") return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  if (mime === "application/pdf") return "pdf";
  return "other";
}

/** Whether a file can be copied into a chat or task by the caller. */
export function canAttach(f: { view_only: boolean }): boolean {
  return !f.view_only;
}
