import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { continueList, parseInline, parseMarkdown, plainText, safeHref, toggleList, toggleMark } from "./markdown.ts";

const ID = "8c41d0a7-2e93-4b5f-a6c8-71e2f3d4c5b6";
const t = (text: string) => ({ kind: "text", text });

describe("inline formatting", () => {
  it("bold, italic, strike and code", () => {
    assert.deepEqual(parseInline("a **b** c"), [t("a "), { kind: "bold", children: [t("b")] }, t(" c")]);
    assert.deepEqual(parseInline("*x*"), [{ kind: "italic", children: [t("x")] }]);
    assert.deepEqual(parseInline("_x_"), [{ kind: "italic", children: [t("x")] }]);
    assert.deepEqual(parseInline("~~x~~"), [{ kind: "strike", children: [t("x")] }]);
    assert.deepEqual(parseInline("run `npm test` now"), [t("run "), { kind: "code", text: "npm test" }, t(" now")]);
  });

  it("formatting nests, and mentions work inside it", () => {
    assert.deepEqual(parseInline("**bold *and italic***"), [{ kind: "bold", children: [t("bold "), { kind: "italic", children: [t("and italic")] }] }]);
    assert.deepEqual(parseInline(`**hi <@${ID}>**`), [{ kind: "bold", children: [t("hi "), { kind: "mention", id: ID }] }]);
  });

  it("code is literal: no formatting inside it", () => {
    assert.deepEqual(parseInline("`**not bold**`"), [{ kind: "code", text: "**not bold**" }]);
  });

  it("things that do not close stay plain text", () => {
    assert.deepEqual(parseInline("2 * 3 * 4"), [t("2 * 3 * 4")]);
    assert.deepEqual(parseInline("a **b"), [t("a **b")]);
    assert.deepEqual(parseInline("** x **"), [t("** x **")]);
    assert.deepEqual(parseInline("`open"), [t("`open")]);
  });

  it("snake_case and file names are not italicised", () => {
    assert.deepEqual(parseInline("see snake_case_name and my_file_v2.pdf"), [t("see snake_case_name and my_file_v2.pdf")]);
    assert.deepEqual(parseInline("(_note_)"), [t("("), { kind: "italic", children: [t("note")] }, t(")")]);
  });

  it("a backslash shows the next symbol literally", () => {
    assert.deepEqual(parseInline("\\*not italic\\*"), [t("*not italic*")]);
  });
});

describe("links", () => {
  it("markdown links and bare links, http and https only", () => {
    assert.deepEqual(parseInline("[docs](https://example.com/a?b=1)"), [{ kind: "link", href: "https://example.com/a?b=1", children: [t("docs")] }]);
    const bare = parseInline("see https://example.com/x, thanks");
    assert.equal(bare[1].kind, "link");
    assert.equal((bare[1] as { href: string }).href, "https://example.com/x");
    assert.deepEqual(bare[2], t(", thanks"));
  });

  it("never produces a script or other scheme link", () => {
    assert.equal(safeHref("javascript:alert(1)"), null);
    assert.equal(safeHref("data:text/html,hi"), null);
    assert.equal(safeHref("mailto:a@b.c"), null);
    assert.deepEqual(parseInline("[x](javascript:alert(1))"), [t("[x](javascript:alert(1))")]);
    assert.deepEqual(parseInline("[x](//evil.example)"), [t("[x](//evil.example)")]);
  });

  it("html is plain text", () => {
    assert.deepEqual(parseInline("<img src=x onerror=alert(1)>"), [t("<img src=x onerror=alert(1)>")]);
  });

  it("a word that merely ends in h is not a link start", () => {
    assert.deepEqual(parseInline("path https://a.co ok"), [t("path "), { kind: "link", href: "https://a.co/", children: [t("https://a.co")] }, t(" ok")]);
  });
});

describe("blocks", () => {
  it("paragraphs keep their line breaks", () => {
    const b = parseMarkdown("one\ntwo");
    assert.equal(b.length, 1);
    assert.equal(b[0].kind, "para");
    assert.equal((b[0] as { lines: unknown[] }).lines.length, 2);
  });

  it("lists, ordered lists and quotes", () => {
    assert.deepEqual(parseMarkdown("- a\n- b").map((x) => x.kind), ["list"]);
    const ordered = parseMarkdown("1. a\n2) b")[0] as { ordered: boolean; items: unknown[] };
    assert.equal(ordered.ordered, true);
    assert.equal(ordered.items.length, 2);
    const q = parseMarkdown("> hello\n> world")[0] as { kind: string; lines: unknown[] };
    assert.equal(q.kind, "quote");
    assert.equal(q.lines.length, 2);
  });

  it("*italic* at the start of a line is not a bullet", () => {
    assert.equal(parseMarkdown("*italic* text")[0].kind, "para");
    assert.equal(parseMarkdown("* item")[0].kind, "list");
  });

  it("fenced code is kept as written, even when it holds markdown", () => {
    const b = parseMarkdown("before\n```\nconst a = **1**;\n  indented\n```\nafter");
    assert.deepEqual(b.map((x) => x.kind), ["para", "code", "para"]);
    assert.equal((b[1] as { text: string }).text, "const a = **1**;\n  indented");
  });

  it("an unclosed fence runs to the end instead of swallowing nothing", () => {
    const b = parseMarkdown("```\nabc");
    assert.deepEqual(b, [{ kind: "code", text: "abc" }]);
  });

  it("blank lines make one gap and no trailing gap", () => {
    assert.deepEqual(parseMarkdown("a\n\n\n\nb").map((x) => x.kind), ["para", "para", "para"]);
    assert.deepEqual(parseMarkdown("a\n\n").map((x) => x.kind), ["para"]);
  });

  it("an empty body has no blocks", () => {
    assert.deepEqual(parseMarkdown(""), []);
  });
});

describe("plain text for previews", () => {
  it("drops the marks and names mentions", () => {
    assert.equal(plainText(`**Ship it** to <@${ID}>\n- one\n- two`, () => "Maya"), "Ship it to @Maya one two");
    assert.equal(plainText("> quoted `code` and [link](https://a.co)", () => ""), "quoted code and link");
  });
});

describe("robustness", () => {
  it("long and repetitive input finishes quickly", () => {
    const start = Date.now();
    parseMarkdown("*a ".repeat(1500));
    parseMarkdown("**".repeat(2000));
    parseMarkdown("[".repeat(2000) + "(" .repeat(2000));
    parseMarkdown("_x ".repeat(1500));
    assert.ok(Date.now() - start < 2000);
  });
});

describe("formatting shortcuts", () => {
  it("wraps the selection and keeps it selected", () => {
    assert.deepEqual(toggleMark("say hello now", 4, 9, "**"), { value: "say **hello** now", start: 6, end: 11 });
  });
  it("takes the mark off a wrapped selection, from inside or outside", () => {
    assert.deepEqual(toggleMark("say **hello** now", 4, 13, "**"), { value: "say hello now", start: 4, end: 9 });
    assert.deepEqual(toggleMark("say **hello** now", 6, 11, "**"), { value: "say hello now", start: 4, end: 9 });
  });
  it("with nothing selected, puts the caret between the marks", () => {
    assert.deepEqual(toggleMark("ab", 1, 1, "`"), { value: "a``b", start: 2, end: 2 });
  });
});

describe("list shortcuts", () => {
  it("makes lines into a bulleted or numbered list, and back", () => {
    assert.deepEqual(toggleList("a\nb\nc", 0, 5, false).value, "- a\n- b\n- c");
    assert.deepEqual(toggleList("a\nb", 0, 3, true).value, "1. a\n2. b");
    assert.deepEqual(toggleList("- a\n- b", 0, 7, false).value, "a\nb");
    assert.deepEqual(toggleList("1. a\n2. b", 0, 9, true).value, "a\nb");
  });
  it("switches between bullets and numbers", () => {
    assert.deepEqual(toggleList("- a\n- b", 0, 7, true).value, "1. a\n2. b");
    assert.deepEqual(toggleList("1. a\n2. b", 0, 9, false).value, "- a\n- b");
  });
  it("only touches the lines the selection reaches, and skips blank ones", () => {
    assert.deepEqual(toggleList("x\ny\nz", 2, 3, false).value, "x\n- y\nz");
    assert.deepEqual(toggleList("a\n\nb", 0, 4, false).value, "- a\n\n- b");
    assert.deepEqual(toggleList("", 0, 0, false), { value: "- ", start: 2, end: 2 });
    assert.deepEqual(toggleList("a\n", 2, 2, true), { value: "a\n1. ", start: 5, end: 5 });
  });
  it("a caret with no selection works on its own line", () => {
    assert.deepEqual(toggleList("one\ntwo", 5, 5, false).value, "one\n- two");
  });
  it("Shift+Enter continues a list, counts up, and ends it on an empty item", () => {
    assert.deepEqual(continueList("- first", 7), { value: "- first\n- ", caret: 10 });
    assert.deepEqual(continueList("1. first", 8), { value: "1. first\n2. ", caret: 12 });
    assert.deepEqual(continueList("- first\n- ", 10), { value: "- first\n", caret: 8 });
    assert.deepEqual(continueList("plain text", 10), null);
    assert.deepEqual(continueList("- a", 0), null);
  });
  it("continues in the middle of a line by splitting it", () => {
    assert.deepEqual(continueList("- ab", 3), { value: "- a\n- b", caret: 6 });
  });
});
