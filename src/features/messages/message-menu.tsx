"use client";

import { useRef } from "react";
import { Copy, Forward, Link2, ListChecks, MoreHorizontal, Pencil, Pin, Reply, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { ContextMenuContent, ContextMenuItem, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/ui/menu";
import { IconButton } from "@/ui/icon-button";
import type { MessageAction, MessageActionId } from "./message-actions";

const ICONS: Record<MessageActionId, React.ReactNode> = {
  reply: <Reply aria-hidden />,
  "copy-text": <Copy aria-hidden />,
  "copy-link": <Link2 aria-hidden />,
  forward: <Forward aria-hidden />,
  select: <ListChecks aria-hidden />,
  pin: <Pin aria-hidden />,
  edit: <Pencil aria-hidden />,
  delete: <Trash2 aria-hidden />,
};

/** Actions that hand focus to something else (composer, inline editor, selection): the menu must not pull it back. */
const TAKES_FOCUS = new Set<MessageActionId>(["reply", "edit", "select"]);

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
            {ICONS[a.id]}
          </IconButton>
        ))}
      <MoreMenu actions={actions} run={run} />
    </div>
  );
}

function MoreMenu({ actions, run }: { actions: MessageAction[]; run: Run }) {
  const skipRefocus = useRef(false);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton label="More message actions" size="sm" className="size-6">
          <MoreHorizontal aria-hidden />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onCloseAutoFocus={(e) => skipRefocus.current && e.preventDefault()}>
        {actions.map((a) => (
          <DropdownMenuItem
            key={a.id}
            danger={a.danger}
            onSelect={() => {
              skipRefocus.current = TAKES_FOCUS.has(a.id);
              run(a.id);
            }}
          >
            {ICONS[a.id]}
            {a.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The right-click / context-menu-key menu: the same list, in the same order. */
export function MessageContextMenuContent({ actions, run }: { actions: MessageAction[]; run: Run }) {
  const skipRefocus = useRef(false);
  return (
    <ContextMenuContent onCloseAutoFocus={(e) => skipRefocus.current && e.preventDefault()}>
      {actions.map((a) => (
        <ContextMenuItem
          key={a.id}
          danger={a.danger}
          onSelect={() => {
            skipRefocus.current = TAKES_FOCUS.has(a.id);
            run(a.id);
          }}
        >
          {ICONS[a.id]}
          {a.label}
        </ContextMenuItem>
      ))}
    </ContextMenuContent>
  );
}
