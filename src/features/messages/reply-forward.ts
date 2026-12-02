/*
 * Pure logic for replies, selection/forwarding and pinned conversations (no React, no "@/" imports,
 * so node:test can run it).
 */
import type { ReplyPreview } from "./contract.ts";

const PREVIEW_MAX = 200;

type MsgLike = {
  id: string;
  body: string;
  deleted?: boolean;
  author: ReplyPreview["author"];
  attachments: { filename: string }[];
};

/** The quote shown on a pending message and in the reply bar: the same shape the server returns. */
export function replyPreviewOf(m: MsgLike): ReplyPreview {
  return {
    id: m.id,
    author: m.author,
    body: m.deleted ? "" : m.body.slice(0, PREVIEW_MAX),
    deleted: Boolean(m.deleted),
    attachment_name: m.deleted ? null : (m.attachments[0]?.filename ?? null),
  };
}

export type QuoteContent = { kind: "deleted" } | { kind: "text"; text: string } | { kind: "attachment"; name: string } | { kind: "empty" };

/** What the quote block says under the author: text first, else the file name, else a deleted note. */
export function quoteContent(r: Pick<ReplyPreview, "body" | "deleted" | "attachment_name">, plain: (body: string) => string = (b) => b): QuoteContent {
  if (r.deleted) return { kind: "deleted" };
  const text = plain(r.body).replace(/\s+/g, " ").trim();
  if (text) return { kind: "text", text };
  if (r.attachment_name) return { kind: "attachment", name: r.attachment_name };
  return { kind: "empty" };
}

/** Add or remove one id from a selection. Adding past `max` is refused and reported. */
export function toggleSelected(selected: readonly string[], id: string, max: number): { next: string[]; limit: boolean } {
  if (selected.includes(id)) return { next: selected.filter((x) => x !== id), limit: false };
  if (selected.length >= max) return { next: [...selected], limit: true };
  return { next: [...selected, id], limit: false };
}

/** Selected ids in conversation order (oldest first), so forwarded messages keep their order. */
export function inListOrder(selected: readonly string[], orderedIds: readonly string[]): string[] {
  const set = new Set(selected);
  return orderedIds.filter((id) => set.has(id));
}

/** Add or remove a destination, capped at `max`. */
export function toggleTarget(selected: readonly string[], id: string, max: number): { next: string[]; limit: boolean } {
  return toggleSelected(selected, id, max);
}

/** Case-insensitive match of the name (and any extra text) against the search term. */
export function matchesTerm(term: string, ...haystack: (string | null | undefined)[]): boolean {
  const t = term.trim().toLowerCase();
  if (!t) return true;
  return haystack.some((h) => (h ?? "").toLowerCase().includes(t));
}

const pinOf = (c: object): string | null => (c as { pinned_at?: string | null }).pinned_at ?? null;

/** Pinned conversations, most recently pinned first. Order of the rest is kept. */
export function splitPinned<C extends object>(list: readonly C[]): { pinned: C[]; rest: C[] } {
  const pinned = list.filter((c) => pinOf(c) !== null);
  const rest = list.filter((c) => pinOf(c) === null);
  pinned.sort((a, b) => ((pinOf(b) as string) > (pinOf(a) as string) ? 1 : (pinOf(b) as string) < (pinOf(a) as string) ? -1 : 0));
  return { pinned, rest };
}

/** The same list in display order: pinned group first, then the rest. */
export function pinnedFirst<C extends object>(list: readonly C[]): C[] {
  const { pinned, rest } = splitPinned(list);
  return [...pinned, ...rest];
}

export function withPinned<C extends object>(c: C, pinnedAt: string | null): C {
  return { ...c, pinned_at: pinnedAt };
}
