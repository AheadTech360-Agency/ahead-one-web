/*
 * Which view a file gets. Pure, so the choice is unit tested. The API only ever serves documents as
 * downloads, so "in app" here means fetched by the page and drawn by us, never sent to a third party.
 */

export type ViewerKind =
  | "image"
  | "pdf"
  | "media"
  | "markdown"
  | "csv"
  | "json"
  | "code"
  | "text"
  | "office"
  | "html"
  | "other";

/** Largest text file drawn inline. Bigger ones offer a download. */
export const TEXT_LIMIT_BYTES = 1024 * 1024;

const CODE_EXT = new Set([
  "js", "mjs", "cjs", "jsx", "ts", "tsx", "css", "scss", "less", "py", "rb", "php", "go", "rs", "java", "kt", "swift",
  "c", "h", "cpp", "hpp", "cs", "sh", "bash", "zsh", "ps1", "sql", "yml", "yaml", "toml", "ini", "xml", "liquid", "vue", "svelte",
]);
const TEXT_EXT = new Set(["txt", "log", "text", "conf", "env", "gitignore"]);
const OFFICE_EXT = new Set(["doc", "docx", "xls", "xlsx", "ppt", "pptx", "rtf", "odt", "ods", "odp", "pages", "numbers", "key"]);

export function extensionOf(filename: string): string {
  const i = filename.lastIndexOf(".");
  return i < 0 || i === filename.length - 1 ? "" : filename.slice(i + 1).toLowerCase();
}

const baseMime = (mime: string) => mime.split(";")[0]!.trim().toLowerCase();

export function viewerKind(mime: string, filename = ""): ViewerKind {
  const m = baseMime(mime);
  const ext = extensionOf(filename);
  if (m.startsWith("image/")) return "image";
  if (m.startsWith("video/") || m.startsWith("audio/")) return "media";
  if (m === "application/pdf" || ext === "pdf") return "pdf";
  if (m === "text/html" || m === "application/xhtml+xml" || ext === "html" || ext === "htm") return "html";
  if (m === "application/json" || m.endsWith("+json") || ext === "json") return "json";
  if (m === "text/csv" || m === "text/tab-separated-values" || ext === "csv" || ext === "tsv") return "csv";
  if (m === "text/markdown" || m === "text/x-markdown" || ext === "md" || ext === "markdown") return "markdown";
  if (
    m.includes("word") ||
    m.includes("excel") ||
    m.includes("spreadsheet") ||
    m.includes("powerpoint") ||
    m.includes("presentation") ||
    m === "application/rtf" ||
    OFFICE_EXT.has(ext)
  )
    return "office";
  if (CODE_EXT.has(ext) || m === "application/javascript" || m === "text/javascript" || m === "application/xml" || m === "text/xml") return "code";
  if (m.startsWith("text/") || TEXT_EXT.has(ext)) return "text";
  return "other";
}

/** Kinds this viewer draws itself (HTML included, in a sandbox). Used to decide whether a chip offers Preview. */
export function canPreview(mime: string, filename = ""): boolean {
  const k = viewerKind(mime, filename);
  return k === "image" || k === "pdf" || k === "markdown" || k === "csv" || k === "json" || k === "code" || k === "text" || k === "html";
}

export const isTextKind = (k: ViewerKind) => k === "markdown" || k === "csv" || k === "json" || k === "code" || k === "text";

/** True when a text file is too large to draw inline. */
export const overTextLimit = (sizeBytes: number) => sizeBytes > TEXT_LIMIT_BYTES;

/** A short, human name for the type, for the info card. */
export function kindLabel(mime: string, filename = ""): string {
  const ext = extensionOf(filename);
  switch (viewerKind(mime, filename)) {
    case "image":
      return "Image";
    case "pdf":
      return "PDF document";
    case "media":
      return mime.startsWith("audio/") ? "Audio" : "Video";
    case "markdown":
      return "Markdown";
    case "csv":
      return ext === "tsv" ? "TSV table" : "CSV table";
    case "json":
      return "JSON";
    case "code":
      return ext ? `${ext.toUpperCase()} file` : "Code";
    case "text":
      return "Text";
    case "office": {
      if (ext.startsWith("doc") || mime.includes("word")) return "Word document";
      if (ext.startsWith("xls") || mime.includes("sheet") || mime.includes("excel")) return "Excel workbook";
      if (ext.startsWith("ppt") || mime.includes("presentation") || mime.includes("powerpoint")) return "PowerPoint deck";
      return "Office document";
    }
    case "html":
      return "HTML file";
    default:
      return ext ? `${ext.toUpperCase()} file` : "File";
  }
}
