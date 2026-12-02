/*
 * The Completed tab: what a person finished, and when.
 *
 * The API lists done tasks by last update, not by completion, so everything here works on what is loaded:
 * re-sort by completed_at, count per window in the user's local time, and say honestly when paging stopped
 * before the history ran out.
 */

import type { MyTask } from "@/lib/api/types";

const DAY_MS = 24 * 60 * 60 * 1000;

/** The most pages the Completed tab and the Home figure will pull. */
export const MAX_COMPLETED_PAGES = 10;
/** Month counts need the last 31 days; the tab loads back this far. */
export const MONTH_DAYS = 31;
/** The Home figure only needs this week. */
export const WEEK_DAYS = 8;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar day, "2026-12-02". */
export function localDayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const startOfLocalDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addLocalDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Monday of the week that contains `d`, local midnight. */
export function startOfWeek(d: Date): Date {
  return addLocalDays(startOfLocalDay(d), -((d.getDay() + 6) % 7));
}

/** When the task was finished, in ms; null when the API gave no completion time. */
export function completedMs(t: MyTask): number | null {
  const at = t.task.completed_at;
  if (!at) return null;
  const ms = new Date(at).getTime();
  return Number.isNaN(ms) ? null : ms;
}

/** Done tasks with a completion time, newest completion first. */
export function sortByCompletion(items: readonly MyTask[]): MyTask[] {
  return items
    .map((t) => ({ t, ms: completedMs(t) }))
    .filter((x): x is { t: MyTask; ms: number } => x.ms !== null)
    .sort((a, b) => b.ms - a.ms)
    .map((x) => x.t);
}

/** "3:42 PM" in local time. */
export function formatClock(iso: string): string {
  const d = new Date(iso);
  const h = d.getHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${pad(d.getMinutes())} ${h < 12 ? "AM" : "PM"}`;
}

/** "Today", "Yesterday", "Tue 24 Nov" (the year is added for another year). */
export function dayHeading(day: Date, now: Date): string {
  const key = localDayKey(day);
  if (key === localDayKey(now)) return "Today";
  if (key === localDayKey(addLocalDays(now, -1))) return "Yesterday";
  const base = `${WEEKDAYS[day.getDay()]} ${day.getDate()} ${MONTHS[day.getMonth()]}`;
  return day.getFullYear() === now.getFullYear() ? base : `${base} ${day.getFullYear()}`;
}

export type DayGroup = { key: string; label: string; items: MyTask[] };

/** Groups tasks by the local day they were completed, newest first. Input is sorted here, so order is safe. */
export function groupByDay(items: readonly MyTask[], now: Date): DayGroup[] {
  const groups: DayGroup[] = [];
  for (const t of sortByCompletion(items)) {
    const d = new Date(completedMs(t) as number);
    const key = localDayKey(d);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(t);
    else groups.push({ key, label: dayHeading(d, now), items: [t] });
  }
  return groups;
}

export type CompletionCounts = { today: number; week: number; month: number; loaded: number };

/** Counts for today, this calendar week (Monday on), this calendar month, and everything loaded. */
export function completionCounts(items: readonly MyTask[], now: Date): CompletionCounts {
  const today = startOfLocalDay(now).getTime();
  const week = startOfWeek(now).getTime();
  const month = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const out: CompletionCounts = { today: 0, week: 0, month: 0, loaded: 0 };
  for (const t of items) {
    const ms = completedMs(t);
    if (ms === null) continue;
    out.loaded += 1;
    if (ms >= today) out.today += 1;
    if (ms >= week) out.week += 1;
    if (ms >= month) out.month += 1;
  }
  return out;
}

export type DayCount = { key: string; label: string; date: Date; count: number };

/** One entry per day for the last `days` days, oldest first, today last; days with nothing are zero. */
export function dailySeries(items: readonly MyTask[], now: Date, days = 14): DayCount[] {
  const first = addLocalDays(startOfLocalDay(now), -(days - 1));
  const out: DayCount[] = Array.from({ length: days }, (_, i) => {
    const date = addLocalDays(first, i);
    return { key: localDayKey(date), label: dayHeading(date, now), date, count: 0 };
  });
  const byKey = new Map(out.map((d) => [d.key, d]));
  for (const t of items) {
    const ms = completedMs(t);
    if (ms === null) continue;
    const hit = byKey.get(localDayKey(new Date(ms)));
    if (hit) hit.count += 1;
  }
  return out;
}

/**
 * Whether the loaded pages already reach back past `days` days. Pages come newest-update first and a task is
 * never completed after its last update, so once the oldest update is older than the cutoff nothing further
 * down can have been completed inside the window.
 */
export function reachedWindow(items: readonly MyTask[], now: Date, days: number): boolean {
  const cutoff = now.getTime() - days * DAY_MS;
  for (const t of items) {
    const ms = new Date(t.task.updated_at).getTime();
    if (!Number.isNaN(ms) && ms < cutoff) return true;
  }
  return false;
}

/** Whether another page is worth fetching for a window of `days` days. */
export function wantsMore(opts: { hasNext: boolean; pages: number; items: readonly MyTask[]; now: Date; days: number }): boolean {
  return opts.hasNext && opts.pages < MAX_COMPLETED_PAGES && !reachedWindow(opts.items, opts.now, opts.days);
}

/** "40" when the history was loaded in full, "40+" when paging stopped first. */
export function allTimeLabel(loaded: number, complete: boolean): string {
  return complete ? String(loaded) : `${loaded}+`;
}

/**
 * Whether the counts for a window are exact: yes once the loaded pages reach past it or ran out of history.
 * Otherwise they are a floor and the UI says "at least".
 */
export function countsAreExact(opts: { hasNext: boolean; items: readonly MyTask[]; now: Date; days: number }): boolean {
  return !opts.hasNext || reachedWindow(opts.items, opts.now, opts.days);
}
