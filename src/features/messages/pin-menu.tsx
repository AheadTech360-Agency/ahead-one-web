"use client";

import { MoreHorizontal, Pin, PinOff } from "lucide-react";
import { errorMessage } from "@/lib/api/client";
import type { Conversation } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/ui/menu";
import { toast } from "@/ui/toaster";
import { usePinConversation } from "./api";
import { pinnedAtOf } from "./contract";

export const isPinned = (c: Conversation) => pinnedAtOf(c) !== null;

/** "Pin to top" / "Unpin". The 422 limit error shows the server's own message. */
export function PinMenuItem({ c }: { c: Conversation }) {
  const pin = usePinConversation();
  const pinned = isPinned(c);
  return (
    <DropdownMenuItem
      // mutateAsync: the menu closes (and this item unmounts) on select, which would drop mutate()'s own callbacks.
      onSelect={() => {
        pin.mutateAsync({ id: c.id, pinned: !pinned }).catch((e) =>
          toast.error(pinned ? "Couldn't unpin" : "Couldn't pin", { description: errorMessage(e) }),
        );
      }}
    >
      {pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}
      {pinned ? "Unpin" : "Pin to top"}
    </DropdownMenuItem>
  );
}

/** Hover menu on a conversation row (sidebar or list). Sits over the row's right edge. */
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
            "group-hover/item:opacity-100 [@media(hover:none)]:hidden",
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
