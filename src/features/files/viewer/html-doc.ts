/*
 * Pure helpers for the HTML viewer: decoding the file, building the sandboxed srcdoc, spotting assets
 * that will not load, the device presets, the split ratio and source search. No DOM, so it is unit tested.
 */

import { clamp } from "./zoom-math.ts";

/** Largest HTML source drawn in the app. Bigger files offer a download. */
export const HTML_LIMIT_BYTES = 2 * 1024 * 1024;

export const overHtmlLimit = (sizeBytes: number) => sizeBytes > HTML_LIMIT_BYTES;

/* ---------- Decoding ---------- */

/** Encodings TextDecoder knows by the labels a <meta> tag or BOM gives. Falls back to utf-8. */
export function safeLabel(label: string | undefined): string {
  if (!label) return "utf-8";
  try {
    return new TextDecoder(label.trim().toLowerCase()).encoding;
  } catch {
    return "utf-8";
  }
}

/** Byte order mark first, then a <meta charset> or http-equiv in the first 2 KB, else utf-8. */
export function detectCharset(bytes: Uint8Array): string {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return "utf-8";
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return "utf-16le";
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return "utf-16be";
  let head = "";
  const n = Math.min(bytes.length, 2048);
  for (let i = 0; i < n; i++) head += String.fromCharCode(bytes[i]!);
  const m = /<meta\b[^>]*?\bcharset\s*=\s*["']?\s*([\w:.-]+)/i.exec(head) ?? /<meta\b[^>]*?\bcontent\s*=\s*["'][^"']*?charset\s*=\s*([\w:.-]+)/i.exec(head);
  return safeLabel(m?.[1]);
}

export function decodeHtml(buf: ArrayBuffer): { text: string; charset: string } {
  const bytes = new Uint8Array(buf);
  const charset = detectCharset(bytes);
  // A meta tag says utf-8 but the bytes are not: fatal decoding would throw, so fall back to the lenient one.
  const text = new TextDecoder(charset).decode(bytes);
  return { text, charset };
}

/* ---------- The sandboxed document ---------- */

/** Policy for the preview. Scripts only when the user turned them on; never connections, forms or frames. */
export function previewCsp(scripts: boolean): string {
  return [
    "default-src 'none'",
    "img-src data: blob: https:",
    "style-src 'unsafe-inline' https:",
    "font-src https: data:",
    "media-src https: data:",
    ...(scripts ? ["script-src 'unsafe-inline'"] : []),
    "form-action 'none'",
    "base-uri 'none'",
  ].join("; ");
}

/** The sandbox attribute value. Never allow-same-origin, allow-top-navigation, allow-forms or allow-popups. */
export const previewSandbox = (scripts: boolean) => (scripts ? "allow-scripts" : "");

const DOCTYPE = /^﻿?(\s*)(<!doctype[^>]*>)/i;

/**
 * Wrap the file so our policy is the first thing the parser sees. The CSP and referrer metas go into a
 * head we open ourselves, so nothing in the file (a comment that mentions <head>, a second head) can move
 * them. The file's own doctype is kept in front so quirks mode stays as the author wrote it.
 */
export function buildSrcdoc(source: string, scripts = false): string {
  const dt = DOCTYPE.exec(source);
  const rest = dt ? source.slice(dt[0].length) : source.replace(/^﻿/, "");
  const csp = previewCsp(scripts).replace(/"/g, "&quot;");
  return `${dt ? dt[2] : ""}<html><head><meta http-equiv="Content-Security-Policy" content="${csp}"><meta name="referrer" content="no-referrer"></head>${rest}`;
}

/* ---------- Assets that will not load ---------- */

export type AssetScan = { relative: number; insecure: number; examples: string[] };

const SCHEME = /^[a-z][a-z0-9+.-]*:/i;

function classify(raw: string): "relative" | "insecure" | "ok" {
  const v = raw.trim();
  if (v === "" || v.startsWith("#") || v.startsWith("//") || v.startsWith("{") || v.startsWith("<") || v.startsWith("${")) return "ok";
  if (/^(data|blob|https):/i.test(v)) return "ok";
  if (/^http:/i.test(v)) return "insecure";
  if (SCHEME.test(v)) return "ok"; // mailto:, tel:, javascript: are not loads
  return "relative";
}

/**
 * Count the files the page asks for that the preview cannot supply: relative paths (the upload has no
 * neighbours) and plain http (the policy allows https only). A heuristic read of the source, not a parser.
 */
export function scanAssets(source: string): AssetScan {
  const out: AssetScan = { relative: 0, insecure: 0, examples: [] };
  const seen = new Set<string>();
  const add = (value: string) => {
    const c = classify(value);
    if (c === "ok") return;
    const key = value.trim();
    if (seen.has(key)) return;
    seen.add(key);
    if (c === "relative") out.relative++;
    else out.insecure++;
    if (out.examples.length < 3) out.examples.push(key.length > 60 ? `${key.slice(0, 57)}...` : key);
  };
  const tag = /<(img|script|link|source|video|audio|embed|track|input)\b([^>]*)>/gi;
  let m: RegExpExecArray | null;
  while ((m = tag.exec(source))) {
    const name = m[1]!.toLowerCase();
    const attrs = m[2]!;
    const pick = (attr: string) => new RegExp(`\\b${attr}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i").exec(attrs);
    const attr = (a: string) => {
      const r = pick(a);
      return r ? (r[1] ?? r[2] ?? r[3] ?? "") : null;
    };
    if (name === "link") {
      const rel = (attr("rel") ?? "").toLowerCase();
      const href = attr("href");
      if (href !== null && /(stylesheet|icon|preload|modulepreload)/.test(rel)) add(href);
    } else if (name === "input") {
      const t = (attr("type") ?? "").toLowerCase();
      const s = attr("src");
      if (t === "image" && s !== null) add(s);
    } else {
      const s = attr("src");
      if (s !== null) add(s);
      const poster = attr("poster");
      if (poster !== null) add(poster);
      const set = attr("srcset");
      if (set) for (const part of set.split(",")) add(part.trim().split(/\s+/)[0] ?? "");
    }
  }
  const css = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s"']*))\s*\)/gi;
  while ((m = css.exec(source))) add(m[1] ?? m[2] ?? m[3] ?? "");
  return out;
}

/* ---------- Layout ---------- */

export type DevicePreset = { id: "auto" | "desktop" | "tablet" | "phone"; label: string; width: number | null };

export const DEVICE_PRESETS: DevicePreset[] = [
  { id: "auto", label: "Fit", width: null },
  { id: "desktop", label: "Desktop", width: 1280 },
  { id: "tablet", label: "Tablet", width: 768 },
  { id: "phone", label: "Phone", width: 390 },
];

/** The iframe's virtual width: the preset's, or the pane's own width when the preset is automatic. */
export const virtualWidth = (preset: DevicePreset, paneWidth: number) => Math.max(200, Math.round(preset.width ?? paneWidth));

/**
 * The iframe's virtual height. At the fit scale the page fills the pane; zooming then moves the pane's
 * view over this fixed viewport (the page still scrolls inside it).
 */
export function virtualHeight(paneHeight: number, fit: number): number {
  if (paneHeight <= 0 || fit <= 0) return 600;
  return Math.max(200, Math.round(paneHeight / fit));
}

export const SPLIT_MIN = 0.15;
export const SPLIT_MAX = 0.85;
export const clampRatio = (r: number) => clamp(Number.isFinite(r) ? r : 0.5, SPLIT_MIN, SPLIT_MAX);

/** Ratio after a divider key: arrows nudge by 2% (10% with Shift), Home and End go to the limits. Null for other keys. */
export function ratioForKey(ratio: number, key: string, shift: boolean, horizontal: boolean): number | null {
  const step = shift ? 0.1 : 0.02;
  const back = horizontal ? "ArrowLeft" : "ArrowUp";
  const fwd = horizontal ? "ArrowRight" : "ArrowDown";
  if (key === back) return clampRatio(ratio - step);
  if (key === fwd) return clampRatio(ratio + step);
  if (key === "Home") return SPLIT_MIN;
  if (key === "End") return SPLIT_MAX;
  return null;
}

/** Narrow containers stack the panes and use tabs. */
export const NARROW_BELOW = 760;
export const isNarrow = (width: number) => width > 0 && width < NARROW_BELOW;

/* ---------- Search ---------- */

export type Match = { line: number; start: number; end: number };

export const MAX_MATCHES = 5000;

/** Every case-insensitive hit of `query` in the lines, in order, capped. */
export function findMatches(lines: string[], query: string): Match[] {
  const q = query.toLowerCase();
  if (q === "") return [];
  const out: Match[] = [];
  for (let i = 0; i < lines.length && out.length < MAX_MATCHES; i++) {
    const hay = lines[i]!.toLowerCase();
    let at = hay.indexOf(q);
    while (at >= 0 && out.length < MAX_MATCHES) {
      out.push({ line: i, start: at, end: at + q.length });
      at = hay.indexOf(q, at + q.length);
    }
  }
  return out;
}

/** Next or previous match index, wrapping. */
export const stepMatch = (index: number, count: number, dir: 1 | -1) => (count === 0 ? 0 : (index + dir + count) % count);
