"use client";

import { Forward, Paperclip, Trash2, X } from "lucide-react";
import type { Message, UserSummary } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { IconButton } from "@/ui/icon-button";
import type { ReplyPreview } from "./contract";
import { displayName, plainBody, type People } from "./format";
import { quoteContent, replyPreviewOf } from "./reply-forward";

function QuoteLine({ reply, people, lines = 2 }: { reply: ReplyPreview; people: People; lines?: 1 | 2 }) {
  const content = quoteContent(reply, (b) => plainBody(b, people));
  return (
    <span className={cn("min-w-0 text-12 leading-[18px] text-fg-muted break-words", lines === 1 ? "line-clamp-1" : "line-clamp-2")}>
      {content.kind === "deleted" ? (
        <span className="inline-flex items-center gap-1 italic text-fg-faint">
          <Trash2 className="size-3" aria-hidden /> Original message deleted
        </span>
      ) : content.kind === "text" ? (
        content.text
      ) : content.kind === "attachment" ? (
        <span className="inline-flex items-center gap-1">
          <Paperclip className="size-3" aria-hidden /> {content.name}
        </span>
      ) : (
        <span className="italic text-fg-faint">No text</span>
      )}
    </span>
  );
}

/** The quote above a reply's text. Click scrolls to the original when it is loaded. */
export function ReplyQuote({ reply, people, onJump }: { reply: ReplyPreview; people: People; onJump?: (id: string) => void }) {
  const name = reply.author ? displayName(reply.author) : "Former member";
  const body = (
    <>
      <span className="max-w-full truncate text-12 font-semibold text-fg">{name}</span>
      <QuoteLine reply={reply} people={people} />
    </>
  );
  const cls = "mb-1 flex max-w-[min(32rem,100%)] flex-col items-start gap-px rounded-xs border-l-2 border-accent bg-surface-sunken px-2.5 py-1 text-left";
  if (!onJump) return <div data-reply-quote className={cls}>{body}</div>;
  return (
    <button
      type="button"
      data-reply-quote
      onClick={() => onJump(reply.id)}
      aria-label={`Replying to ${name}. Go to the original message`}
      className={cn(cls, "hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring")}
    >
      {body}
    </button>
  );
}

/** Small label above a forwarded message's text. */
export function ForwardedLabel({ from }: { from: UserSummary | null }) {
  return (
    <p data-forwarded className="mb-0.5 flex items-center gap-1 text-12 italic text-fg-muted">
      <Forward className="size-3" aria-hidden />
      {from ? `Forwarded from ${displayName(from)}` : "Forwarded"}
    </p>
  );
}

/** Above the composer while a reply is being written. */
export function ReplyBar({ message, people, meId, onCancel }: { message: Message; people: People; meId?: string; onCancel: () => void }) {
  const preview = replyPreviewOf(message);
  const who = message.author?.id === meId ? "yourself" : displayName(message.author);
  return (
    <div
      data-reply-bar
      className="mb-1.5 flex items-start gap-2 rounded-md border border-border bg-surface-sunken py-1.5 pl-3 pr-1.5 animate-in-fade"
      role="group"
      aria-label={`Replying to ${who}`}
    >
      <span className="mt-0.5 w-0.5 self-stretch rounded-full bg-accent" aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-12 font-semibold text-fg">Replying to {who}</span>
        <QuoteLine reply={preview} people={people} lines={1} />
      </div>
      <IconButton label="Cancel reply (Esc)" size="sm" className="size-6" onClick={onCancel}>
        <X aria-hidden />
      </IconButton>
    </div>
  );
}
