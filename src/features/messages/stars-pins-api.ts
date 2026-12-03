"use client";

import { infiniteQueryOptions, queryOptions, useInfiniteQuery, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { api, ApiRequestError, errorMessage } from "@/lib/api/client";
import { chatKeys, qk } from "@/lib/api/keys";
import { STALE } from "@/lib/cache/stale";
import type { Message, StarredMessage, UserSummary } from "@/lib/api/types";
import { toast } from "@/ui/toaster";
import { upsertMessage } from "./cache";
import { MAX_PINNED_MESSAGES } from "./contract";
import { keepReactions, type Reaction } from "./reactions";
import { dropStarred, keepStar, mapMessageInPages, pinnedListWith, PIN_MESSAGES_MESSAGE, withMessagePinned, withStarred } from "./stars-pins";

type StarredPage = { items: StarredMessage[]; next_cursor: string | null };
type MessagePages = { pages: { items: Message[] }[]; pageParams: unknown[] };

function patchMessage(qc: QueryClient, conversationId: string, id: string, fn: (m: Message) => Message) {
  qc.setQueryData<MessagePages>(chatKeys.messages(conversationId), (data) =>
    data ? { ...data, pages: mapMessageInPages(data.pages, id, fn) } : data,
  );
}

/* ---------- Pinned messages (shared per conversation) ---------- */

export const pinnedMessagesOptions = (conversationId: string, enabled = true) =>
  queryOptions({
    queryKey: chatKeys.pinnedMessages(conversationId),
    queryFn: ({ signal }) => api<Message[]>(`/v1/conversations/${conversationId}/pinned-messages`, { signal }),
    enabled,
    staleTime: STALE.REALTIME,
    refetchOnWindowFocus: false,
  });

export function usePinnedMessages(conversationId: string, enabled = true) {
  return useQuery(pinnedMessagesOptions(conversationId, enabled));
}

/**
 * PUT /v1/messages/{id}/pin. Optimistic on the message and the pinned list; rolled back on failure.
 * A 422 means the conversation already has 10 pinned: the toast says so.
 */
export function usePinMessage(me?: UserSummary | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ message, pinned }: { message: Message; pinned: boolean }) =>
      api<void>(`/v1/messages/${message.id}/pin`, { method: "PUT", body: { pinned } }),
    onMutate: async ({ message, pinned }) => {
      const cid = message.conversation_id;
      await qc.cancelQueries({ queryKey: chatKeys.pinnedMessages(cid) });
      const before = { pinnedAt: message.pinned_at, list: qc.getQueryData<Message[]>(chatKeys.pinnedMessages(cid)) };
      const next = withMessagePinned(message, pinned ? new Date().toISOString() : null, me ?? null);
      patchMessage(qc, cid, message.id, () => ({ ...message, ...next }));
      qc.setQueryData<Message[]>(chatKeys.pinnedMessages(cid), (list) => (list ? pinnedListWith(list, next, pinned) : list));
      return { cid, before, message };
    },
    onError: (e, { pinned }, ctx) => {
      if (ctx) {
        patchMessage(qc, ctx.cid, ctx.message.id, (m) => ({ ...m, pinned_at: ctx.before.pinnedAt }));
        qc.setQueryData(chatKeys.pinnedMessages(ctx.cid), ctx.before.list);
      }
      if (e instanceof ApiRequestError && e.status === 422) toast.error(PIN_MESSAGES_MESSAGE(MAX_PINNED_MESSAGES));
      else toast.error(pinned ? "Couldn't pin the message" : "Couldn't unpin the message", { description: errorMessage(e) });
    },
    onSettled: (_d, _e, v) => void qc.invalidateQueries({ queryKey: chatKeys.pinnedMessages(v.message.conversation_id) }),
  });
}

/* ---------- Starred messages (private to the caller) ---------- */

export const STARRED_PAGE = 30;

export const starredOptions = (ws: string | undefined) =>
  infiniteQueryOptions({
    queryKey: qk.workspace(ws ?? "").starred(),
    queryFn: ({ signal, pageParam }) =>
      api<StarredPage>(`/v1/workspaces/${ws}/starred-messages`, { signal, query: { limit: STARRED_PAGE, cursor: pageParam } }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: Boolean(ws),
    staleTime: STALE.LIVE,
  });

export function useStarredMessages(ws: string | undefined) {
  return useInfiniteQuery(starredOptions(ws));
}

/** PUT /v1/messages/{id}/star. Optimistic; unstarring also drops the row from the Starred page at once. */
export function useStarMessage(ws: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ message, starred }: { message: Message; starred: boolean }) =>
      api<void>(`/v1/messages/${message.id}/star`, { method: "PUT", body: { starred } }),
    onMutate: async ({ message, starred }) => {
      const cid = message.conversation_id;
      const key = qk.workspace(ws ?? "").starred();
      await qc.cancelQueries({ queryKey: key });
      const prevStarred = qc.getQueryData<{ pages: StarredPage[]; pageParams: unknown[] }>(key);
      patchMessage(qc, cid, message.id, (m) => withStarred(m, starred));
      if (!starred) {
        qc.setQueryData<{ pages: StarredPage[]; pageParams: unknown[] }>(key, (d) => (d ? { ...d, pages: dropStarred(d.pages, message.id) } : d));
      }
      return { cid, prevStarred, message };
    },
    onError: (e, { starred }, ctx) => {
      if (ctx) {
        patchMessage(qc, ctx.cid, ctx.message.id, (m) => withStarred(m, !starred));
        if (ctx.prevStarred) qc.setQueryData(qk.workspace(ws ?? "").starred(), ctx.prevStarred);
      }
      toast.error(starred ? "Couldn't star the message" : "Couldn't remove the star", { description: errorMessage(e) });
    },
    onSettled: (_d, _e, v) => {
      // A new star has to appear on the Starred page (it needs the conversation, which only the server joins).
      if (v.starred) void qc.invalidateQueries({ queryKey: qk.workspace(ws ?? "").starred() });
    },
  });
}

/* ---------- Realtime ---------- */

/** A message event arrived: keep the caller's own star, and refresh pinned and starred. */
export function applyMessageUpdate(qc: QueryClient, m: Message) {
  const data = qc.getQueryData<MessagePages>(chatKeys.messages(m.conversation_id));
  const known = data?.pages.flatMap((p) => p.items).find((x) => x.id === m.id);
  // The event never carries our own star, and may lack reactions on an older server: keep what we knew.
  const merged = keepStar(m as Message & { starred?: boolean }, known as (Message & { starred?: boolean }) | undefined);
  upsertMessage(qc, keepReactions(merged as Message & { reactions?: Reaction[] }, known as (Message & { reactions?: Reaction[] }) | undefined));
  refreshPinsAndStars(qc, m.conversation_id);
}

/** Pinned list of one conversation and the Starred page, refetched (a pin, an edit or a delete changed them). */
export function refreshPinsAndStars(qc: QueryClient, conversationId: string) {
  void qc.invalidateQueries({ queryKey: chatKeys.pinnedMessages(conversationId) });
  void qc.invalidateQueries({ predicate: (q) => q.queryKey[0] === "ws" && q.queryKey[2] === "starred" });
}
