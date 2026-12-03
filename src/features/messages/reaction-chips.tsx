"use client";

import { SmilePlus } from "lucide-react";
import { EmojiPicker } from "@/features/emoji/emoji-picker";
import { cn } from "@/lib/utils";
import { Tooltip } from "@/ui/tooltip";
import { displayName, type People } from "./format";
import { chipLabel, reactedByMe, reactorNames, type Reaction } from "./reactions";

const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif';

/**
 * The reactions under a message: one button per emoji with its count, filled when I reacted. Pressing toggles
 * my reaction. The tooltip names who reacted ("You" for me). A trailing "add reaction" chip shows on hover or focus.
 */
export function ReactionChips({
  reactions,
  meId,
  people,
  onToggle,
}: {
  reactions: Reaction[];
  meId?: string;
  people: People;
  onToggle: (emoji: string) => void;
}) {
  if (reactions.length === 0) return null;
  const name = (id: string) => (people.has(id) ? displayName(people.get(id)) : null);
  return (
    <div role="group" aria-label="Reactions" className="mt-1 flex flex-wrap items-center gap-1">
      {reactions.map((r) => {
        const mine = reactedByMe(reactions, r.emoji, meId);
        return (
          <Tooltip key={r.emoji} side="top" content={<span className="max-w-60 whitespace-normal">{`${r.emoji} ${reactorNames(r, meId, name)}`}</span>}>
            <button
              type="button"
              aria-label={chipLabel(r, meId)}
              aria-pressed={mine}
              data-reaction={r.emoji}
              onClick={() => onToggle(r.emoji)}
              className={cn(
                "inline-flex h-6 items-center gap-1 rounded-full border px-2 text-12 tabular transition-colors duration-[var(--dur-fast)]",
                "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
                mine ? "border-accent bg-accent-subtle text-accent-text" : "border-border bg-surface hover:bg-hover",
              )}
            >
              <span className="text-14 leading-none" style={{ fontFamily: EMOJI_FONT }} aria-hidden>
                {r.emoji}
              </span>
              <span className="font-medium" aria-hidden>
                {r.user_ids.length}
              </span>
            </button>
          </Tooltip>
        );
      })}
      <EmojiPicker side="bottom" onPick={onToggle}>
        <button
          type="button"
          aria-label="Add reaction"
          className={cn(
            "inline-flex h-6 w-7 items-center justify-center rounded-full border border-border bg-surface text-fg-muted hover:bg-hover hover:text-fg",
            "opacity-0 group-hover/row:opacity-100 group-focus-within/row:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100",
            "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
          )}
        >
          <SmilePlus className="size-3.5" aria-hidden />
        </button>
      </EmojiPicker>
    </div>
  );
}
