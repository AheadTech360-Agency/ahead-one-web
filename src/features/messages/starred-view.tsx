"use client";

import { CircleAlert, Hash, Paperclip, RotateCw, Star } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef } from "react";
import type { StarredMessage } from "@/lib/api/types";
import { PageBody, PageHeader } from "@/components/page";
import { errorMessage } from "@/lib/api/client";
import { useWorkspace } from "@/lib/workspace";
import { Avatar } from "@/ui/avatar";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { IconButton } from "@/ui/icon-button";
import { Skeleton } from "@/ui/skeleton";
import { Spinner } from "@/ui/spinner";
import { displayName, listStamp, plainBody, type People } from "./format";
import { useStarMessage, useStarredMessages } from "./stars-pins-api";
import { snippet } from "./stars-pins";
import { usePeople } from "./use-people";

const where = (s: StarredMessage) =>
  s.conversation.kind === "dm" ? displayName(s.conversation.partner) : (s.conversation.name ?? "channel");

function Row({ s, people, onOpen, onUnstar }: { s: StarredMessage; people: People; onOpen: () => void; onUnstar: () => void }) {
  const m = s.message;
  const text = snippet(plainBody(m.body, people), m.attachments.map((a) => a.filename), 280);
  return (
    <li className="group/star relative border-b border-border-subtle last:border-b-0">
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open the message from ${displayName(m.author)} in ${where(s)}`}
        className="flex w-full items-start gap-3 px-3 py-3 pr-12 text-left hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring"
      >
        {m.author ? <Avatar user={m.author} size="md" decorative className="mt-0.5" /> : <span className="mt-0.5 size-8 shrink-0 rounded-full bg-active" aria-hidden />}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 text-11 font-medium text-fg-muted">
            {s.conversation.kind === "dm" ? null : <Hash className="size-3" aria-hidden />}
            <span className="truncate">{s.conversation.kind === "dm" ? `Direct message with ${where(s)}` : where(s)}</span>
          </span>
          <span className="mt-0.5 flex items-baseline gap-2">
            <span className="truncate text-14 font-semibold text-fg">{displayName(m.author)}</span>
            <time dateTime={m.created_at} className="shrink-0 text-11 text-fg-faint tabular">
              {listStamp(m.created_at)}
            </time>
          </span>
          <span className="mt-0.5 line-clamp-3 flex items-start gap-1.5 text-13 text-fg-muted">
            {!m.body && m.attachments.length > 0 && <Paperclip className="mt-0.5 size-3.5 shrink-0" aria-hidden />}
            <span className="min-w-0">{m.deleted ? "This message was deleted." : text}</span>
          </span>
        </span>
      </button>
      <IconButton label="Remove star" size="sm" className="absolute right-2 top-3" onClick={onUnstar}>
        <Star className="fill-warning !text-warning" aria-hidden />
      </IconButton>
    </li>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col" role="status" aria-label="Loading starred messages">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex gap-3 px-3 py-3" aria-hidden>
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="flex flex-1 flex-col gap-2 pt-1">
            <Skeleton className="h-2.5 w-24" />
            <Skeleton className="h-3" style={{ width: `${50 + ((i * 13) % 40)}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Your starred messages (private bookmarks), newest star first. A click opens the message in its conversation. */
export function StarredView() {
  const { workspaceId } = useWorkspace();
  const q = useStarredMessages(workspaceId);
  const unstar = useStarMessage(workspaceId);
  const router = useRouter();
  const items = useMemo(() => q.data?.pages.flatMap((p) => p.items) ?? [], [q.data]);
  const people = usePeople(items.map((i) => i.message.author));
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting) && q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage();
      },
      { rootMargin: "400px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [q]);

  return (
    <PageBody width="narrow">
      <PageHeader title="Starred" description="Messages you saved. Only you can see this list." />
      <div className="mt-5">
        {q.isPending || !workspaceId ? (
          <ListSkeleton />
        ) : q.isError && !q.data ? (
          <EmptyState
            compact
            icon={CircleAlert}
            tone="danger"
            title="Couldn't load starred messages"
            description={errorMessage(q.error)}
            action={
              <Button size="sm" onClick={() => void q.refetch()}>
                <RotateCw aria-hidden /> Try again
              </Button>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            compact
            icon={Star}
            title="No starred messages yet"
            description="Star a message from its menu to find it here later."
          />
        ) : (
          <>
            <ul aria-label="Starred messages" className="rounded-md border border-border-subtle">
              {items.map((s) => (
                <Row
                  key={s.message.id}
                  s={s}
                  people={people}
                  onOpen={() => router.push(`/messages/${s.conversation.id}?message=${s.message.id}`)}
                  onUnstar={() => unstar.mutate({ message: s.message, starred: false })}
                />
              ))}
            </ul>
            <div ref={sentinel} className="flex justify-center py-4">
              {q.isFetchingNextPage ? (
                <Spinner />
              ) : q.hasNextPage ? (
                <Button size="sm" variant="ghost" onClick={() => void q.fetchNextPage()}>
                  Load more
                </Button>
              ) : null}
            </div>
          </>
        )}
      </div>
    </PageBody>
  );
}
