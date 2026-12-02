/*
 * pdf.js is large, so it loads only when someone opens a PDF, and its worker is a separate file the
 * bundler emits next to the page. Nothing here runs on the server.
 */

type Pdfjs = typeof import("pdfjs-dist");

let loading: Promise<Pdfjs> | null = null;

export function loadPdfjs(): Promise<Pdfjs> {
  loading ??= import("pdfjs-dist")
    .then((m) => {
      if (!m.GlobalWorkerOptions.workerPort) {
        m.GlobalWorkerOptions.workerPort = new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
      }
      return m;
    })
    .catch((e) => {
      loading = null;
      throw e;
    });
  return loading;
}
