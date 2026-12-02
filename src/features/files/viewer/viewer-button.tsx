"use client";

import { IconButton, type IconButtonProps } from "@/ui/icon-button";

/**
 * An icon button for the viewer's own chrome. It uses the native `title` instead of the tooltip, so one
 * Esc always closes the viewer (a focused button's tooltip would take the first Esc).
 */
export function ViewerButton({ label, shortcut, ...props }: IconButtonProps) {
  const hint = shortcut?.length ? `${label} (${shortcut.join("")})` : label;
  return <IconButton label={label} title={hint} noTooltip {...props} />;
}
