/*
 * Chat formatting: a small, safe subset of Markdown.
 *
 *   **bold**  *italic*  _italic_  ~~strike~~  `code`  ```code block```  > quote  - list  1. list  [text](https://...)
 *
 * The parser returns a tree and never HTML, so nothing a person types can inject markup or script. Links
 * are only ever http(s). `<@uuid>` mentions (how the composer stores @Name) and bare links keep working
 * inside formatting. Anything that does not close, like a lone asterisk, stays as plain text. A backslash
 * shows the next symbol literally.
 */

export type Inline =
  | { kind: "text"; text: string }
  | { kind: "bold"; children: Inline[] }
  | { kind: "italic"; children: Inline[] }
  | { kind: "strike"; children: Inline[] }
  | { kind: "code"; text: string }
  | { kind: "link"; href: string; children: Inline[] }
  | { kind: "mention"; id: string };

export type Block =
  | { kind: "para"; lines: Inline[][] }
  | { kind: "quote"; lines: Inline[][] }
  | { kind: "list"; ordered: boolean; items: Inline[][] }
  | { kind: "code"; text: string };

const MENTION = /<@([0-9a-fA-F-]{36})>/y;
const CODE = /`([^`\n]+)`/y;
const LINK = /\[([^\]\n]{1,300})\]\((https?:\/\/[^\s)<>"]{1,2000})\)/y;
const AUTOLINK = /https?:\/\/[^\s<>"]+[^\s<>".,;:!?)\]'}*_~]/y;
const BOLD = /\*\*(?=\S)([\s\S]*?\S)\*\*(?!\*)/y;
const STRIKE = /~~(?=\S)([\s\S]*?\S)~~/y;
const ITALIC_STAR = /\*(?=[^\s*])([^*\n]*?[^\s*])\*/y;
const ITALIC_UNDERSCORE = /_(?=[^\s_])([^_\n]*?[^\s_])_/y;
const ESCAPABLE = "\\`*_~[]()<>#-.!";
const MAX_DEPTH = 4;

const isWord = (c: string | undefined) => c !== undefined && /[\p{L}\p{N}]/u.test(c);

/** An http(s) address that the browser's own parser accepts, or null. */
export function safeHref(raw: string): string | null {
  try {
    const u = new URL(raw);
    return u.protocol === "http:" || u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function match(re: RegExp, s: string, i: number): RegExpExecArray | null {
  re.lastIndex = i;
  return re.exec(s);
}

/** Inline formatting of one line (or one list item). */
export function parseInline(s: string, depth = 0): Inline[] {
  const out: Inline[] = [];
  let buf = "";
  const flush = () => {
    if (buf) out.push({ kind: "text", text: buf });
    buf = "";
  };
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    let m: RegExpExecArray | null;

    if (c === "\\" && i + 1 < s.length && ESCAPABLE.includes(s[i + 1])) {
      buf += s[i + 1];
      i += 2;
      continue;
    }
    if (c === "<" && (m = match(MENTION, s, i))) {
      flush();
      out.push({ kind: "mention", id: m[1].toLowerCase() });
      i += m[0].length;
      continue;
    }
    if (c === "`" && (m = match(CODE, s, i))) {
      flush();
      out.push({ kind: "code", text: m[1] });
      i += m[0].length;
      continue;
    }
    if (c === "[" && depth < MAX_DEPTH && (m = match(LINK, s, i))) {
      const href = safeHref(m[2]);
      if (href) {
        flush();
        out.push({ kind: "link", href, children: parseInline(m[1], MAX_DEPTH) });
        i += m[0].length;
        continue;
      }
    }
    if (c === "h" && !isWord(s[i - 1]) && (m = match(AUTOLINK, s, i))) {
      const href = safeHref(m[0]);
      if (href) {
        flush();
        out.push({ kind: "link", href, children: [{ kind: "text", text: m[0] }] });
        i += m[0].length;
        continue;
      }
    }
    if (depth < MAX_DEPTH) {
      if (c === "*" && s[i + 1] === "*" && (m = match(BOLD, s, i))) {
        flush();
        out.push({ kind: "bold", children: parseInline(m[1], depth + 1) });
        i += m[0].length;
        continue;
      }
      if (c === "~" && s[i + 1] === "~" && (m = match(STRIKE, s, i))) {
        flush();
        out.push({ kind: "strike", children: parseInline(m[1], depth + 1) });
        i += m[0].length;
        continue;
      }
      if (c === "*" && s[i + 1] !== "*" && (m = match(ITALIC_STAR, s, i))) {
        flush();
        out.push({ kind: "italic", children: parseInline(m[1], depth + 1) });
        i += m[0].length;
        continue;
      }
      if (c === "_" && !isWord(s[i - 1]) && (m = match(ITALIC_UNDERSCORE, s, i)) && !isWord(s[i + m[0].length])) {
        flush();
        out.push({ kind: "italic", children: parseInline(m[1], depth + 1) });
        i += m[0].length;
        continue;
      }
    }
    buf += c;
    i += 1;
  }
  flush();
  return out;
}

const BULLET = /^\s{0,3}[-*•]\s+(.*)$/;
const ORDERED = /^\s{0,3}\d{1,3}[.)]\s+(.*)$/;
const QUOTE = /^\s{0,3}>\s?(.*)$/;
const FENCE = /^\s{0,3}```/;

/** Message body to blocks. Blank lines separate paragraphs; single newlines stay line breaks. */
export function parseMarkdown(body: string): Block[] {
  const lines = body.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let para: Inline[][] = [];
  const endPara = () => {
    if (para.length) blocks.push({ kind: "para", lines: para });
    para = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (FENCE.test(line)) {
      endPara();
      const code: string[] = [];
      i += 1;
      while (i < lines.length && !FENCE.test(lines[i])) {
        code.push(lines[i]);
        i += 1;
      }
      blocks.push({ kind: "code", text: code.join("\n") });
      continue;
    }

    const quote = QUOTE.exec(line);
    if (quote) {
      endPara();
      const q: Inline[][] = [parseInline(quote[1])];
      while (i + 1 < lines.length && QUOTE.test(lines[i + 1])) {
        i += 1;
        q.push(parseInline((QUOTE.exec(lines[i]) as RegExpExecArray)[1]));
      }
      blocks.push({ kind: "quote", lines: q });
      continue;
    }

    const bullet = BULLET.exec(line);
    const ordered = bullet ? null : ORDERED.exec(line);
    const first = bullet ?? ordered;
    if (first) {
      endPara();
      const re = bullet ? BULLET : ORDERED;
      const items: Inline[][] = [parseInline(first[1])];
      while (i + 1 < lines.length && re.test(lines[i + 1])) {
        i += 1;
        items.push(parseInline((re.exec(lines[i]) as RegExpExecArray)[1]));
      }
      blocks.push({ kind: "list", ordered: Boolean(ordered), items });
      continue;
    }

    if (line.trim() === "") {
      endPara();
      // one empty paragraph keeps the visible gap a person typed, however many blank lines there were
      if (blocks.length && !(blocks[blocks.length - 1].kind === "para" && (blocks[blocks.length - 1] as { lines: Inline[][] }).lines.length === 0)) {
        blocks.push({ kind: "para", lines: [] });
      }
      continue;
    }
    para.push(parseInline(line));
  }
  endPara();
  // no trailing gap
  while (blocks.length && blocks[blocks.length - 1].kind === "para" && (blocks[blocks.length - 1] as { lines: Inline[][] }).lines.length === 0) blocks.pop();
  return blocks;
}

/** The text of inline nodes without formatting marks (mentions go through `name`). */
export function inlineText(nodes: Inline[], name: (id: string) => string): string {
  return nodes
    .map((n) => {
      switch (n.kind) {
        case "text":
        case "code":
          return n.text;
        case "mention":
          return `@${name(n.id)}`;
        case "link":
          return inlineText(n.children, name);
        default:
          return inlineText(n.children, name);
      }
    })
    .join("");
}

/** One line without marks, for conversation previews and notifications. */
export function plainText(body: string, name: (id: string) => string): string {
  return parseMarkdown(body)
    .map((b) => {
      switch (b.kind) {
        case "code":
          return b.text;
        case "list":
          return b.items.map((it) => inlineText(it, name)).join(" ");
        default:
          return b.lines.map((l) => inlineText(l, name)).join(" ");
      }
    })
    .join(" ");
}

/**
 * Wrap the selection in a formatting mark (Ctrl+B, Ctrl+I, Ctrl+E). Selecting text that is already wrapped
 * takes the mark off again; with nothing selected the mark is inserted twice and the caret goes between.
 */
export function toggleMark(value: string, start: number, end: number, mark: string): { value: string; start: number; end: number } {
  const before = value.slice(0, start);
  const picked = value.slice(start, end);
  const after = value.slice(end);
  const n = mark.length;
  if (picked && picked.length >= 2 * n && picked.startsWith(mark) && picked.endsWith(mark)) {
    const inner = picked.slice(n, picked.length - n);
    return { value: before + inner + after, start, end: start + inner.length };
  }
  if (before.endsWith(mark) && after.startsWith(mark) && picked) {
    return { value: before.slice(0, -n) + picked + after.slice(n), start: start - n, end: end - n };
  }
  return { value: before + mark + picked + mark + after, start: start + n, end: end + n };
}

const BULLET_PREFIX = /^\s{0,3}[-*•]\s+/;
const NUMBER_PREFIX = /^\s{0,3}\d{1,3}[.)]\s+/;

/**
 * Turn the selected lines into a bulleted or numbered list, or back into plain lines when they already are
 * that kind of list. A caret with nothing selected works on its own line.
 */
export function toggleList(value: string, start: number, end: number, ordered: boolean): { value: string; start: number; end: number } {
  const lineStart = start <= 0 ? 0 : value.lastIndexOf("\n", start - 1) + 1;
  const nl = value.indexOf("\n", Math.max(end, lineStart));
  const lineEnd = nl === -1 ? value.length : nl;
  const lines = value.slice(lineStart, lineEnd).split("\n");
  if (lines.length === 1 && lines[0].trim() === "") {
    // an empty line: start a list here, with the caret after the marker
    const marker = ordered ? "1. " : "- ";
    const at = lineStart + marker.length;
    return { value: value.slice(0, lineStart) + marker + value.slice(lineEnd), start: at, end: at };
  }
  const mine = ordered ? NUMBER_PREFIX : BULLET_PREFIX;
  const other = ordered ? BULLET_PREFIX : NUMBER_PREFIX;
  const filled = lines.filter((l) => l.trim() !== "");
  const allMine = filled.length > 0 && filled.every((l) => mine.test(l));
  let n = 0;
  const out = lines.map((l) => {
    if (allMine) return l.replace(mine, "");
    if (l.trim() === "") return l;
    n += 1;
    return `${ordered ? `${n}. ` : "- "}${l.replace(mine, "").replace(other, "")}`;
  });
  const text = out.join("\n");
  return { value: value.slice(0, lineStart) + text + value.slice(lineEnd), start: lineStart, end: lineStart + text.length };
}

/**
 * Shift+Enter inside a list: start the next item with the same marker (numbers count up). On an empty
 * item it ends the list instead. Returns null when the caret is not on a list line.
 */
export function continueList(value: string, caret: number): { value: string; caret: number } | null {
  if (caret <= 0) return null;
  const lineStart = value.lastIndexOf("\n", caret - 1) + 1;
  const m = /^(\s{0,3})([-*•]|(\d{1,3})([.)]))\s+(.*)$/.exec(value.slice(lineStart, caret));
  if (!m) return null;
  if (m[5].trim() === "") return { value: value.slice(0, lineStart) + value.slice(caret), caret: lineStart };
  const marker = m[3] ? `${Number(m[3]) + 1}${m[4]}` : m[2];
  const insert = `\n${m[1]}${marker} `;
  return { value: value.slice(0, caret) + insert + value.slice(caret), caret: caret + insert.length };
}
