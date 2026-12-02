"use client";

import { MoreHorizontal, Pin, PinOff } from "lucide-react";
import { errorMessage, ApiRequestError } from "@/lib/api/client";
import { useConversations } from "@/lib/api/hooks";
import type { Conversation } from "@/lib/api/types";
import { useWorkspace } from "@/lib/workspace";
import { cn } from "@/lib/utils";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/ui/menu";
import { toast } from "@/ui/toaster";
import { usePinConversation } from "./api";
import { MAX_PINNED, pinnedAtOf } from "./contract";
import { PIN_CHATS_MESSAGE, pinWouldExceed } from "./stars-pins";

export const isPinned = (c: Conversation) => pinnedAtOf(c) !== null;

/**
 * Pin or unpin a conversation. Optimistic (see usePinConversation). Past the cap of five it says so
 * ("You can pin up to 5 chats") without calling the API; the API's own 422 gets the same toast.
 */
export function usePinToggle() {
  const pin = usePinConversation();
  const { workspaceId } = useWorkspace();
  const list = useConversations(workspaceId).data;
  return (c: Conversation) => {
    const pinned = isPinned(c);
    if (!pinned && list && pinWouldExceed(list.map((x) => ({ id: x.id, pinned_at: pinnedAtOf(x) })), c.id, MAX_PINNED)) {
      toast.error(PIN_CHATS_MESSAGE(MAX_PINNED), { description: "Unpin one to pin another." });
      return;
    }
    pin.mutateAsync({ id: c.id, pinned: !pinned }).catch((e) => {
      if (e instanceof ApiRequestError && e.status === 422) toast.error(PIN_CHATS_MESSAGE(MAX_PINNED), { description: "Unpin one to pin another." });
      else toast.error(pinned ? "Couldn't unpin" : "Couldn't pin", { description: errorMessage(e) });
    });
  };
}

const label = (c: Conversation) => (isPinned(c) ? "Unpin" : "Pin to top");

/** "Pin to top" / "Unpin" in a dropdown menu (the header menu and the row's "..." button). */
export function PinMenuItem({ c }: { c: Conversation }) {
  const toggle = usePinToggle();
  return (
    <DropdownMenuItem onSelect={() => toggle(c)}>
      {isPinned(c) ? <PinOff aria-hidden /> : <Pin aria-hidden />}
      {label(c)}
    </DropdownMenuItem>
  );
}

/** Hover menu on a conversation row (sidebar or list). Always visible on touch screens, which have no hover. */
export function ConversationItemMenu({ c, name, className }: { c: Conversation; name: string; className?: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`Options for ${name}`}
          className={cn(
            "absolute right-1 top-1/2 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-xs bg-surface-raised text-fg-muted shadow-xs",
            "opacity-0 hover:text-fg focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-ring data-[state=open]:opacity-100",
            "group-hover/item:opacity-100 [@media(hover:none)]:opacity-100",
            className,
          )}
        >
          <MoreHorizontal className="size-3.5" aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <PinMenuItem c={c} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A conversation row with a right-click (and context-menu key) menu holding Pin / Unpin. */
export function ConversationContextArea({ c, className, children }: { c: Conversation; className?: string; children: React.ReactNode }) {
  const toggle = usePinToggle();
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className={className}>{children}</div>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem onSelect={() => toggle(c)}>
          {isPinned(c) ? <PinOff aria-hidden /> : <Pin aria-hidden />}
          {label(c)}
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  );
}
