"use client";

import { useRef } from "react";
import { Copy, Forward, Link2, ListChecks, MoreHorizontal, Pencil, Pin, PinOff, Reply, SmilePlus, Star, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { ContextMenuContent, ContextMenuItem, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/ui/menu";
import { IconButton } from "@/ui/icon-button";
import type { MessageAction, MessageActionId } from "./message-actions";
import { QUICK_REACTIONS } from "./reactions";

const ICONS: Record<MessageActionId, React.ReactNode> = {
  react: <SmilePlus aria-hidden />,
  star: <Star aria-hidden />,
  reply: <Reply aria-hidden />,
  "copy-text": <Copy aria-hidden />,
  "copy-link": <Link2 aria-hidden />,
  forward: <Forward aria-hidden />,
  select: <ListChecks aria-hidden />,
  pin: <Pin aria-hidden />,
  edit: <Pencil aria-hidden />,
  delete: <Trash2 aria-hidden />,
};

/** The icon for an action; a starred message shows a filled star, a pinned one the unpin glyph. */
function iconOf(a: MessageAction): React.ReactNode {
  if (a.id === "star" && a.on) return <Star aria-hidden className="fill-warning !text-warning" />;
  if (a.id === "pin" && a.on) return <PinOff aria-hidden />;
  return ICONS[a.id];
}

/**
 * Run the chosen action once the menu has fully closed. Running it earlier loses the fight for focus
 * (the menu traps it while open), so Reply could not reach the composer. A chosen action also means
 * focus must not snap back to the row.
 */
function afterClose(e: Event, pending: { current: MessageActionId | null }, run: Run) {
  const id = pending.current;
  pending.current = null;
  if (!id) return;
  e.preventDefault();
  run(id);
}

/** A quick-reaction pick (a string) reacts; null opens the full picker. Returns true when it handled the close. */
function afterReact(e: Event, emoji: { current: string | null | undefined }, react: ReactProps | undefined, run: (id: MessageActionId) => void): boolean {
  const c = emoji.current;
  emoji.current = undefined;
  if (c === undefined || !react) return false;
  e.preventDefault();
  if (c === null) run("react");
  else react.onReact(c);
  return true;
}

type Run = (id: MessageActionId) => void;
export type ReactProps = { onReact: (emoji: string) => void; mine: readonly string[] };

const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif';

function QuickRow({ mine, Item, onChosen }: ReactProps & { Item: typeof DropdownMenuItem; onChosen: (emoji: string | null) => void }) {
  return (
    <div className="flex items-center gap-0.5 px-1 pb-1" role="group" aria-label="Quick reactions">
      {QUICK_REACTIONS.map((e) => (
        <Item
          key={e}
          aria-label={mine.includes(e) ? `Remove ${e}` : `React ${e}`}
          aria-pressed={mine.includes(e)}
          onSelect={() => onChosen(e)}
          className={cn("size-9 justify-center !gap-0 rounded-sm p-0 text-20", mine.includes(e) && "bg-accent-subtle")}
          style={{ fontFamily: EMOJI_FONT }}
        >
          {e}
        </Item>
      ))}
      <Item aria-label="More reactions" onSelect={() => onChosen(null)} className="size-9 justify-center !gap-0 rounded-sm p-0">
        <SmilePlus aria-hidden />
      </Item>
    </div>
  );
}

/** The hover toolbar: the quick actions as icons, then "..." with the full list. */
export function MessageToolbar({ actions, run, react }: { actions: MessageAction[]; run: Run; react?: ReactProps }) {
  return (
    <div
      className={cn(
        "absolute -top-3.5 right-4 flex items-center gap-px rounded-sm border border-border bg-surface-raised p-0.5 shadow-xs",
        "opacity-0 group-hover/row:opacity-100 group-focus-within/row:opacity-100 has-[[data-state=open]]:opacity-100 [@media(hover:none)]:hidden",
      )}
    >
      {react && actions.some((a) => a.id === "react") && (
        <>
          {QUICK_REACTIONS.map((e) => (
            <button
              key={e}
              type="button"
              aria-label={react.mine.includes(e) ? `Remove ${e}` : `React ${e}`}
              aria-pressed={react.mine.includes(e)}
              onClick={() => react.onReact(e)}
              style={{ fontFamily: EMOJI_FONT }}
              className={cn(
                "inline-flex size-6 items-center justify-center rounded-xs text-14 leading-none hover:bg-hover active:bg-active",
                "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
                react.mine.includes(e) && "bg-accent-subtle",
              )}
            >
              {e}
            </button>
          ))}
          <IconButton label="Add reaction" size="sm" className="size-6" onClick={() => run("react")}>
            <SmilePlus aria-hidden />
          </IconButton>
          <span aria-hidden className="mx-0.5 h-4 w-px bg-border" />
        </>
      )}
      {actions
        .filter((a) => a.quick)
        .map((a) => (
          <IconButton key={a.id} label={a.label} size="sm" className={cn("size-6", a.danger && "hover:text-danger-text")} onClick={() => run(a.id)}>
            {iconOf(a)}
          </IconButton>
        ))}
      <MoreMenu actions={actions} run={run} react={react} />
    </div>
  );
}

function MoreMenu({ actions, run, react }: { actions: MessageAction[]; run: Run; react?: ReactProps }) {
  const pending = useRef<MessageActionId | null>(null);
  const emoji = useRef<string | null | undefined>(undefined);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton label="More message actions" size="sm" className="size-6">
          <MoreHorizontal aria-hidden />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onCloseAutoFocus={(e) => afterReact(e, emoji, react, run) || afterClose(e, pending, run)}>
        {react && actions.some((a) => a.id === "react") && <QuickRow {...react} Item={DropdownMenuItem} onChosen={(c) => (emoji.current = c)} />}
        {actions.filter((a) => a.id !== "react").map((a) => (
          <DropdownMenuItem
            key={a.id}
            danger={a.danger}
            onSelect={() => {
              pending.current = a.id;
            }}
          >
            {iconOf(a)}
            {a.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The right-click / context-menu-key menu: the same list, in the same order. */
export function MessageContextMenuContent({ actions, run, react }: { actions: MessageAction[]; run: Run; react?: ReactProps }) {
  const pending = useRef<MessageActionId | null>(null);
  const emoji = useRef<string | null | undefined>(undefined);
  return (
    <ContextMenuContent onCloseAutoFocus={(e) => afterReact(e, emoji, react, run) || afterClose(e, pending, run)}>
      {react && actions.some((a) => a.id === "react") && <QuickRow {...react} Item={ContextMenuItem as never} onChosen={(c) => (emoji.current = c)} />}
      {actions.filter((a) => a.id !== "react").map((a) => (
        <ContextMenuItem
          key={a.id}
          danger={a.danger}
          onSelect={() => {
            pending.current = a.id;
          }}
        >
          {iconOf(a)}
          {a.label}
        </ContextMenuItem>
      ))}
    </ContextMenuContent>
  );
}
