/*
 * PUT /v1/messages/{id}/reaction  body { emoji, reacted }  ->  204, idempotent.
 * Message.reactions: ReactionSummary[] ordered by first reaction. No per-viewer flag: "reacted by me" is
 * `user_ids.includes(myId)`. 422 when over a cap, for an invalid emoji, or for a deleted message.
 * Realtime: `message.updated` carries the message with fresh reactions.
 */
import type { Message, ReactionSummary } from "@/lib/api/types";

export type { ReactionSummary };
export type ReactionBody = { emoji: string; reacted: boolean };

const NONE: ReactionSummary[] = [];
export const reactionsOf = (m: Message): ReactionSummary[] => m.reactions ?? NONE;
export const withReactions = (m: Message, reactions: ReactionSummary[]): Message => ({ ...m, reactions });
