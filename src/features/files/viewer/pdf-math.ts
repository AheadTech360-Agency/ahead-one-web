/* Pure helpers for the PDF viewer. */

export const PDF_MAX_PAGE_CSS_WIDTH = 1000;
export const PDF_MIN_ZOOM = 0.5;
export const PDF_MAX_ZOOM = 4;
/** Canvases larger than this many pixels are drawn at a lower resolution so zooming cannot exhaust memory. */
export const PDF_MAX_CANVAS_PIXELS = 16_000_000;

/** Scale that makes a page fill the width of the scroller (less gutters), never wider than a comfortable reading width. */
export function pdfFitScale(containerWidth: number, pageWidth: number, gutter = 32): number {
  if (pageWidth <= 0 || containerWidth <= 0) return 1;
  const w = Math.min(Math.max(containerWidth - gutter, 120), PDF_MAX_PAGE_CSS_WIDTH);
  return w / pageWidth;
}

export const clampZoom = (z: number) => Math.min(PDF_MAX_ZOOM, Math.max(PDF_MIN_ZOOM, z));

export const clampPage = (n: number, total: number) => (total < 1 ? 1 : Math.min(total, Math.max(1, Math.round(Number.isFinite(n) ? n : 1))));

/** The page being read: the last one whose top edge is above 35% of the way down the visible area. */
export function currentPage(tops: readonly number[], scrollTop: number, clientHeight: number): number {
  const line = scrollTop + clientHeight * 0.35;
  let page = 1;
  for (let i = 0; i < tops.length; i++) {
    if (tops[i]! <= line) page = i + 1;
    else break;
  }
  return page;
}

/** Resolution multiplier for a canvas: the device pixel ratio, lowered when the page is huge. */
export function outputScale(dpr: number, cssWidth: number, cssHeight: number): number {
  const wanted = Math.min(Math.max(dpr, 1), 2);
  const area = cssWidth * cssHeight * wanted * wanted;
  if (area <= PDF_MAX_CANVAS_PIXELS) return wanted;
  return Math.max(1, Math.sqrt(PDF_MAX_CANVAS_PIXELS / (cssWidth * cssHeight)));
}

export type PdfMatch = { page: number; k: number };

/** Indexes of the text runs of one page that contain the query (case-insensitive). */
export function matchingRuns(runs: readonly string[], query: string): number[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const out: number[] = [];
  runs.forEach((r, i) => {
    if (r.toLowerCase().includes(q)) out.push(i);
  });
  return out;
}

/** Step through a list of matches with wrap-around. */
export function stepMatch(active: number, total: number, dir: 1 | -1): number {
  if (total <= 0) return 0;
  return (active + dir + total) % total;
}

/** Split a text run into pieces, marking the parts that match the query (case-insensitive). */
export function splitByQuery(text: string, query: string): { text: string; hit: boolean }[] {
  const q = query.trim().toLowerCase();
  if (!q) return [{ text, hit: false }];
  const lower = text.toLowerCase();
  const out: { text: string; hit: boolean }[] = [];
  let at = 0;
  for (let i = lower.indexOf(q); i >= 0; i = lower.indexOf(q, at)) {
    if (i > at) out.push({ text: text.slice(at, i), hit: false });
    out.push({ text: text.slice(i, i + q.length), hit: true });
    at = i + q.length;
  }
  if (at < text.length) out.push({ text: text.slice(at), hit: false });
  return out.length ? out : [{ text, hit: false }];
}
