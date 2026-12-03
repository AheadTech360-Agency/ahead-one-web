/* Helpers and limits for replies, forwards and pins. The field types come from the generated API types. */
import type { Conversation, Message, ReplyPreview, UserSummary } from "@/lib/api/types";

export type { ReplyPreview };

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
/** Most chats one person can keep pinned in a workspace (the API answers 422 beyond it). */
export const MAX_PINNED = 5;
/** Most messages that can be pinned in one conversation (the API answers 422 beyond it). */
export const MAX_PINNED_MESSAGES = 10;

export const replyOf = (m: Message): ReplyPreview | null => (m as Message & MessageExtras).reply_to ?? null;
export const isForwarded = (m: Message): boolean => (m as Message & MessageExtras).forwarded === true;
export const forwardedFrom = (m: Message): UserSummary | null => (m as Message & MessageExtras).forwarded_from ?? null;
export const pinnedAtOf = (c: Conversation): string | null => (c as Conversation & ConversationExtras).pinned_at ?? null;
