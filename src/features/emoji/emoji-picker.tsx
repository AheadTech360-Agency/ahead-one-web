"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from "@/ui/popover";

/* The panel (and, through it, the emoji data) is its own chunk: fetched the first time a picker opens. */
const EmojiPanel = dynamic(() => import("./emoji-panel"), {
  ssr: false,
  loading: () => <div className="h-[368px] w-full" aria-busy="true" aria-label="Loading emoji" />,
});

const WIDTH = "w-[min(21.5rem,calc(100vw-1rem))]";

/**
 * A popover with the emoji panel. `children` is the trigger button (asChild); pass `anchor` instead of a
 * trigger to open it from elsewhere with `open`/`onOpenChange` controlled by the caller.
 * Holding Shift while picking keeps it open. Focus returns to the trigger on close unless `onCloseFocus` says otherwise.
 */
export function EmojiPicker({
  children,
  onPick,
  side = "top",
  align = "start",
  open: controlled,
  onOpenChange,
  onCloseFocus,
}: {
  children: React.ReactNode;
  onPick: (char: string, keepOpen: boolean) => void;
  side?: "top" | "bottom";
  align?: "start" | "center" | "end";
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onCloseFocus?: (e: Event) => void;
}) {
  const [inner, setInner] = useState(false);
  const open = controlled ?? inner;
  const set = (o: boolean) => {
    setInner(o);
    onOpenChange?.(o);
  };
  return (
    <Popover open={open} onOpenChange={set}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent side={side} align={align} className={WIDTH} onCloseAutoFocus={onCloseFocus} onOpenAutoFocus={(e) => e.preventDefault()}>
        {open && (
          <EmojiPanel
            onEscape={() => set(false)}
            onPick={(c, keep) => {
              onPick(c, keep);
              if (!keep) set(false);
            }}
          />
        )}
      </PopoverContent>
    </Popover>
  );
}

export { PopoverAnchor };
