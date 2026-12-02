/*
 * The one list of actions a message offers. The hover toolbar, the "..." menu and the right-click
 * menu all render from it, so they cannot drift. Pure (no React, no "@/" imports) so node:test runs it.
 */

export type MessageActionId = "reply" | "copy-text" | "copy-link" | "forward" | "select" | "pin" | "edit" | "delete";

export type MessageActionContext = {
  /** The message has text (copying makes no sense for a file-only message). */
  hasText: boolean;
  /** Written by the signed-in user. */
  mine: boolean;
  /** The API only lets an author delete, so callers pass `mine` unless that changes. */
  canDelete: boolean;
  /** A deep link to this message, or null when the app has none. */
  link: string | null;
  /** Messages can be pinned (false until the API supports it). */
  canPin: boolean;
  pinned: boolean;
};

export type MessageAction = {
  id: MessageActionId;
  label: string;
  danger?: boolean;
  /** Shown as an icon in the hover toolbar too (everything is in the menus). */
  quick: boolean;
};

export function messageActions(ctx: MessageActionContext): MessageAction[] {
  const out: MessageAction[] = [{ id: "reply", label: "Reply", quick: true }];
  if (ctx.hasText) out.push({ id: "copy-text", label: "Copy text", quick: true });
  if (ctx.link) out.push({ id: "copy-link", label: "Copy link to message", quick: false });
  out.push({ id: "forward", label: "Forward", quick: true });
  out.push({ id: "select", label: "Select", quick: true });
  if (ctx.canPin) out.push({ id: "pin", label: ctx.pinned ? "Unpin message" : "Pin message", quick: false });
  if (ctx.mine) out.push({ id: "edit", label: "Edit", quick: true });
  if (ctx.canDelete) out.push({ id: "delete", label: "Delete", danger: true, quick: true });
  return out;
}

/**
 * Whether a right-click (or the context-menu key) should show our menu. The browser's own menu
 * stays for links, a text selection, and anything typed into (the composer, an inline editor).
 */
export function shouldOpenMessageMenu(t: { onLink: boolean; hasSelection: boolean; inEditable: boolean; busy: boolean }): boolean {
  return !(t.onLink || t.hasSelection || t.inEditable || t.busy);
}
