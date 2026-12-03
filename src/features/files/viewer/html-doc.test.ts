import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildSrcdoc,
  clampRatio,
  decodeHtml,
  detectCharset,
  findMatches,
  isNarrow,
  overHtmlLimit,
  previewCsp,
  previewSandbox,
  ratioForKey,
  scanAssets,
  stepMatch,
  virtualHeight,
  virtualWidth,
  DEVICE_PRESETS,
  HTML_LIMIT_BYTES,
} from "./html-doc.ts";

const bytes = (s: string) => Uint8Array.from(Buffer.from(s, "latin1"));

test("charset: BOM, meta charset, http-equiv, default", () => {
  assert.equal(detectCharset(Uint8Array.from([0xef, 0xbb, 0xbf, 0x3c])), "utf-8");
  assert.equal(detectCharset(Uint8Array.from([0xff, 0xfe, 0x3c, 0])), "utf-16le");
  assert.equal(detectCharset(bytes('<html><head><meta charset="windows-1252">')), "windows-1252");
  assert.equal(detectCharset(bytes("<meta charset=iso-8859-1>")), "windows-1252");
  assert.equal(detectCharset(bytes('<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=ISO-8859-2">')), "iso-8859-2");
  assert.equal(detectCharset(bytes("<p>no declaration</p>")), "utf-8");
  assert.equal(detectCharset(bytes('<meta charset="not-a-real-charset">')), "utf-8");
});

test("decodeHtml honours windows-1252 and utf-8", () => {
  const w = Uint8Array.from([...Buffer.from('<meta charset="windows-1252"><p>caf', "latin1"), 0xe9]);
  assert.ok(decodeHtml(w.buffer).text.endsWith("café"));
  const u = new TextEncoder().encode("<p>café</p>");
  assert.equal(decodeHtml(u.buffer.slice(0) as ArrayBuffer).text, "<p>café</p>");
});

test("CSP: restrictive by default, scripts only when asked, never connect or frames", () => {
  const off = previewCsp(false);
  assert.ok(off.includes("default-src 'none'"));
  assert.ok(off.includes("img-src data: blob: https:"));
  assert.ok(off.includes("style-src 'unsafe-inline' https:"));
  assert.ok(off.includes("font-src https: data:"));
  assert.ok(off.includes("media-src https: data:"));
  assert.ok(off.includes("form-action 'none'"));
  assert.ok(!off.includes("script-src"));
  const on = previewCsp(true);
  assert.ok(on.includes("script-src 'unsafe-inline'"));
  assert.ok(!on.includes("connect-src") && !on.includes("frame-src"));
});

test("sandbox never allows same-origin, top navigation, forms or popups", () => {
  assert.equal(previewSandbox(false), "");
  assert.equal(previewSandbox(true), "allow-scripts");
  for (const s of [previewSandbox(false), previewSandbox(true)]) assert.ok(!/same-origin|top-navigation|forms|popups/.test(s));
});

test("srcdoc: our head comes first, even when the file mentions head in a comment", () => {
  const src = "<!DOCTYPE html>\n<!-- <head> -->\n<html><head><title>x</title></head><body>hi</body></html>";
  const doc = buildSrcdoc(src);
  assert.ok(doc.startsWith('<!DOCTYPE html><html><head><meta http-equiv="Content-Security-Policy"'));
  assert.ok(doc.indexOf("Content-Security-Policy") < doc.indexOf("<!-- <head> -->"));
  assert.ok(doc.indexOf("Content-Security-Policy") < doc.indexOf("<title>"));
  assert.ok(doc.includes('name="referrer" content="no-referrer"'));
});

test("srcdoc: no doctype stays quirks, BOM dropped, fragments work", () => {
  assert.ok(buildSrcdoc("<p>hi</p>").startsWith('<html><head><meta http-equiv'));
  assert.ok(buildSrcdoc("﻿<p>hi</p>").startsWith("<html>"));
  assert.ok(buildSrcdoc("<p>hi</p>").endsWith("<p>hi</p>"));
});

test("srcdoc: the policy sits inside its attribute", () => {
  const doc = buildSrcdoc("<p>x</p>", true);
  const m = /content="([^"]*)"/.exec(doc);
  assert.ok(m && m[1]!.includes("script-src 'unsafe-inline'"));
});

test("asset scan: relative and http flagged, https data anchors ignored", () => {
  const html = `
    <link rel="stylesheet" href="style.css">
    <link rel="stylesheet" href="https://cdn.example.com/a.css">
    <img src="images/a.png"><img src='https://x.com/a.png'><img src="data:image/png;base64,AAA">
    <script src="app.js"></script>
    <a href="page2.html">next</a><a href="#top">top</a>
    <img src="http://insecure.example.com/a.png">
    <div style="background:url(bg.jpg)"></div>
    <img src="images/a.png">`;
  const r = scanAssets(html);
  assert.equal(r.relative, 4); // style.css, images/a.png, app.js, bg.jpg
  assert.equal(r.insecure, 1);
  assert.ok(r.examples.length <= 3);
  assert.deepEqual(scanAssets("<p>hello</p>"), { relative: 0, insecure: 0, examples: [] });
});

test("size limit is 2 MB", () => {
  assert.equal(HTML_LIMIT_BYTES, 2 * 1024 * 1024);
  assert.ok(!overHtmlLimit(HTML_LIMIT_BYTES));
  assert.ok(overHtmlLimit(HTML_LIMIT_BYTES + 1));
});

test("device presets and virtual size", () => {
  assert.deepEqual(DEVICE_PRESETS.map((p) => p.width), [null, 1280, 768, 390]);
  const [auto, desktop, , phone] = DEVICE_PRESETS;
  assert.equal(virtualWidth(auto!, 640), 640);
  assert.equal(virtualWidth(desktop!, 640), 1280);
  assert.equal(virtualWidth(phone!, 640), 390);
  assert.equal(virtualWidth(auto!, 10), 200);
  assert.equal(virtualHeight(500, 0.5), 1000);
  assert.equal(virtualHeight(500, 1), 500);
  assert.equal(virtualHeight(0, 1), 600);
});

test("split ratio clamps and keys", () => {
  assert.equal(clampRatio(0.01), 0.15);
  assert.equal(clampRatio(2), 0.85);
  assert.equal(clampRatio(Number.NaN), 0.5);
  assert.equal(ratioForKey(0.5, "ArrowRight", false, true), 0.52);
  assert.equal(ratioForKey(0.5, "ArrowLeft", true, true), 0.4);
  assert.equal(ratioForKey(0.5, "ArrowDown", false, false), 0.52);
  assert.equal(ratioForKey(0.5, "ArrowRight", false, false), null);
  assert.equal(ratioForKey(0.5, "Home", false, true), 0.15);
  assert.equal(ratioForKey(0.5, "End", false, true), 0.85);
  assert.equal(ratioForKey(0.5, "a", false, true), null);
  assert.ok(isNarrow(500) && !isNarrow(900) && !isNarrow(0));
});

test("search finds case-insensitive matches in order and steps with wrap", () => {
  const m = findMatches(["Hello hello", "none", "HELLO"], "hello");
  assert.deepEqual(m.map((x) => [x.line, x.start]), [[0, 0], [0, 6], [2, 0]]);
  assert.deepEqual(findMatches(["a"], ""), []);
  assert.equal(stepMatch(2, 3, 1), 0);
  assert.equal(stepMatch(0, 3, -1), 2);
  assert.equal(stepMatch(0, 0, 1), 0);
});
