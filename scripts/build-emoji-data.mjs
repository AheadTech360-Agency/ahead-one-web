// Builds src/features/emoji/emoji-data.json from emojibase-data (a dev dependency; run: npm run build:emoji).
// Output is one compact array per group: [char, label, search terms, shortcode, 5 skin-tone variants (people only)].
// Emoji newer than MAX_VERSION are left out so none render as an empty box on common systems.
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const MAX_VERSION = 15.1;
const data = require("emojibase-data/en/data.json");
const codes = require("emojibase-data/en/shortcodes/github.json");

const groups = Array.from({ length: 10 }, () => []);
for (const e of data) {
  if (e.group === undefined || e.group === 2 || e.version > MAX_VERSION || e.version === 0) continue;
  const skins = (e.skins ?? []).filter((s) => typeof s.tone === "number").sort((a, b) => a.tone - b.tone).map((s) => s.emoji);
  const code = codes[e.hexcode];
  const sc = (Array.isArray(code) ? code : [code ?? ""]).find((c) => /^[a-z]/.test(c)) ?? "";
  // 👍 is written without the variation selector (it already shows as emoji); ❤️ keeps it. One canonical string per emoji.
  const char = e.emoji.endsWith("️") && /^\p{Emoji_Presentation}$/u.test(e.emoji.slice(0, -1)) ? e.emoji.slice(0, -1) : e.emoji;
  const terms = [...new Set((e.tags ?? []).filter((t) => !e.label.includes(t)))].join(" ");
  const row = [char, e.label, terms, sc];
  if (skins.length === 5) row.push(skins);
  groups[e.group].push(row);
}
const out = groups.map((g, i) => ({ g: i, e: g })).filter((x) => x.e.length);
writeFileSync(new URL("../src/features/emoji/emoji-data.json", import.meta.url), JSON.stringify(out));
console.log(out.map((x) => `${x.g}:${x.e.length}`).join(" "));
