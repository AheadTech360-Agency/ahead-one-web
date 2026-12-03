"use client";

import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { api, ApiRequestError, errorMessage } from "@/lib/api/client";
import { chatKeys } from "@/lib/api/keys";
import type { Message } from "@/lib/api/types";
import { toast } from "@/ui/toaster";
import { mapMessageInPages } from "./stars-pins";
import { CAP_MESSAGES, capProblem, reactedByMe, toggleReaction } from "./reactions";
import { reactionsOf, withReactions, type ReactionBody } from "./reactions-contract";

type MessagePages = { pages: { items: Message[] }[]; pageParams: unknown[] };

function patchReactions(qc: QueryClient, conversationId: string, id: string, fn: (m: Message) => Message) {
  qc.setQueryData<MessagePages>(chatKeys.messages(conversationId), (data) =>
    data ? { ...data, pages: mapMessageInPages(data.pages, id, fn) } : data,
  );
}

function currentMessage(qc: QueryClient, m: Message): Message {
  const data = qc.getQueryData<MessagePages>(chatKeys.messages(m.conversation_id));
  return data?.pages.flatMap((p) => p.items).find((x) => x.id === m.id) ?? m;
}

/**
 * PUT /v1/messages/{id}/reaction with `{ emoji, reacted }` (204, idempotent). `reacted` is the opposite of
 * what the cache says now, so the call toggles. Optimistic; a failure undoes just that toggle (a 422 for a
 * cap says so in a toast). The server's `message.updated` event then brings the settled list.
 */
export function useToggleReaction(meId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ message, emoji, reacted }: { message: Message; emoji: string; reacted: boolean }) =>
      api<void>(`/v1/messages/${message.id}/reaction`, { method: "PUT", body: { emoji, reacted } satisfies ReactionBody }),
    onMutate: ({ message, emoji, reacted }) => {
      if (!meId) return;
      patchReactions(qc, message.conversation_id, message.id, (m) => withReactions(m, toggleReaction(reactionsOf(m), emoji, meId, reacted)));
    },
    onError: (e, { message, emoji, reacted }) => {
      if (meId) patchReactions(qc, message.conversation_id, message.id, (m) => withReactions(m, toggleReaction(reactionsOf(m), emoji, meId, !reacted)));
      if (e instanceof ApiRequestError && e.status === 422) {
        const cap = meId ? capProblem(reactionsOf(currentMessage(qc, message)), emoji, meId) : null;
        toast.error(cap ? CAP_MESSAGES[cap] : "Couldn't add that reaction", cap ? undefined : { description: errorMessage(e) });
      } else toast.error(reacted ? "Couldn't add your reaction" : "Couldn't remove your reaction", { description: errorMessage(e) });
    },
  });
}

/**
 * Toggle `emoji` for me on `message`: checks the caps first (no request when one is hit), then sends.
 * Reads the freshest copy from the cache so quick double taps alternate correctly.
 */
export function useReact(meId: string | undefined) {
  const qc = useQueryClient();
  const toggle = useToggleReaction(meId);
  return (message: Message, emoji: string) => {
    if (!meId || message.deleted) return;
    const list = reactionsOf(currentMessage(qc, message));
    const reacted = !reactedByMe(list, emoji, meId);
    if (reacted) {
      const cap = capProblem(list, emoji, meId);
      if (cap) return void toast.error(CAP_MESSAGES[cap]);
    }
    toggle.mutate({ message, emoji, reacted });
  };
}
