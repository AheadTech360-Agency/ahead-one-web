/*
 * References in chat: "#" and a few letters offers tasks and channels. A pick shows as "#Name" in the box and is
 * sent as a markdown link to the portal page, which every client draws as a link and opens in the app.
 * Pure helpers (unit tested); the lookups live in the composer.
 */

export type Ref = { label: string; url: string };

/** Text before the caret that is a #reference in progress: "see #lau" -> "lau". */
export function refQuery(text: string, caret: number): { query: string; start: number } | null {
  const before = text.slice(0, caret);
  const m = /(^|\s)#([^\s#]{0,30}(?: [^\s#]{0,30}){0,2})$/.exec(before);
  if (!m) return null;
  return { query: m[2], start: caret - m[2].length - 1 };
}

/** One line, no brackets, at most 80 characters. */
export function refLabel(name: string): string {
  const clean = name.replace(/[[\]\n\r]/g, " ").replace(/\s+/g, " ").trim();
  return (clean || "Untitled").slice(0, 80);
}

/** Turn each picked "#Label" still in the text into a markdown link. Longest labels first. */
export function encodeRefs(text: string, refs: Map<string, string>): string {
  let out = text;
  for (const label of [...refs.keys()].sort((a, b) => b.length - a.length)) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out.replace(new RegExp(`(^|\\s)#${escaped}(?![\\w])`, "g"), (_m, pre: string) => `${pre}[${label}](${refs.get(label)})`);
  }
  return out;
}

export const taskPath = (id: string) => `/t/${id}`;
export const channelPath = (id: string) => `/messages/${id}`;
export const messagePath = (conversationId: string, messageId: string) => `/messages/${conversationId}?message=${messageId}`;

/** True for a link to this same portal (same origin), so it can open in the same tab. */
export function internalPath(href: string, origin: string): string | null {
  try {
    const u = new URL(href, origin);
    if (u.origin !== origin) return null;
    return /^\/(t|messages|l|p)\//.test(u.pathname) || u.pathname === "/messages" ? `${u.pathname}${u.search}` : null;
  } catch {
    return null;
  }
}
