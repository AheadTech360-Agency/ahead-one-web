"use client";

import { CircleAlert, Pin, PinOff, RotateCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Conversation, Message } from "@/lib/api/types";
import { errorMessage } from "@/lib/api/client";
import { Avatar } from "@/ui/avatar";
import { Button } from "@/ui/button";
import { IconButton } from "@/ui/icon-button";
import { Popover, PopoverContent, PopoverTrigger } from "@/ui/popover";
import { displayName, listStamp, plainBody, type People } from "./format";
import { usePinMessage, usePinnedMessages } from "./stars-pins-api";
import { snippet, sortPinned } from "./stars-pins";

const preview = (m: Message, people: People) =>
  snippet(plainBody(m.body, people), m.attachments.map((a) => a.filename));

/**
 * The strip under the conversation header: the latest pinned message, a count, and a panel with all of
 * them (click to jump, unpin inline). Hidden while there is nothing pinned.
 */
export function PinnedBar({ c, people }: { c: Conversation; people: People }) {
  const q = usePinnedMessages(c.id, c.is_member);
  const unpin = usePinMessage();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const list = sortPinned(q.data ?? []);
  const latest = list[0];
  if (!latest) return null;
  const jump = (m: Message) => {
    setOpen(false);
    router.push(`/messages/${c.id}?message=${m.id}`);
  };

  return (
    <div className="flex h-9 shrink-0 items-center gap-1 border-b border-border-subtle bg-surface-sunken px-2 sm:px-4" data-pinned-bar>
      <button
        type="button"
        onClick={() => jump(latest)}
        aria-label={`Jump to the latest pinned message: ${preview(latest, people)}`}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-xs py-1 text-left text-13 hover:text-fg focus-visible:outline-2 focus-visible:outline-ring"
      >
        <Pin className="size-3.5 shrink-0 -rotate-45 text-fg-faint" aria-hidden />
        <span className="shrink-0 font-medium text-fg">{displayName(latest.author)}</span>
        <span className="min-w-0 truncate text-fg-muted">{preview(latest, people)}</span>
      </button>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button size="sm" variant="ghost" className="shrink-0" aria-label={`All pinned messages, ${list.length}`}>
            {list.length} pinned
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="w-[min(420px,calc(100vw-16px))] p-1">
          <PinnedList
            list={list}
            people={people}
            error={q.isError ? errorMessage(q.error) : null}
            onRetry={() => void q.refetch()}
            onJump={jump}
            onUnpin={(m) => unpin.mutate({ message: m, pinned: false })}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}

function PinnedList({
  list,
  people,
  error,
  onRetry,
  onJump,
  onUnpin,
}: {
  list: Message[];
  people: People;
  error: string | null;
  onRetry: () => void;
  onJump: (m: Message) => void;
  onUnpin: (m: Message) => void;
}) {
  return (
    <div className="flex max-h-[360px] flex-col overflow-y-auto">
      <h2 className="px-2 pb-1 pt-1.5 text-12 font-semibold text-fg-muted">Pinned messages</h2>
      {error && (
        <p className="flex items-center gap-2 px-2 py-2 text-12 text-danger-text" role="alert">
          <CircleAlert className="size-3.5 shrink-0" aria-hidden /> Couldn&apos;t refresh this list.
          <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 underline-offset-2 hover:underline">
            <RotateCw className="size-3" aria-hidden /> Retry
          </button>
        </p>
      )}
      <ul className="flex flex-col gap-px">
        {list.map((m) => (
          <li key={m.id} className="group/pin relative">
            <button
              type="button"
              onClick={() => onJump(m)}
              className="flex w-full items-start gap-2 rounded-xs px-2 py-1.5 pr-9 text-left hover:bg-hover focus-visible:outline-2 focus-visible:outline-ring"
            >
              {m.author ? <Avatar user={m.author} size="xs" decorative className="mt-0.5" /> : <span className="mt-0.5 size-5 shrink-0 rounded-full bg-active" aria-hidden />}
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className="truncate text-13 font-medium text-fg">{displayName(m.author)}</span>
                  <time dateTime={m.created_at} className="shrink-0 text-11 text-fg-faint tabular">
                    {listStamp(m.created_at)}
                  </time>
                </span>
                <span className="line-clamp-2 text-13 text-fg-muted">{preview(m, people)}</span>
              </span>
            </button>
            <IconButton
              label={`Unpin message from ${displayName(m.author)}`}
              size="sm"
              className="absolute right-1 top-1.5 size-6"
              onClick={() => onUnpin(m)}
            >
              <PinOff aria-hidden />
            </IconButton>
          </li>
        ))}
      </ul>
    </div>
  );
}
