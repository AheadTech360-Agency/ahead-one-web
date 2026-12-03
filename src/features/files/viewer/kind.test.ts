import assert from "node:assert/strict";
import { test } from "node:test";
import { canPreview, extensionOf, kindLabel, overTextLimit, TEXT_LIMIT_BYTES, viewerKind } from "./kind.ts";
import { detectDelimiter, parseDelimited, prettyJson } from "./text-format.ts";

test("viewerKind picks by mime first", () => {
  assert.equal(viewerKind("image/png", "a.png"), "image");
  assert.equal(viewerKind("image/heic", "a.heic"), "image");
  assert.equal(viewerKind("video/mp4"), "media");
  assert.equal(viewerKind("audio/mpeg"), "media");
  assert.equal(viewerKind("application/pdf", "x.pdf"), "pdf");
  assert.equal(viewerKind("text/plain", "notes.txt"), "text");
  assert.equal(viewerKind("text/csv", "a.csv"), "csv");
  assert.equal(viewerKind("application/json", "a.json"), "json");
  assert.equal(viewerKind("text/markdown", "README.md"), "markdown");
});

test("viewerKind falls back to the extension when the mime is generic", () => {
  assert.equal(viewerKind("text/plain", "brief.md"), "markdown");
  assert.equal(viewerKind("text/plain", "export.tsv"), "csv");
  assert.equal(viewerKind("text/plain", "theme.liquid"), "code");
  assert.equal(viewerKind("application/octet-stream", "data.json"), "json");
  assert.equal(viewerKind("application/octet-stream", "a.pdf"), "pdf");
  assert.equal(viewerKind("application/octet-stream", "thing.bin"), "other");
});

test("Office files get the info card, HTML stays download only, never previewed", () => {
  for (const [m, n] of [
    ["application/msword", "a.doc"],
    ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "a.docx"],
    ["application/vnd.ms-excel", "a.xls"],
    ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "a.xlsx"],
    ["application/vnd.ms-powerpoint", "a.ppt"],
    ["application/vnd.openxmlformats-officedocument.presentationml.presentation", "a.pptx"],
    ["application/rtf", "a.rtf"],
  ] as const) {
    assert.equal(viewerKind(m, n), "office", n);
    assert.equal(canPreview(m, n), false, n);
  }
  assert.equal(viewerKind("text/html", "email.html"), "html");
  assert.equal(canPreview("text/html", "email.html"), true);
  assert.equal(canPreview("application/octet-stream", "page.htm"), true);
  assert.equal(canPreview("application/zip", "a.zip"), false);
});

test("canPreview covers what the viewer draws", () => {
  assert.ok(canPreview("image/png", "a.png"));
  assert.ok(canPreview("application/pdf", "a.pdf"));
  assert.ok(canPreview("text/csv", "a.csv"));
  assert.ok(canPreview("application/json", "a.json"));
  assert.ok(canPreview("text/markdown", "a.md"));
  assert.ok(!canPreview("video/mp4", "a.mp4"));
});

test("text size limit is 1 MB", () => {
  assert.ok(!overTextLimit(TEXT_LIMIT_BYTES));
  assert.ok(overTextLimit(TEXT_LIMIT_BYTES + 1));
});

test("extensionOf and kindLabel", () => {
  assert.equal(extensionOf("a.b.TXT"), "txt");
  assert.equal(extensionOf("noext"), "");
  assert.equal(extensionOf("trailing."), "");
  assert.equal(kindLabel("application/vnd.openxmlformats-officedocument.wordprocessingml.document", "a.docx"), "Word document");
  assert.equal(kindLabel("application/vnd.ms-excel", "a.xls"), "Excel workbook");
  assert.equal(kindLabel("application/vnd.ms-powerpoint", "a.ppt"), "PowerPoint deck");
});

test("parseDelimited handles quotes, doubled quotes, embedded newlines and CRLF", () => {
  const t = parseDelimited('a,b,c\r\n1,"x, y","he said ""hi"""\r\n2,"line1\nline2",\r\n');
  assert.deepEqual(t.rows, [
    ["a", "b", "c"],
    ["1", "x, y", 'he said "hi"'],
    ["2", "line1\nline2", ""],
  ]);
  assert.equal(t.truncatedRows, false);
});

test("parseDelimited strips a BOM, handles tabs and caps rows and columns", () => {
  assert.deepEqual(parseDelimited("﻿a\tb\n1\t2", "\t").rows, [["a", "b"], ["1", "2"]]);
  const many = Array.from({ length: 10 }, (_, i) => `r${i},x`).join("\n");
  const capped = parseDelimited(many, ",", 3);
  assert.equal(capped.rows.length, 3);
  assert.equal(capped.truncatedRows, true);
  const wide = parseDelimited("a,b,c,d", ",", 10, 2);
  assert.deepEqual(wide.rows, [["a", "b"]]);
  assert.equal(wide.truncatedCols, true);
});

test("detectDelimiter", () => {
  assert.equal(detectDelimiter("a.tsv", "a,b"), "\t");
  assert.equal(detectDelimiter("a.csv", "a\tb\tc\n1\t2\t3"), "\t");
  assert.equal(detectDelimiter("a.csv", "a;b;c\n1;2;3"), ";");
  assert.equal(detectDelimiter("a.csv", "a,b,c"), ",");
});

test("prettyJson formats valid JSON and passes invalid text through", () => {
  assert.deepEqual(prettyJson('{"a":[1,2]}'), { text: '{\n  "a": [\n    1,\n    2\n  ]\n}', valid: true });
  assert.deepEqual(prettyJson("{nope"), { text: "{nope", valid: false });
});
