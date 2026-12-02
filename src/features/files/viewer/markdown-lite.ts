/*
 * A small, safe Markdown reader for previews: headings, paragraphs, lists, quotes, code fences,
 * rules, and bold, italic, code and http(s) links inline. It returns data, never HTML, so nothing
 * from the file can become markup.
 */

export type Inline =
  | { t: "text"; v: string }
  | { t: "code"; v: string }
  | { t: "bold"; v: string }
  | { t: "italic"; v: string }
  | { t: "link"; v: string; href: string };

export type Block =
  | { t: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6; text: string }
  | { t: "paragraph"; text: string }
  | { t: "code"; text: string }
  | { t: "list"; ordered: boolean; items: string[] }
  | { t: "quote"; text: string }
  | { t: "rule" };

const INLINE = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\n]+\*)|(\[[^\]\n]+\]\([^)\s]+\))/g;

export function safeHref(href: string): string | null {
  return /^https?:\/\//i.test(href) ? href : null;
}

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const m of src.matchAll(INLINE)) {
    const i = m.index ?? 0;
    if (i > last) out.push({ t: "text", v: src.slice(last, i) });
    const s = m[0];
    if (m[1]) out.push({ t: "code", v: s.slice(1, -1) });
    else if (m[2]) out.push({ t: "bold", v: s.slice(2, -2) });
    else if (m[3]) out.push({ t: "italic", v: s.slice(1, -1) });
    else {
      const close = s.indexOf("](");
      const href = safeHref(s.slice(close + 2, -1));
      out.push(href ? { t: "link", v: s.slice(1, close), href } : { t: "text", v: s.slice(1, close) });
    }
    last = i + s.length;
  }
  if (last < src.length) out.push({ t: "text", v: src.slice(last) });
  return out;
}

export function parseMarkdown(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ t: "paragraph", text: para.join(" ") });
    para = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (/^\s*```/.test(line)) {
      flush();
      const body: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i]!)) body.push(lines[i++]!);
      blocks.push({ t: "code", text: body.join("\n") });
      continue;
    }
    const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (h) {
      flush();
      blocks.push({ t: "heading", level: h[1]!.length as 1, text: h[2]! });
      continue;
    }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flush();
      blocks.push({ t: "rule" });
      continue;
    }
    const li = /^\s*(?:([-*+])|(\d+)[.)])\s+(.*)$/.exec(line);
    if (li) {
      flush();
      const ordered = Boolean(li[2]);
      const items = [li[3]!];
      while (i + 1 < lines.length) {
        const nx = /^\s*(?:([-*+])|(\d+)[.)])\s+(.*)$/.exec(lines[i + 1]!);
        if (!nx || Boolean(nx[2]) !== ordered) break;
        items.push(nx[3]!);
        i++;
      }
      blocks.push({ t: "list", ordered, items });
      continue;
    }
    if (/^\s*>/.test(line)) {
      flush();
      const q = [line.replace(/^\s*>\s?/, "")];
      while (i + 1 < lines.length && /^\s*>/.test(lines[i + 1]!)) q.push(lines[++i]!.replace(/^\s*>\s?/, ""));
      blocks.push({ t: "quote", text: q.join(" ") });
      continue;
    }
    if (line.trim() === "") flush();
    else para.push(line.trim());
  }
  flush();
  return blocks;
}
