import assert from "node:assert/strict";
import { test } from "node:test";
import { parseInline, parseMarkdown, safeHref } from "./markdown-lite.ts";

test("parseMarkdown reads headings, paragraphs, lists, quotes, code and rules", () => {
  const b = parseMarkdown("# Title\n\nSome text\nwraps here.\n\n- one\n- two\n\n1. a\n2. b\n\n> quoted\n\n---\n\n```js\nconst x = 1;\n```\n");
  assert.deepEqual(b, [
    { t: "heading", level: 1, text: "Title" },
    { t: "paragraph", text: "Some text wraps here." },
    { t: "list", ordered: false, items: ["one", "two"] },
    { t: "list", ordered: true, items: ["a", "b"] },
    { t: "quote", text: "quoted" },
    { t: "rule" },
    { t: "code", text: "const x = 1;" },
  ]);
});

test("parseInline handles code, bold, italic and links", () => {
  assert.deepEqual(parseInline("a `b` **c** *d* [e](https://x.com) f"), [
    { t: "text", v: "a " },
    { t: "code", v: "b" },
    { t: "text", v: " " },
    { t: "bold", v: "c" },
    { t: "text", v: " " },
    { t: "italic", v: "d" },
    { t: "text", v: " " },
    { t: "link", v: "e", href: "https://x.com" },
    { t: "text", v: " f" },
  ]);
});

test("links that are not http or https are shown as plain text, never as links", () => {
  assert.equal(safeHref("javascript:alert(1)"), null);
  assert.equal(safeHref("data:text/html,x"), null);
  assert.equal(safeHref("https://ok.com"), "https://ok.com");
  assert.ok(parseInline("[click](javascript:alert(1))").every((p) => p.t === "text"));
});

test("HTML in the source stays text", () => {
  assert.deepEqual(parseMarkdown("<script>alert(1)</script>"), [{ t: "paragraph", text: "<script>alert(1)</script>" }]);
});
