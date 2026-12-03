"use client";

import { useRef } from "react";
import { Copy, Forward, Link2, ListChecks, MoreHorizontal, Pencil, Pin, PinOff, Reply, Star, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { ContextMenuContent, ContextMenuItem, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/ui/menu";
import { IconButton } from "@/ui/icon-button";
import type { MessageAction, MessageActionId } from "./message-actions";

const ICONS: Record<MessageActionId, React.ReactNode> = {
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

type Run = (id: MessageActionId) => void;

/** The hover toolbar: the quick actions as icons, then "..." with the full list. */
export function MessageToolbar({ actions, run }: { actions: MessageAction[]; run: Run }) {
  return (
    <div
      className={cn(
        "absolute -top-3.5 right-4 flex items-center gap-px rounded-sm border border-border bg-surface-raised p-0.5 shadow-xs",
        "opacity-0 group-hover/row:opacity-100 group-focus-within/row:opacity-100 has-[[data-state=open]]:opacity-100 [@media(hover:none)]:hidden",
      )}
    >
      {actions
        .filter((a) => a.quick)
        .map((a) => (
          <IconButton key={a.id} label={a.label} size="sm" className={cn("size-6", a.danger && "hover:text-danger-text")} onClick={() => run(a.id)}>
            {iconOf(a)}
          </IconButton>
        ))}
      <MoreMenu actions={actions} run={run} />
    </div>
  );
}

function MoreMenu({ actions, run }: { actions: MessageAction[]; run: Run }) {
  const pending = useRef<MessageActionId | null>(null);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton label="More message actions" size="sm" className="size-6">
          <MoreHorizontal aria-hidden />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onCloseAutoFocus={(e) => afterClose(e, pending, run)}>
        {actions.map((a) => (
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
export function MessageContextMenuContent({ actions, run }: { actions: MessageAction[]; run: Run }) {
  const pending = useRef<MessageActionId | null>(null);
  return (
    <ContextMenuContent onCloseAutoFocus={(e) => afterClose(e, pending, run)}>
      {actions.map((a) => (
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
