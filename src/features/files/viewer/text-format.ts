/* Pure helpers for the text views: delimited tables and JSON. */

export type Table = { rows: string[][]; truncatedRows: boolean; truncatedCols: boolean };

export const MAX_TABLE_ROWS = 2000;
export const MAX_TABLE_COLS = 100;

/** Pick the delimiter from the file name, else by counting the first line. */
export function detectDelimiter(filename: string, text: string): string {
  if (/\.tsv$/i.test(filename)) return "\t";
  const first = text.slice(0, text.search(/\r?\n/) === -1 ? text.length : text.search(/\r?\n/));
  const counts = { ",": 0, "\t": 0, ";": 0 };
  for (const ch of first) if (ch in counts) counts[ch as keyof typeof counts]++;
  if (counts["\t"] > counts[","] && counts["\t"] >= counts[";"]) return "\t";
  if (counts[";"] > counts[","]) return ";";
  return ",";
}

/** RFC 4180 style parse: quoted fields, doubled quotes, newlines inside quotes. Stops after the row cap. */
export function parseDelimited(text: string, delimiter = ",", maxRows = MAX_TABLE_ROWS, maxCols = MAX_TABLE_COLS): Table {
  const src = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  let truncatedRows = false;
  let truncatedCols = false;
  const endField = () => {
    if (row.length < maxCols) row.push(field);
    else truncatedCols = true;
    field = "";
  };
  const endRow = () => {
    endField();
    rows.push(row);
    row = [];
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
      continue;
    }
    if (c === '"' && field === "") quoted = true;
    else if (c === delimiter) endField();
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      endRow();
      if (rows.length >= maxRows) {
        truncatedRows = i < src.length - 1 && src.slice(i + 1).trim() !== "";
        return { rows, truncatedRows, truncatedCols };
      }
    } else field += c;
  }
  if (field !== "" || row.length > 0) endRow();
  return { rows, truncatedRows, truncatedCols };
}

/** Pretty-print JSON; returns the original text when it does not parse. */
export function prettyJson(text: string): { text: string; valid: boolean } {
  try {
    return { text: JSON.stringify(JSON.parse(text), null, 2), valid: true };
  } catch {
    return { text, valid: false };
  }
}

export const lineCount = (text: string) => (text === "" ? 0 : text.split("\n").length);
