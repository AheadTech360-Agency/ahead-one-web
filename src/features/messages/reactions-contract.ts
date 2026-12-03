/*
 * DELETE AFTER SYNC. The API's reactions contract (branch `reactions`), until its bindings are generated.
 * When ahead-one-api/bindings has ReactionSummary.ts: run `npm run sync-types`, import `ReactionSummary`
 * from "@/lib/api/types", add `reactions` to what `reactionsOf` reads (Message has it), and delete this file.
 *
 * PUT /v1/messages/{id}/reaction  body { emoji, reacted }  ->  204, idempotent.
 * Message.reactions: ReactionSummary[] ordered by first reaction. No per-viewer flag: "reacted by me" is
 * `user_ids.includes(myId)`. 422 when over a cap, for an invalid emoji, or for a deleted message.
 * Realtime: `message.updated` carries the message with fresh reactions.
 */
import type { Message } from "@/lib/api/types";

export type ReactionSummary = { emoji: string; user_ids: string[] };
export type ReactionBody = { emoji: string; reacted: boolean };
export type MessageReactions = { reactions?: ReactionSummary[] };

const NONE: ReactionSummary[] = [];
export const reactionsOf = (m: Message): ReactionSummary[] => (m as Message & MessageReactions).reactions ?? NONE;
export const withReactions = (m: Message, reactions: ReactionSummary[]): Message => ({ ...m, reactions }) as Message;
