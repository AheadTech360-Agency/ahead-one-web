/*
 * Pure reaction logic (no React, no "@/" imports, so node:test runs it): toggling, the caps, and the
 * labels for chips and their tooltips. Types mirror reactions-contract.ts.
 */

export type Reaction = { emoji: string; user_ids: string[] };

/** Most distinct emoji on one message, and most reactions one person can leave on it (the API answers 422 beyond). */
export const MAX_EMOJIS = 24;
export const MAX_MINE = 12;

/** The quick row in the hover toolbar and the message menus. */
export const QUICK_REACTIONS = ["\u{1F44D}", "❤️", "\u{1F602}", "\u{1F62E}", "\u{1F622}", "\u{1F64F}"] as const;

export const CAP_MESSAGES = {
  emojis: `This message already has ${MAX_EMOJIS} different reactions.`,
  mine: `You can leave up to ${MAX_MINE} reactions on one message.`,
} as const;

export const reactedByMe = (list: readonly Reaction[], emoji: string, meId: string | undefined): boolean =>
  Boolean(meId) && list.some((r) => r.emoji === emoji && r.user_ids.includes(meId as string));

/** Add or remove `userId`'s reaction. Idempotent. Order stays by first reaction; an emoji with nobody left disappears. */
export function toggleReaction(list: readonly Reaction[], emoji: string, userId: string, reacted: boolean): Reaction[] {
  const has = list.some((r) => r.emoji === emoji);
  if (reacted) {
    if (!has) return [...list, { emoji, user_ids: [userId] }];
    return list.map((r) => (r.emoji === emoji && !r.user_ids.includes(userId) ? { ...r, user_ids: [...r.user_ids, userId] } : r));
  }
  return list.flatMap((r) => {
    if (r.emoji !== emoji) return [r];
    const ids = r.user_ids.filter((id) => id !== userId);
    return ids.length ? [{ ...r, user_ids: ids }] : [];
  });
}

/** Whether adding `emoji` for this user would break a cap (removing, or re-adding one that exists, never does). */
export function capProblem(list: readonly Reaction[], emoji: string, userId: string): "emojis" | "mine" | null {
  if (reactedByMe(list, emoji, userId)) return null;
  if (list.filter((r) => r.user_ids.includes(userId)).length >= MAX_MINE) return "mine";
  if (!list.some((r) => r.emoji === emoji) && list.length >= MAX_EMOJIS) return "emojis";
  return null;
}

/** For `message.updated`: an event without reactions (an older server) keeps what we had. */
export function keepReactions<M extends { reactions?: Reaction[] }>(incoming: M, known: M | undefined): M {
  if (incoming.reactions !== undefined || !known || known.reactions === undefined) return incoming;
  return { ...incoming, reactions: known.reactions };
}

/** "👍 3 reactions, you reacted. Press to remove" */
export function chipLabel(r: Reaction, meId: string | undefined): string {
  const n = r.user_ids.length;
  const count = `${n} ${n === 1 ? "reaction" : "reactions"}`;
  return meId && r.user_ids.includes(meId) ? `${r.emoji} ${count}, you reacted. Press to remove` : `${r.emoji} ${count}. Press to add yours`;
}

/** Tooltip text: "You, Maya and 2 others". `name` resolves an id; unknown ids count as "Someone". */
export function reactorNames(r: Reaction, meId: string | undefined, name: (id: string) => string | null | undefined, show = 8): string {
  const mine = Boolean(meId && r.user_ids.includes(meId));
  const others = r.user_ids.filter((id) => id !== meId).map((id) => name(id) || "Someone");
  const names = [...(mine ? ["You"] : []), ...others];
  if (names.length <= show) return names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : (names[0] ?? "");
  const rest = names.length - show;
  return `${names.slice(0, show).join(", ")} and ${rest} ${rest === 1 ? "other" : "others"}`;
}

export const totalReactions = (list: readonly Reaction[]): number => list.reduce((n, r) => n + r.user_ids.length, 0);
