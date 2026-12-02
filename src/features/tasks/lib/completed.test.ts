import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_COMPLETED_PAGES,
  allTimeLabel,
  completionCounts,
  countsAreExact,
  dailySeries,
  dayHeading,
  formatClock,
  groupByDay,
  localDayKey,
  reachedWindow,
  sortByCompletion,
  startOfWeek,
  wantsMore,
} from "./completed.ts";

// Wednesday 2 Dec 2026, 15:00 local.
const NOW = new Date(2026, 11, 2, 15, 0, 0);
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).toISOString();
const mt = (id: string, completed: string | null, updated?: string) =>
  ({ task: { id, title: id, completed_at: completed, updated_at: updated ?? completed ?? at(2026, 12, 1) }, project_name: "P", list_name: "L" }) as never;
const ids = (items: unknown[]) => items.map((t) => (t as { task: { id: string } }).task.id);

describe("completion order", () => {
  it("sorts newest completion first and drops tasks without a completion time", () => {
    const out = sortByCompletion([mt("a", at(2026, 12, 1)), mt("b", null), mt("c", at(2026, 12, 2, 9)), mt("d", at(2026, 11, 20))]);
    assert.deepEqual(ids(out), ["c", "a", "d"]);
  });
});

describe("day headings and clock", () => {
  it("Today, Yesterday, then weekday day month", () => {
    assert.equal(dayHeading(new Date(2026, 11, 2), NOW), "Today");
    assert.equal(dayHeading(new Date(2026, 11, 1), NOW), "Yesterday");
    assert.equal(dayHeading(new Date(2026, 10, 24), NOW), "Tue 24 Nov");
  });
  it("adds the year for another year", () => {
    assert.equal(dayHeading(new Date(2025, 11, 24), NOW), "Wed 24 Dec 2025");
  });
  it("formats 12 hour local time", () => {
    assert.equal(formatClock(at(2026, 12, 2, 15, 42)), "3:42 PM");
    assert.equal(formatClock(at(2026, 12, 2, 0, 5)), "12:05 AM");
    assert.equal(formatClock(at(2026, 12, 2, 12, 0)), "12:00 PM");
  });
});

describe("grouping by day", () => {
  it("groups by local day, newest first, even when the API order was by update", () => {
    const groups = groupByDay([mt("old", at(2026, 11, 24, 10)), mt("t1", at(2026, 12, 2, 9)), mt("y", at(2026, 12, 1, 16)), mt("t2", at(2026, 12, 2, 14))], NOW);
    assert.deepEqual(groups.map((g) => g.label), ["Today", "Yesterday", "Tue 24 Nov"]);
    assert.deepEqual(ids(groups[0].items), ["t2", "t1"]);
  });
  it("is empty for nothing", () => assert.deepEqual(groupByDay([], NOW), []));
  it("splits a day at local midnight", () => {
    const groups = groupByDay([mt("a", at(2026, 12, 1, 23, 59)), mt("b", at(2026, 12, 2, 0, 1))], NOW);
    assert.deepEqual(groups.map((g) => g.label), ["Today", "Yesterday"]);
  });
});

describe("counts per window", () => {
  const items = [
    mt("a", at(2026, 12, 2, 9)), // today
    mt("b", at(2026, 12, 1, 9)), // Tue, this week
    mt("c", at(2026, 11, 30, 9)), // Mon, this week, last month
    mt("d", at(2026, 11, 29, 9)), // Sun, previous week
    mt("e", at(2026, 11, 10, 9)), // last month
    mt("f", null),
  ];
  it("counts today, this calendar week (Monday on), this month, and all loaded", () => {
    assert.deepEqual(completionCounts(items, NOW), { today: 1, week: 3, month: 2, loaded: 5 });
  });
  it("week starts on Monday", () => assert.equal(localDayKey(startOfWeek(NOW)), "2026-11-30"));
  it("a Sunday belongs to the week that began the Monday before", () => assert.equal(localDayKey(startOfWeek(new Date(2026, 11, 6))), "2026-11-30"));
});

describe("14 day series", () => {
  it("has 14 entries ending today, zero filled", () => {
    const s = dailySeries([mt("a", at(2026, 12, 2, 9)), mt("b", at(2026, 12, 2, 10)), mt("c", at(2026, 11, 20, 8)), mt("old", at(2026, 11, 1))], NOW);
    assert.equal(s.length, 14);
    assert.equal(s[13].key, "2026-12-02");
    assert.equal(s[13].count, 2);
    assert.equal(s[0].key, "2026-11-19");
    assert.equal(s.find((d) => d.key === "2026-11-20")?.count, 1);
    assert.equal(s.reduce((n, d) => n + d.count, 0), 3);
    assert.equal(s[12].label, "Yesterday");
  });
});

describe("paging honesty", () => {
  const recent = [mt("a", at(2026, 12, 1))];
  const old = [mt("a", at(2026, 12, 1)), mt("z", at(2026, 10, 1))];
  it("reached once something was last updated before the cutoff", () => {
    assert.equal(reachedWindow(recent, NOW, 30), false);
    assert.equal(reachedWindow(old, NOW, 30), true);
  });
  it("uses the update time, since the API sorts by update", () => {
    assert.equal(reachedWindow([mt("a", at(2026, 10, 1), at(2026, 12, 1))], NOW, 30), false);
  });
  it("keeps paging while there is more, the window is open and pages remain", () => {
    assert.equal(wantsMore({ hasNext: true, pages: 1, items: recent, now: NOW, days: 31 }), true);
    assert.equal(wantsMore({ hasNext: false, pages: 1, items: recent, now: NOW, days: 31 }), false);
    assert.equal(wantsMore({ hasNext: true, pages: 1, items: old, now: NOW, days: 31 }), false);
    assert.equal(wantsMore({ hasNext: true, pages: MAX_COMPLETED_PAGES, items: recent, now: NOW, days: 31 }), false);
  });
  it("labels the all-time number with a plus when history is incomplete", () => {
    assert.equal(allTimeLabel(40, true), "40");
    assert.equal(allTimeLabel(40, false), "40+");
  });
  it("counts are exact when history ran out or the window was passed", () => {
    assert.equal(countsAreExact({ hasNext: false, items: recent, now: NOW, days: 31 }), true);
    assert.equal(countsAreExact({ hasNext: true, items: old, now: NOW, days: 31 }), true);
    assert.equal(countsAreExact({ hasNext: true, items: recent, now: NOW, days: 31 }), false);
  });
});
