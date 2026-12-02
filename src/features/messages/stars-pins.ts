/*
 * Pure logic for starred and pinned messages and the pinned-chat cap (no React, no "@/" imports,
 * so node:test can run it).
 */

type Msg = { id: string; starred?: boolean; pinned_at?: string | null; pinned_by?: unknown };
type Page<M> = { items: M[] };

export const PIN_CHATS_MESSAGE = (max: number) => `You can pin up to ${max} chats`;
export const PIN_MESSAGES_MESSAGE = (max: number) => `You can pin up to ${max} messages in a conversation`;

/** Apply `fn` to one message wherever it sits in the loaded pages. Same pages object when it is not there. */
export function mapMessageInPages<M extends { id: string }, P extends Page<M>>(pages: P[], id: string, fn: (m: M) => M): P[] {
  let hit = false;
  const next = pages.map((p) => ({
    ...p,
    items: p.items.map((m) => {
      if (m.id !== id) return m;
      hit = true;
      return fn(m);
    }),
  }));
  return hit ? next : pages;
}

export const withStarred = <M extends Msg>(m: M, starred: boolean): M => ({ ...m, starred });

export const withMessagePinned = <M extends Msg>(m: M, pinnedAt: string | null, pinnedBy: unknown = null): M => ({
  ...m,
  pinned_at: pinnedAt,
  pinned_by: pinnedAt ? pinnedBy : null,
});

/** Pinned messages, most recently pinned first (ties keep their order). */
export function sortPinned<M extends Msg>(list: readonly M[]): M[] {
  return list
    .filter((m) => Boolean(m.pinned_at))
    .sort((a, b) => ((b.pinned_at as string) > (a.pinned_at as string) ? 1 : (b.pinned_at as string) < (a.pinned_at as string) ? -1 : 0));
}

/** The list after one message is pinned (added, newest first) or unpinned (removed). */
export function pinnedListWith<M extends Msg>(list: readonly M[], m: M, pinned: boolean): M[] {
  const rest = list.filter((x) => x.id !== m.id);
  return pinned ? sortPinned([...rest, m]) : rest;
}

/** A message updated over the socket never carries the caller's own star: keep what we knew. */
export function keepStar<M extends Msg>(incoming: M, known: M | undefined): M {
  if (!known || known.starred === undefined) return incoming;
  return { ...incoming, starred: known.starred };
}

/** True when pinning one more conversation would go past `max` (an already pinned one is fine). */
export function pinWouldExceed(list: readonly { id: string; pinned_at?: string | null }[], id: string, max: number): boolean {
  const pinnedNow = list.filter((c) => Boolean(c.pinned_at));
  if (pinnedNow.some((c) => c.id === id)) return false;
  return pinnedNow.length >= max;
}

/** Remove a message from starred pages (unstar). */
export function dropStarred<I extends { message: { id: string } }, P extends Page<I>>(pages: P[], messageId: string): P[] {
  return pages.map((p) => ({ ...p, items: p.items.filter((i) => i.message.id !== messageId) }));
}

/** A short line for a message in a list: its text, else the first attachment, else a placeholder. */
export function snippet(body: string, attachmentNames: readonly string[], max = 140): string {
  const t = body.replace(/<@[0-9a-f-]{36}>/gi, "@someone").replace(/\s+/g, " ").trim();
  if (t) return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
  if (attachmentNames.length === 1) return `Attachment: ${attachmentNames[0]}`;
  if (attachmentNames.length > 1) return `${attachmentNames.length} attachments`;
  return "Message";
}
