/*
 * A small hand-written tokenizer for HTML with inline CSS and JavaScript. It only has to be good enough to
 * colour a source view, never to be correct: unknown input falls through as plain text. Output is data
 * (type and text); the view turns it into React elements.
 */

export type TokenType = "plain" | "comment" | "tag" | "attr" | "string" | "keyword" | "number" | "entity" | "doctype" | "prop" | "punct";
export type Token = { t: TokenType; v: string };

const JS_KEYWORDS = new Set([
  "var", "let", "const", "function", "return", "if", "else", "for", "while", "do", "switch", "case", "break", "continue", "new", "delete",
  "typeof", "instanceof", "in", "of", "this", "class", "extends", "super", "import", "export", "default", "from", "async", "await", "try",
  "catch", "finally", "throw", "null", "undefined", "true", "false", "void", "yield", "static", "get", "set",
]);

const isDigit = (c: number) => c >= 48 && c <= 57;
const isIdStart = (c: number) => (c >= 65 && c <= 90) || (c >= 97 && c <= 122) || c === 95 || c === 36 || c === 45 || c > 127;
const isIdPart = (c: number) => isIdStart(c) || isDigit(c);
const isSpace = (c: number) => c === 32 || c === 9 || c === 10 || c === 13 || c === 12;

class Out {
  tokens: Token[] = [];
  push(t: TokenType, v: string) {
    if (v === "") return;
    const last = this.tokens[this.tokens.length - 1];
    if (last && last.t === t && (t === "plain" || t === "punct")) last.v += v;
    else this.tokens.push({ t, v });
  }
}

/** A quoted string starting at `i`. Returns the index just past it. Single-line strings stop at a newline. */
function endOfString(s: string, i: number, multiline: boolean): number {
  const q = s[i]!;
  let j = i + 1;
  while (j < s.length) {
    const c = s[j]!;
    if (c === "\\") {
      j += 2;
      continue;
    }
    if (c === q) return j + 1;
    if (c === "\n" && !multiline) return j;
    j++;
  }
  return s.length;
}

export function tokenizeJs(s: string, out = new Out()): Token[] {
  let i = 0;
  while (i < s.length) {
    const c = s.charCodeAt(i);
    const ch = s[i]!;
    if (ch === "/" && s[i + 1] === "/") {
      let j = s.indexOf("\n", i);
      if (j < 0) j = s.length;
      out.push("comment", s.slice(i, j));
      i = j;
    } else if (ch === "/" && s[i + 1] === "*") {
      const j = s.indexOf("*/", i + 2);
      const end = j < 0 ? s.length : j + 2;
      out.push("comment", s.slice(i, end));
      i = end;
    } else if (ch === '"' || ch === "'" || ch === "`") {
      const end = endOfString(s, i, ch === "`");
      out.push("string", s.slice(i, end));
      i = end;
    } else if (isDigit(c) || (ch === "." && isDigit(s.charCodeAt(i + 1)))) {
      let j = i + 1;
      while (j < s.length && /[\w.]/.test(s[j]!)) j++;
      out.push("number", s.slice(i, j));
      i = j;
    } else if (isIdStart(c) && ch !== "-") {
      let j = i + 1;
      while (j < s.length && isIdPart(s.charCodeAt(j)) && s[j] !== "-") j++;
      const w = s.slice(i, j);
      out.push(JS_KEYWORDS.has(w) ? "keyword" : "plain", w);
      i = j;
    } else {
      out.push("plain", ch);
      i++;
    }
  }
  return out.tokens;
}

export function tokenizeCss(s: string, out = new Out()): Token[] {
  let i = 0;
  let depth = 0;
  while (i < s.length) {
    const c = s.charCodeAt(i);
    const ch = s[i]!;
    if (ch === "/" && s[i + 1] === "*") {
      const j = s.indexOf("*/", i + 2);
      const end = j < 0 ? s.length : j + 2;
      out.push("comment", s.slice(i, end));
      i = end;
    } else if (ch === '"' || ch === "'") {
      const end = endOfString(s, i, false);
      out.push("string", s.slice(i, end));
      i = end;
    } else if (ch === "{" || ch === "}") {
      depth += ch === "{" ? 1 : -1;
      if (depth < 0) depth = 0;
      out.push("punct", ch);
      i++;
    } else if (ch === "@") {
      let j = i + 1;
      while (j < s.length && isIdPart(s.charCodeAt(j))) j++;
      out.push("keyword", s.slice(i, j));
      i = j;
    } else if (ch === "#" && /[0-9a-fA-F]/.test(s[i + 1] ?? "") && depth > 0) {
      let j = i + 1;
      while (j < s.length && /[0-9a-fA-F]/.test(s[j]!)) j++;
      out.push("number", s.slice(i, j));
      i = j;
    } else if (isDigit(c) || (ch === "." && isDigit(s.charCodeAt(i + 1)) && depth > 0)) {
      let j = i + 1;
      while (j < s.length && /[\d.%a-zA-Z]/.test(s[j]!)) j++;
      out.push("number", s.slice(i, j));
      i = j;
    } else if (isIdStart(c) && depth > 0) {
      let j = i + 1;
      while (j < s.length && isIdPart(s.charCodeAt(j))) j++;
      let k = j;
      while (k < s.length && isSpace(s.charCodeAt(k))) k++;
      let isProp = false;
      if (s[k] === ":") {
        // `a:hover {` inside a media block is a selector: look for what comes first after the colon.
        let m = k + 1;
        while (m < s.length && s[m] !== ";" && s[m] !== "{" && s[m] !== "}") m++;
        isProp = s[m] !== "{";
      }
      out.push(isProp ? "prop" : "plain", s.slice(i, j));
      i = j;
    } else {
      out.push("plain", ch);
      i++;
    }
  }
  return out.tokens;
}

const SCRIPT_TYPE_OK = /javascript|ecmascript|module|^$/i;

export function tokenizeHtml(s: string): Token[] {
  const out = new Out();
  const n = s.length;
  let i = 0;
  while (i < n) {
    const ch = s[i]!;
    if (ch === "<") {
      if (s.startsWith("<!--", i)) {
        const j = s.indexOf("-->", i + 4);
        const end = j < 0 ? n : j + 3;
        out.push("comment", s.slice(i, end));
        i = end;
        continue;
      }
      if (/^<![a-z]/i.test(s.slice(i, i + 3)) || s.startsWith("<?", i)) {
        const j = s.indexOf(">", i);
        const end = j < 0 ? n : j + 1;
        out.push("doctype", s.slice(i, end));
        i = end;
        continue;
      }
      const closing = s[i + 1] === "/";
      const nameAt = closing ? i + 2 : i + 1;
      const first = s.charCodeAt(nameAt);
      if ((first >= 65 && first <= 90) || (first >= 97 && first <= 122)) {
        out.push("tag", closing ? "</" : "<");
        let j = nameAt;
        while (j < n && !isSpace(s.charCodeAt(j)) && s[j] !== ">" && s[j] !== "/") j++;
        const name = s.slice(nameAt, j);
        out.push("tag", name);
        const lower = name.toLowerCase();
        let selfClose = false;
        // Attributes.
        while (j < n && s[j] !== ">") {
          const c = s[j]!;
          if (isSpace(s.charCodeAt(j))) {
            let k = j;
            while (k < n && isSpace(s.charCodeAt(k))) k++;
            out.push("plain", s.slice(j, k));
            j = k;
          } else if (c === "/") {
            if (s[j + 1] === ">") selfClose = true;
            out.push("tag", "/");
            j++;
          } else if (c === '"' || c === "'") {
            const end = endOfString(s, j, true);
            out.push("string", s.slice(j, end));
            j = end;
          } else if (c === "=") {
            out.push("punct", "=");
            j++;
            while (j < n && isSpace(s.charCodeAt(j))) j++;
            const q = s[j];
            if (q === '"' || q === "'") {
              const end = endOfString(s, j, true);
              out.push("string", s.slice(j, end));
              j = end;
            } else {
              let k = j;
              while (k < n && !isSpace(s.charCodeAt(k)) && s[k] !== ">") k++;
              out.push("string", s.slice(j, k));
              j = k;
            }
          } else {
            let k = j;
            while (k < n && !isSpace(s.charCodeAt(k)) && !'=>/"\''.includes(s[k]!)) k++;
            if (k === j) k = j + 1;
            out.push("attr", s.slice(j, k));
            j = k;
          }
        }
        if (j < n) {
          out.push("tag", ">");
          j++;
        }
        i = j;
        if (!closing && !selfClose && (lower === "script" || lower === "style")) {
          const re = new RegExp(`</${lower}`, "ig");
          re.lastIndex = i;
          const m = re.exec(s);
          const end = m ? m.index : n;
          const body = s.slice(i, end);
          const typeMatch = /\btype\s*=\s*["']?([^"'\s>]*)/i.exec(s.slice(nameAt, i));
          const type = typeMatch?.[1] ?? "";
          if (lower === "style") tokenizeCss(body, out);
          else if (SCRIPT_TYPE_OK.test(type)) tokenizeJs(body, out);
          else out.push("plain", body);
          i = end;
        }
        continue;
      }
      out.push("plain", "<");
      i++;
      continue;
    }
    if (ch === "&") {
      const m = /^&(#\d{1,7}|#x[0-9a-f]{1,6}|[a-z][a-z0-9]{1,31});/i.exec(s.slice(i, i + 40));
      if (m) {
        out.push("entity", m[0]);
        i += m[0].length;
        continue;
      }
    }
    let j = i + 1;
    while (j < n && s[j] !== "<" && s[j] !== "&") j++;
    out.push("plain", s.slice(i, j));
    i = j;
  }
  return out.tokens;
}

/** Tokens grouped by line. Tokens that span lines (comments, template strings) are cut at each newline. */
export function splitLines(tokens: Token[]): Token[][] {
  const lines: Token[][] = [[]];
  for (const tok of tokens) {
    const parts = tok.v.split("\n");
    for (let p = 0; p < parts.length; p++) {
      if (p > 0) lines.push([]);
      let part = parts[p]!;
      if (p < parts.length - 1 && part.endsWith("\r")) part = part.slice(0, -1);
      if (part !== "") lines[lines.length - 1]!.push({ t: tok.t, v: part });
    }
  }
  return lines;
}

/** The plain text of each line (what search runs over). */
export const lineTexts = (lines: Token[][]) => lines.map((l) => l.map((t) => t.v).join(""));

/** Cut a line's tokens at match ranges so each piece knows whether it is inside a match (1) or the active one (2). */
export function markLine(tokens: Token[], ranges: { start: number; end: number; active: boolean }[]): (Token & { m: 0 | 1 | 2 })[] {
  if (ranges.length === 0) return tokens.map((t) => ({ ...t, m: 0 as const }));
  const out: (Token & { m: 0 | 1 | 2 })[] = [];
  let pos = 0;
  for (const tok of tokens) {
    const tEnd = pos + tok.v.length;
    let cur = pos;
    for (const r of ranges) {
      if (r.end <= cur || r.start >= tEnd) continue;
      const a = Math.max(r.start, cur);
      const b = Math.min(r.end, tEnd);
      if (a > cur) out.push({ t: tok.t, v: tok.v.slice(cur - pos, a - pos), m: 0 });
      out.push({ t: tok.t, v: tok.v.slice(a - pos, b - pos), m: r.active ? 2 : 1 });
      cur = b;
    }
    if (cur < tEnd) out.push({ t: tok.t, v: tok.v.slice(cur - pos), m: 0 });
    pos = tEnd;
  }
  return out;
}
