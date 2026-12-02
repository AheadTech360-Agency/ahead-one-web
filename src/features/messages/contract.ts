/*
 * LOCAL SHAPES for the reply, forward and pin contract. The API ships these fields before the
 * generated bindings carry them (no ReplyPreview.ts yet). After `npm run sync-types` brings the real
 * types, delete this file and read the fields straight off Message / Conversation.
 * DELETE AFTER SYNC.
 */
import type { Conversation, Message, UserSummary } from "@/lib/api/types";

/** Snapshot of the message a reply answers. `body` is the first 200 characters, empty when deleted. */
export type ReplyPreview = {
  id: string;
  author: UserSummary | null;
  body: string;
  deleted: boolean;
  attachment_name: string | null;
};

export type MessageExtras = {
  reply_to?: ReplyPreview | null;
  forwarded?: boolean;
  forwarded_from?: UserSummary | null;
};

export type ConversationExtras = {
  /** Private to the caller. */
  pinned_at?: string | null;
};

/** POST /v1/messages/forward body. 1..20 messages, 1..5 conversations. */
export type ForwardBody = { message_ids: string[]; conversation_ids: string[] };

export const MAX_FORWARD_MESSAGES = 20;
export const MAX_FORWARD_TARGETS = 5;
export const MAX_PINNED = 12;

export const replyOf = (m: Message): ReplyPreview | null => (m as Message & MessageExtras).reply_to ?? null;
export const isForwarded = (m: Message): boolean => (m as Message & MessageExtras).forwarded === true;
export const forwardedFrom = (m: Message): UserSummary | null => (m as Message & MessageExtras).forwarded_from ?? null;
export const pinnedAtOf = (c: Conversation): string | null => (c as Conversation & ConversationExtras).pinned_at ?? null;
