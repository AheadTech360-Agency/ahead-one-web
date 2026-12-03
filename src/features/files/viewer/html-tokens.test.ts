import assert from "node:assert/strict";
import { test } from "node:test";
import { lineTexts, markLine, splitLines, tokenizeCss, tokenizeHtml, tokenizeJs, type Token } from "./html-tokens.ts";

const text = (t: Token[]) => t.map((x) => x.v).join("");
const of_ = (t: Token[], type: string) => t.filter((x) => x.t === type).map((x) => x.v);

test("tokens always reproduce the source", () => {
  const src = `<!DOCTYPE html>
<html lang="en"><head><style>
a:hover { color: #fff; margin: 0 10px } /* c */
@media (max-width: 600px) { .x { top: 1.5em } }
</style></head>
<body class='a' data-x=1 hidden>
<!-- note -->
<p>Tom &amp; Jerry &#169; 5 < 6</p>
<script>
const a = "str\\"ing"; // done
if (a) { return 42 } /* x */ \`tpl
line\`
</script>
<script type="application/json">{"a":1}</script>
</body></html>`;
  assert.equal(text(tokenizeHtml(src)), src);
});

test("html: tags, attrs, strings, comments, entities, doctype", () => {
  const t = tokenizeHtml('<!DOCTYPE html><div class="a" id=b hidden><!-- c -->&amp;</div>');
  assert.deepEqual(of_(t, "doctype"), ["<!DOCTYPE html>"]);
  assert.deepEqual(of_(t, "attr"), ["class", "id", "hidden"]);
  assert.deepEqual(of_(t, "string"), ['"a"', "b"]);
  assert.deepEqual(of_(t, "comment"), ["<!-- c -->"]);
  assert.deepEqual(of_(t, "entity"), ["&amp;"]);
  assert.ok(of_(t, "tag").includes("div"));
});

test("html: an unterminated comment or tag does not hang and keeps the text", () => {
  for (const s of ["<!-- open", '<div class="x', "<", "a < b", "<script>var a", "<style>a{"]) assert.equal(text(tokenizeHtml(s)), s);
});

test("script and style bodies use the JS and CSS tokenizers; json scripts stay plain", () => {
  const t = tokenizeHtml('<script>const a = 1; // hi\n</script><style>p{color:red}</style><script type="application/json">{"const":1}</script>');
  assert.deepEqual(of_(t, "keyword"), ["const"]);
  assert.ok(of_(t, "number").includes("1"));
  assert.deepEqual(of_(t, "prop"), ["color"]);
  assert.ok(of_(t, "comment").includes("// hi"));
});

test("js: keywords, strings with escapes, numbers, block comments", () => {
  const t = tokenizeJs('let x = "a\\"b" + 0x1F; /* c */ function f() {}');
  assert.deepEqual(of_(t, "keyword"), ["let", "function"]);
  assert.deepEqual(of_(t, "string"), ['"a\\"b"']);
  assert.deepEqual(of_(t, "number"), ["0x1F"]);
  assert.deepEqual(of_(t, "comment"), ["/* c */"]);
});

test("css: selector with colon inside a block is not a property", () => {
  const t = tokenizeCss("@media print { a:hover { color: red; } }");
  assert.deepEqual(of_(t, "prop"), ["color"]);
  assert.deepEqual(of_(t, "keyword"), ["@media"]);
});

test("splitLines cuts multi-line tokens and strips CR", () => {
  const lines = splitLines(tokenizeHtml("<p>a</p>\r\n<!-- x\ny -->\n"));
  assert.equal(lines.length, 4);
  assert.deepEqual(lineTexts(lines), ["<p>a</p>", "<!-- x", "y -->", ""]);
  assert.equal(lines[1]![0]!.t, "comment");
  assert.equal(lines[2]![0]!.t, "comment");
});

test("markLine splits tokens at match boundaries and flags the active one", () => {
  const toks: Token[] = [{ t: "tag", v: "<div" }, { t: "plain", v: " hello" }];
  const out = markLine(toks, [{ start: 2, end: 8, active: false }, { start: 9, end: 10, active: true }]);
  assert.equal(out.map((x) => x.v).join(""), "<div hello");
  assert.deepEqual(out.map((x) => x.m), [0, 1, 1, 0, 2]);
  assert.deepEqual(markLine(toks, []).map((x) => x.m), [0, 0]);
});

test("a large file tokenizes in reasonable time", () => {
  const row = '<div class="row" id="r1"><span>text &amp; more</span><a href="x.html">link</a></div>\n';
  const big = row.repeat(Math.floor((2 * 1024 * 1024) / row.length));
  const t0 = Date.now();
  const tokens = tokenizeHtml(big);
  assert.ok(Date.now() - t0 < 5000);
  assert.equal(text(tokens).length, big.length);
});
