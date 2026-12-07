/*
 * Repeating tasks, the pure part: the choices the Repeat dialog offers and the plain-English line for a rule.
 * Weekdays are 0 = Monday .. 6 = Sunday, the same as the API.
 */

export type Unit = "day" | "week" | "month";

export type RuleShape = { every: number; unit: Unit | string; weekdays: number[] };

export const WEEKDAYS = [
  { value: 0, short: "Mon", long: "Monday" },
  { value: 1, short: "Tue", long: "Tuesday" },
  { value: 2, short: "Wed", long: "Wednesday" },
  { value: 3, short: "Thu", long: "Thursday" },
  { value: 4, short: "Fri", long: "Friday" },
  { value: 5, short: "Sat", long: "Saturday" },
  { value: 6, short: "Sun", long: "Sunday" },
] as const;

/** The quick choices. "custom" opens the full form. */
export const PRESETS = [
  { key: "none", label: "Doesn't repeat" },
  { key: "daily", label: "Every day", rule: { every: 1, unit: "day", weekdays: [] as number[] } },
  { key: "weekdays", label: "Every weekday (Mon to Fri)", rule: { every: 1, unit: "day", weekdays: [0, 1, 2, 3, 4] } },
  { key: "weekly", label: "Every week", rule: { every: 1, unit: "week", weekdays: [] as number[] } },
  { key: "monthly", label: "Every month", rule: { every: 1, unit: "month", weekdays: [] as number[] } },
  { key: "custom", label: "Custom..." },
] as const;

export type PresetKey = (typeof PRESETS)[number]["key"];

const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Which quick choice a saved rule corresponds to, or "custom". */
export function presetOf(r: RuleShape | null | undefined): PresetKey {
  if (!r) return "none";
  const wd = [...r.weekdays].sort((a, b) => a - b);
  for (const p of PRESETS) {
    if ("rule" in p && p.rule.every === r.every && p.rule.unit === r.unit && same(p.rule.weekdays, wd)) return p.key;
  }
  return "custom";
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/** "Every day", "Every day except Monday", "Every 2 weeks on Tue and Thu", "Every 3 months". */
export function describeRule(r: RuleShape): string {
  const wd = [...r.weekdays].sort((a, b) => a - b);
  const n = r.every;
  const unit = r.unit as Unit;
  if (unit === "day") {
    const base = n === 1 ? "Every day" : `Every ${n} days`;
    if (wd.length === 0) return base;
    if (same(wd, [0, 1, 2, 3, 4])) return n === 1 ? "Every weekday" : `${base}, weekdays only`;
    if (wd.length === 6) {
      const missing = WEEKDAYS.find((d) => !wd.includes(d.value));
      return `${base} except ${missing?.long ?? "one day"}`;
    }
    return `${base} on ${joinNames(wd.map((d) => WEEKDAYS[d]?.short ?? ""))}`;
  }
  if (unit === "week") {
    const base = n === 1 ? "Every week" : `Every ${n} weeks`;
    return wd.length ? `${base} on ${joinNames(wd.map((d) => WEEKDAYS[d]?.short ?? ""))}` : base;
  }
  return n === 1 ? "Every month" : `Every ${n} months`;
}

/** The most "every" each unit allows (the API enforces the same). */
export const MAX_EVERY: Record<Unit, number> = { day: 365, week: 52, month: 24 };

/** Local calendar date as YYYY-MM-DD (what the API's date fields take). */
export function ymd(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** A YYYY-MM-DD string as a local Date at noon (no time zone drift). */
export function fromYmd(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1, 12);
}
