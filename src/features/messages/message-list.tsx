"use client";

import { isSameDay } from "date-fns";
import { ArrowDown, CircleAlert, Hash, Lock, Pin, RotateCw, Star, Trash2 } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { errorMessage } from "@/lib/api/client";
import { useWorkspace } from "@/lib/workspace";
import type { Conversation, Message, ReadState, UserSummary } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { Avatar } from "@/ui/avatar";
import { Button } from "@/ui/button";
import { ConfirmDialog } from "@/ui/dialog";
import { ContextMenu, ContextMenuTrigger } from "@/ui/menu";
import { Skeleton } from "@/ui/skeleton";
import { Spinner } from "@/ui/spinner";
import { toast } from "@/ui/toaster";
import { Tooltip } from "@/ui/tooltip";
import { useDeleteMessage, useEditMessage, useMessages, useSendMessage } from "./api";
import { newer } from "./cache";
import { Composer } from "./composer";
import { DmTicks, SeenBy } from "./receipt-marks";
import { dmReceipt, latestOwn, readerIds } from "./receipts";
import {
  continues,
  conversationName,
  dayLabel,
  decodeMentions,
  displayName,
  dmPartner,
  plainBody,
  timeLabel,
  type People,
} from "./format";
import { Attachments, MessageText } from "./message-body";
import { forwardedFrom, isForwarded, replyOf } from "./contract";
import { ForwardDialog } from "./forward-dialog";
import { messageActions, shouldOpenMessageMenu, type MessageActionId } from "./message-actions";
import { MessageContextMenuContent, MessageToolbar } from "./message-menu";
import { EmojiPicker } from "@/features/emoji/emoji-picker";
import { ReactionChips } from "./reaction-chips";
import { reactionsOf } from "./reactions-contract";
import { useReact } from "./reactions-api";
import { ForwardedLabel, ReplyQuote } from "./reply-quote";
import { usePendingMessages, type PendingMessage } from "./stores";
import { usePinMessage, useStarMessage } from "./stars-pins-api";
import { messagePath } from "./references";

type Row =
  | { kind: "message"; m: Message; grouped: boolean }
  | { kind: "pending"; p: PendingMessage; grouped: boolean; author: UserSummary | undefined };

/* ---------- Rows ---------- */

function Gutter({ author, grouped, at }: { author: UserSummary | null | undefined; grouped: boolean; at: string }) {
  if (!grouped) {
    return author ? (
      <Avatar user={author} size="md" decorative className="mt-0.5" />
    ) : (
      <span className="mt-0.5 size-8 shrink-0 rounded-full bg-active" aria-hidden />
    );
  }
  return (
    <time
      dateTime={at}
      className="w-8 shrink-0 pt-[3px] text-right text-11 leading-4 text-fg-faint opacity-0 tabular group-hover/row:opacity-100 group-focus-within/row:opacity-100"
    >
      {timeLabel(new Date(at)).replace(/ [AP]M$/, "")}
    </time>
  );
}

function Header({ author, at, edited, meId }: { author: UserSummary | null; at: string; edited?: boolean; meId?: string }) {
  const d = new Date(at);
  return (
    <div className="flex items-baseline gap-2">
      <span className="truncate text-14 font-semibold text-fg">
        {displayName(author)}
        {author?.id === meId && <span className="sr-only"> (you)</span>}
      </span>
      <Tooltip content={d.toLocaleString()} side="top">
        <time dateTime={at} className="shrink-0 text-11 text-fg-faint tabular">
          {timeLabel(d)}
        </time>
      </Tooltip>
      {edited && <span className="text-11 text-fg-faint">(edited)</span>}
    </div>
  );
}

function MessageRow({
  m,
  fresh,
  grouped,
  meId,
  people,
  candidates,
  editing,
  onEdit,
  onEditDone,
  receipt,
  belowReceipt,
  onReply,
  onStartSelect,
  onForward,
  selecting,
  selected,
  onToggleSelect,
  flash,
  onJump,
}: {
  m: Message;
  /** Arrived while the conversation was open: fade in. */
  fresh?: boolean;
  grouped: boolean;
  meId?: string;
  people: People;
  candidates: UserSummary[];
  editing: boolean;
  onEdit: () => void;
  onEditDone: () => void;
  /** DM ticks, shown at the row's right edge for the sender's own messages. */
  receipt?: React.ReactNode;
  /** Channel "Seen by N", under the sender's latest message. */
  belowReceipt?: React.ReactNode;
  onReply: () => void;
  onStartSelect: () => void;
  onForward: () => void;
  /** Selection mode: a checkbox on each message, clicks toggle. */
  selecting: boolean;
  selected: boolean;
  onToggleSelect: () => void;
  /** Briefly highlighted after a jump from a quote. */
  flash: boolean;
  onJump: (id: string) => void;
}) {
  const reply = replyOf(m);
  const mine = Boolean(meId && m.author?.id === meId);
  const edit = useEditMessage();
  const del = useDeleteMessage();
  const { workspaceId } = useWorkspace();
  const star = useStarMessage(workspaceId);
  const pin = usePinMessage();
  const react = useReact(meId);
  const reactions = reactionsOf(m);
  const [pickerOpen, setPickerOpen] = useState(false);
  const myEmojis = useMemo(() => reactions.filter((r) => meId && r.user_ids.includes(meId)).map((r) => r.emoji), [reactions, meId]);
  const starred = m.starred;
  const pinned = m.pinned_at !== null;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const mentionsMe = Boolean(meId && m.body.includes(`<@${meId}>`));
  const decoded = useMemo(() => (editing ? decodeMentions(m.body, people) : null), [editing, m.body, people]);
  const interactive = !m.deleted && !editing && !selecting;
  // One list feeds the hover toolbar, the "..." menu and the right-click menu. Delete is author-only in the API.
  const actions = messageActions({ hasText: Boolean(m.body), mine, canDelete: mine, link: m.deleted ? null : messagePath(m.conversation_id, m.id), canPin: true, pinned, canStar: true, starred, canReact: !m.deleted });

  function run(id: MessageActionId) {
    switch (id) {
      case "react":
        return setPickerOpen(true);
      case "reply":
        return onReply();
      case "copy-text":
        return void navigator.clipboard
          .writeText(plainBody(m.body, people))
          .then(() => toast.success("Copied to clipboard"))
          .catch(() => toast.error("Couldn't copy. Select the text and copy it instead."));
      case "copy-link":
        return void navigator.clipboard
          .writeText(`${window.location.origin}${messagePath(m.conversation_id, m.id)}`)
          .then(() => toast.success("Link copied"))
          .catch(() => toast.error("Couldn't copy the link"));
      case "star":
        return star.mutate({ message: m, starred: !starred });
      case "pin":
        return pin.mutate({ message: m, pinned: !pinned });
      case "forward":
        return onForward();
      case "select":
        return onStartSelect();
      case "edit":
        return onEdit();
      case "delete":
        return setConfirmDelete(true);
      default:
        return;
    }
  }

  // Keep the browser menu for links, selected text and anything being typed into.
  function guardContextMenu(e: React.MouseEvent<HTMLElement>) {
    const t = e.target as HTMLElement;
    const sel = typeof window !== "undefined" ? window.getSelection() : null;
    const open = shouldOpenMessageMenu({
      onLink: Boolean(t.closest?.("a[href]")),
      hasSelection: Boolean(sel && !sel.isCollapsed && sel.toString().trim()),
      inEditable: Boolean(t.closest?.("input, textarea, select, [contenteditable]:not([contenteditable=false])")),
      busy: !interactive,
    });
    if (!open) e.stopPropagation();
  }

  return (
    <ContextMenu>
    <ContextMenuTrigger asChild onContextMenuCapture={guardContextMenu}>
    <div
      data-message-id={m.id}
      tabIndex={-1}
      data-selected={selecting ? selected : undefined}
      data-flash={flash || undefined}
      onClick={selecting && !m.deleted ? onToggleSelect : undefined}
      className={cn(
        "group/row relative flex gap-3 px-4 transition-colors duration-500 sm:px-5",
        grouped ? "py-0.5" : "pb-0.5 pt-2",
        fresh && "animate-in-fade",
        selecting && !m.deleted && "cursor-pointer",
        flash
          ? "bg-accent-subtle"
          : selecting && selected
            ? "bg-accent-subtle/60"
            : editing
              ? "bg-accent-subtle/50"
              : mentionsMe
                ? "bg-warning-subtle/60"
                : "hover:bg-hover focus-within:bg-hover",
      )}
    >
      {selecting && (
        <span className="mt-1 flex size-5 shrink-0 items-start pt-0.5" onClick={(e) => e.stopPropagation()}>
          {!m.deleted && (
            <input
              type="checkbox"
              checked={selected}
              onChange={onToggleSelect}
              aria-label={`Select message from ${displayName(m.author)}`}
              className="size-4 cursor-pointer accent-accent"
            />
          )}
        </span>
      )}
      <Gutter author={m.author} grouped={grouped} at={m.created_at} />
      <div className="min-w-0 flex-1">
        {!grouped && <Header author={m.author} at={m.created_at} meId={meId} />}
        {m.deleted ? (
          <p className="flex items-center gap-1.5 text-13 italic text-fg-faint">
            <Trash2 className="size-3.5" aria-hidden /> This message was deleted.
          </p>
        ) : editing && decoded ? (
          <div className="py-1">
            <Composer
              conversationId={m.conversation_id}
              candidates={candidates}
              meId={meId}
              mode="edit"
              placeholder="Edit message"
              initialText={decoded.text}
              initialMentions={decoded.mentions}
              autoFocus
              disabled={edit.isPending}
              onCancel={onEditDone}
              onSubmit={(body) => {
                if (body === m.body) return onEditDone();
                edit.mutate(
                  { id: m.id, body },
                  {
                    onSuccess: onEditDone,
                    onError: (e) => toast.error("Couldn't save your edit", { description: `${errorMessage(e)} Your text is still in the editor.` }),
                  },
                );
              }}
            />
          </div>
        ) : (
          <>
            {isForwarded(m) && <ForwardedLabel from={forwardedFrom(m)} />}
            {reply && <ReplyQuote reply={reply} people={people} onJump={onJump} />}
            {m.body && (
              <MessageText body={m.body} people={people} meId={meId} edited={Boolean(m.edited_at)} className="text-14 leading-[22px] text-fg" />
            )}
            <Attachments items={m.attachments} />
            <ReactionChips reactions={reactions} meId={meId} people={people} onToggle={(e) => react(m, e)} />
            {belowReceipt}
          </>
        )}
      </div>
      {(starred || pinned) && !m.deleted && !editing && (
        <span className="pointer-events-none absolute right-5 top-1.5 flex items-center gap-1 text-fg-faint group-hover/row:invisible">
          {pinned && <Pin className="size-3 -rotate-45" data-pinned-mark aria-label="Pinned" role="img" />}
          {starred && <Star className="size-3 fill-warning text-warning" data-starred-mark aria-label="Starred" role="img" />}
        </span>
      )}
      {receipt && !m.deleted && !editing && <span className="mt-1.5 shrink-0 self-end pb-0.5 group-hover/row:invisible">{receipt}</span>}

      {interactive && <MessageToolbar actions={actions} run={run} react={{ onReact: (e) => react(m, e), mine: myEmojis }} />}
      {interactive && (
        <EmojiPicker open={pickerOpen} onOpenChange={setPickerOpen} side="bottom" align="end" onPick={(e) => react(m, e)} onCloseFocus={(e) => e.preventDefault()}>
          <span aria-hidden className="pointer-events-none absolute right-6 top-0 size-0" />
        </EmojiPicker>
      )}
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete message"
        description="It's removed for everyone in this conversation. This can't be undone."
        confirmLabel="Delete message"
        loading={del.isPending}
        onConfirm={() =>
          del.mutate(m, {
            onSuccess: () => setConfirmDelete(false),
            onError: (e) => toast.error("Couldn't delete the message", { description: `${errorMessage(e)} Try again.` }),
          })
        }
      />
    </div>
    </ContextMenuTrigger>
    {interactive && <MessageContextMenuContent actions={actions} run={run} react={{ onReact: (e) => react(m, e), mine: myEmojis }} />}
    </ContextMenu>
  );
}

function PendingRow({
  p,
  grouped,
  author,
  people,
  meId,
  onRetry,
  onDiscard,
  onJump,
}: {
  p: PendingMessage;
  grouped: boolean;
  author: UserSummary | undefined;
  people: People;
  meId?: string;
  onRetry: () => void;
  onDiscard: () => void;
  onJump: (id: string) => void;
}) {
  const failed = p.status === "failed";
  return (
    <div className={cn("group/row flex gap-3 px-4 animate-in-fade sm:px-5", grouped ? "py-0.5" : "pb-0.5 pt-2")} aria-busy={!failed}>
      <Gutter author={author ?? null} grouped={grouped} at={p.createdAt} />
      <div className="min-w-0 flex-1">
        {!grouped && <Header author={author ?? null} at={p.createdAt} meId={meId} />}
        <div className={cn(!failed && "opacity-60")}>
          {p.replyTo && <ReplyQuote reply={p.replyTo} people={people} onJump={onJump} />}
          {p.body && <MessageText body={p.body} people={people} meId={meId} className="text-14 leading-[22px] text-fg" />}
          <Attachments items={p.attachments} />
        </div>
        {failed ? (
          <div className="mt-0.5 flex items-start gap-1.5 text-12 text-danger-text" role="alert">
            <CircleAlert className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            <span className="flex flex-wrap items-center gap-x-2">
            <span>Not sent{p.error ? `: ${p.error}` : "."}</span>
            <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 font-medium underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
              <RotateCw className="size-3" aria-hidden /> Retry
            </button>
            <button type="button" onClick={onDiscard} className="font-medium text-fg-muted underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
              Discard
            </button>
            </span>
          </div>
        ) : (
          <span className="text-11 text-fg-faint">Sending…</span>
        )}
      </div>
    </div>
  );
}

function DaySeparator({ date }: { date: Date }) {
  return (
    <div className="relative flex justify-center pb-1 pt-4" role="separator" aria-label={dayLabel(date)}>
      <span className="absolute inset-x-4 top-[calc(50%+6px)] h-px bg-border sm:inset-x-5" aria-hidden />
      <span className="relative rounded-full border border-border bg-surface px-2.5 py-0.5 text-12 font-medium text-fg-muted">
        {dayLabel(date)}
      </span>
    </div>
  );
}

function NewDivider() {
  return (
    <div className="relative my-1 flex items-center px-4 sm:px-5" role="separator" aria-label="New messages">
      <span className="h-px flex-1 bg-green" aria-hidden />
      <span className="ml-2 text-11 font-semibold text-green-text">New</span>
    </div>
  );
}

function Intro({ c, meId }: { c: Conversation; meId?: string }) {
  const partner = c.kind === "dm" ? dmPartner(c, meId) : undefined;
  return (
    <div className="px-4 pb-4 pt-10 sm:px-5">
      {partner ? (
        <Avatar user={partner} size="lg" decorative />
      ) : (
        <span className="flex size-10 items-center justify-center rounded-md bg-active text-fg-muted">
          {c.is_private ? <Lock className="size-5" aria-hidden /> : <Hash className="size-5" aria-hidden />}
        </span>
      )}
      <h2 className="mt-3 text-20 font-semibold tracking-[-0.01em] text-fg">
        {c.kind === "channel" ? `Welcome to #${c.name}` : displayName(partner)}
      </h2>
      <p className="mt-1 max-w-prose text-13 text-fg-muted">
        {c.kind === "channel"
          ? c.topic
            ? c.topic
            : `This is the start of #${c.name}. ${c.is_private ? "Only invited members can see it." : "Anyone in the workspace can join."}`
          : partner?.id === meId
            ? "Jot down notes, drafts and links for yourself."
            : `This is the start of your conversation with ${conversationName(c, meId)}.`}
      </p>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col justify-end gap-5 px-5 py-5" role="status" aria-label="Loading messages">
      {[62, 40, 78, 30, 55].map((w, i) => (
        <div key={i} className="flex gap-3" aria-hidden>
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2 pt-0.5">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-3" style={{ width: `${w}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/* ---------- List ---------- */

/**
 * The message scroller. It is a column-reverse flex box with one child, so the browser keeps
 * the view anchored to the newest message, and loading older pages above doesn't jump.
 */
export function MessageList({
  conversation,
  meId,
  me,
  people,
  candidates,
  readStates,
  editingId,
  setEditingId,
  onAtBottomChange,
  onReply,
  selecting,
  selected,
  onToggleSelect,
  onStartSelect,
}: {
  conversation: Conversation;
  meId?: string;
  me?: UserSummary;
  people: People;
  candidates: UserSummary[];
  readStates: ReadState[] | undefined;
  editingId: string | null;
  setEditingId: (id: string | null) => void;
  onAtBottomChange: (atBottom: boolean) => void;
  onReply: (m: Message) => void;
  selecting: boolean;
  selected: string[];
  onToggleSelect: (id: string) => void;
  onStartSelect: (id: string) => void;
}) {
  const q = useMessages(conversation.id);
  const pending = usePendingMessages(conversation.id);
  const send = useSendMessage(conversation.id);
  const scroller = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const [atBottom, setAtBottom] = useState(true);
  const [forwardId, setForwardId] = useState<string | null>(null);
  // Where "New" goes: the read position when this conversation opened.
  const [openedAt] = useState(() => new Date().toISOString());
  const [readAtOpen] = useState(() => (conversation.unread_count > 0 ? conversation.last_read_message_id : undefined));

  const messages = useMemo(() => (q.data ? q.data.pages.flatMap((p) => p.items).reverse() : []), [q.data]);

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    let prev: { author: UserSummary | null; created_at: string } | undefined;
    for (const m of messages) {
      const grouped = !m.deleted && continues(prev, m);
      out.push({ kind: "message", m, grouped });
      prev = m.deleted ? undefined : m;
    }
    for (const p of pending) {
      const author = me;
      const item = { author: author ?? null, created_at: p.createdAt };
      out.push({ kind: "pending", p, grouped: continues(prev, item), author });
      prev = item;
    }
    return out;
  }, [messages, pending, me]);

  const newest = messages.at(-1);

  // Jump to the original of a reply: scroll to it and flash it. Only messages already loaded can be found.
  const [flashId, setFlashId] = useState<string | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (flashTimer.current && clearTimeout(flashTimer.current)), []);
  function jumpTo(id: string) {
    const el = scroller.current?.querySelector<HTMLElement>(`[data-message-id="${id}"]`);
    if (!el) {
      toast("That message is further back. Scroll up to load older messages, then try again.");
      return;
    }
    const calm = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
    setFlashId(id);
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlashId(null), 1800);
  }

  // Deep link: /messages/<id>?message=<message id> (Starred, pinned bar, search). Older pages load until it is found.
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const target = params.get("message");
  const pagesTried = useRef(0);
  useEffect(() => {
    if (!target || !q.data || q.isFetchingNextPage) return;
    const found = scroller.current?.querySelector(`[data-message-id="${target}"]`);
    if (found) {
      jumpTo(target);
      router.replace(pathname, { scroll: false });
    } else if (q.hasNextPage && pagesTried.current < 20) {
      pagesTried.current += 1;
      void q.fetchNextPage();
    } else {
      toast("That message is no longer available.");
      router.replace(pathname, { scroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, q.data, q.isFetchingNextPage, q.hasNextPage]);

  // Day separators and the one "New" divider, worked out ahead of render.
  const decorated = useMemo(() => {
    let dividerShown = false;
    return rows.map((r, i) => {
      const at = new Date(r.kind === "message" ? r.m.created_at : r.p.createdAt);
      const prev = rows[i - 1];
      const prevAt = prev ? new Date(prev.kind === "message" ? prev.m.created_at : prev.p.createdAt) : null;
      const newDay = !prevAt || !isSameDay(prevAt, at);
      const showNew =
        !dividerShown &&
        r.kind === "message" &&
        readAtOpen !== undefined &&
        r.m.author?.id !== meId &&
        newer(r.m.id, readAtOpen);
      if (showNew) dividerShown = true;
      return { r, at, newDay, showNew };
    });
  }, [rows, readAtOpen, meId]);

  // Receipts. DM: ticks on each of your messages. Channel: who has read your latest message.
  const latestMineId = useMemo(() => latestOwn(messages, meId)?.id, [messages, meId]);
  const readers = useMemo(() => {
    if (conversation.kind !== "channel" || !latestMineId || !meId) return [];
    const byId = new Map(candidates.map((u) => [u.id, u]));
    return readerIds(latestMineId, meId, readStates).map((id) => byId.get(id)).filter((u): u is UserSummary => Boolean(u));
  }, [conversation.kind, latestMineId, meId, readStates, candidates]);

  // Infinite scroll upward.
  useEffect(() => {
    const el = top.current;
    const root = scroller.current;
    if (!el || !root) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage();
      },
      { root, rootMargin: "600px 0px 0px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [q]);

  // Sending a message always brings you back down to it.
  const pendingCount = pending.length;
  useLayoutEffect(() => {
    if (pendingCount > 0) scroller.current?.scrollTo({ top: 0 });
  }, [pendingCount]);

  // A new message while you are at the bottom keeps you at the bottom. The browser's own pinning only holds
  // when you are exactly at 0; a few pixels up it leaves the view where it was (the new message lands below
  // the fold). `following` is the position before this render: the scroll event for the layout change has not
  // fired yet when this layout effect runs, so it still holds the old value.
  const following = useRef(true);
  useLayoutEffect(() => {
    if (following.current) scroller.current?.scrollTo({ top: 0 });
  }, [newest?.id]);

  function onScroll() {
    const el = scroller.current;
    if (!el) return;
    // column-reverse: 0 at the bottom, negative as you scroll up.
    const bottom = Math.abs(el.scrollTop) < 80;
    following.current = bottom;
    if (bottom !== atBottom) {
      setAtBottom(bottom);
      onAtBottomChange(bottom);
    }
  }

  if (q.isPending) return <div className="flex min-h-0 flex-1 flex-col justify-end"><ListSkeleton /></div>;
  if (q.isError && !q.data) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
        <CircleAlert className="size-5 text-danger-text" aria-hidden />
        <div>
          <p className="text-14 font-semibold text-fg">Couldn&apos;t load messages</p>
          <p className="mt-1 text-13 text-fg-muted">{errorMessage(q.error)}</p>
        </div>
        <Button size="sm" onClick={() => q.refetch()}>
          <RotateCw aria-hidden /> Try again
        </Button>
      </div>
    );
  }

  const unreadCount = conversation.unread_count;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scroller}
        onScroll={onScroll}
        className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto overscroll-contain"
        role="log"
        aria-label={`Messages in ${conversation.kind === "channel" ? `#${conversation.name}` : conversationName(conversation, meId)}`}
        aria-live="polite"
        aria-relevant="additions"
        tabIndex={-1}
      >
        <div className="flex flex-col pb-3">
          <div ref={top} aria-hidden className="h-px" />
          {q.hasNextPage ? (
            <div className="flex h-10 items-center justify-center text-fg-faint">
              {q.isFetchingNextPage && <Spinner size={16} label="Loading older messages" />}
            </div>
          ) : (
            <Intro c={conversation} meId={meId} />
          )}
          {decorated.map(({ r, at, newDay, showNew }) => {
            const key = r.kind === "message" ? r.m.id : r.p.tempId;
            return (
              <Fragment key={key}>
                {newDay && <DaySeparator date={at} />}
                {showNew && <NewDivider />}
                {r.kind === "message" ? (
                  <MessageRow
                    m={r.m}
                    fresh={r.m.created_at > openedAt}
                    grouped={r.grouped && !newDay && !showNew}
                    meId={meId}
                    people={people}
                    candidates={candidates}
                    editing={editingId === r.m.id}
                    onEdit={() => setEditingId(r.m.id)}
                    onEditDone={() => setEditingId(null)}
                    receipt={
                      conversation.kind === "dm" && meId && r.m.author?.id === meId && !r.m.deleted ? (
                        <DmTicks state={dmReceipt(r.m.id, meId, readStates)} />
                      ) : undefined
                    }
                    belowReceipt={r.m.id === latestMineId && conversation.kind === "channel" ? <SeenBy readers={readers} /> : undefined}
                    onReply={() => onReply(r.m)}
                    onStartSelect={() => onStartSelect(r.m.id)}
                    onForward={() => setForwardId(r.m.id)}
                    selecting={selecting}
                    selected={selected.includes(r.m.id)}
                    onToggleSelect={() => onToggleSelect(r.m.id)}
                    flash={flashId === r.m.id}
                    onJump={jumpTo}
                  />
                ) : (
                  <PendingRow
                    p={r.p}
                    grouped={r.grouped && !newDay}
                    author={r.author}
                    people={people}
                    meId={meId}
                    onRetry={() => void send.retry(r.p.tempId).catch(() => undefined)}
                    onDiscard={() => send.discard(r.p.tempId)}
                    onJump={jumpTo}
                  />
                )}
              </Fragment>
            );
          })}
        </div>
      </div>
      <ForwardDialog
        open={forwardId !== null}
        onOpenChange={(o) => !o && setForwardId(null)}
        messageIds={forwardId ? [forwardId] : []}
        onForwarded={() => setForwardId(null)}
      />
      {!atBottom && (
        <button
          type="button"
          onClick={() => scroller.current?.scrollTo({ top: 0, behavior: "smooth" })}
          className="absolute bottom-3 left-1/2 inline-flex h-8 -translate-x-1/2 items-center gap-1.5 rounded-full border border-border bg-surface-raised px-3 text-12 font-medium text-fg shadow-popover hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring animate-in-pop"
        >
          <ArrowDown className="size-3.5" aria-hidden />
          {unreadCount > 0 ? `${unreadCount} new ${unreadCount === 1 ? "message" : "messages"}` : "Jump to latest"}
        </button>
      )}
    </div>
  );
}
