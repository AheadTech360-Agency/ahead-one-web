"use client";

import { CheckCircle2, CircleAlert, RotateCw } from "lucide-react";
import { useMemo, useState } from "react";
import { errorMessage } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { useWorkspace } from "@/lib/workspace";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";
import { useCompletedTasks } from "../completed-api";
import {
  MONTH_DAYS,
  allTimeLabel,
  completionCounts,
  countsAreExact,
  dailySeries,
  formatClock,
  groupByDay,
} from "../lib/completed";
import { MyTaskRow } from "./my-task-row";

const STEP = 50;

/** My tasks > Completed: counts, a 14 day sparkline, and every finished task by day and time. */
export function CompletedTab() {
  const { workspaceId } = useWorkspace();
  const q = useCompletedTasks(workspaceId, MONTH_DAYS);
  const [shown, setShown] = useState(STEP);
  const now = new Date();

  const view = useMemo(() => {
    const at = new Date();
    return {
      counts: completionCounts(q.items, at),
      series: dailySeries(q.items, at, 14),
      groups: groupByDay(q.items.slice(0, shown), at),
    };
  }, [q.items, shown]);

  if (q.isPending) return <CompletedSkeleton />;
  if (q.isError && q.data === undefined) {
    return (
      <EmptyState
        tone="danger"
        icon={CircleAlert}
        title="Your completed tasks didn't load"
        description={errorMessage(q.error)}
        action={
          <Button onClick={() => void q.refetch()}>
            <RotateCw aria-hidden /> Try again
          </Button>
        }
      />
    );
  }
  if (q.items.length === 0 && !q.filling && !q.hasNextPage) {
    return <EmptyState icon={CheckCircle2} title="Nothing completed yet" description="Finished tasks show up here with the day and time." />;
  }

  const exact = countsAreExact({ hasNext: Boolean(q.hasNextPage), items: q.loaded, now, days: MONTH_DAYS }) && !q.filling;
  const plus = (n: number) => (exact ? String(n) : `${n}+`);
  const { counts, series, groups } = view;
  const more = shown < q.items.length || Boolean(q.hasNextPage);
  const stats = [
    { label: "Today", value: plus(counts.today) },
    { label: "This week", value: plus(counts.week) },
    { label: "This month", value: plus(counts.month) },
    { label: "All time", value: allTimeLabel(counts.loaded, !q.hasNextPage) },
  ];

  function showMore() {
    setShown((n) => n + STEP);
    if (shown + STEP > q.items.length && q.hasNextPage && !q.isFetchingNextPage) void q.fetchNextPage();
  }

  return (
    <div className="flex flex-col gap-6 pt-2">
      <section aria-label="Completed summary" className="grid grid-cols-2 gap-3 lg:grid-cols-12">
        {stats.map((s) => (
          <div key={s.label} className="flex min-h-[88px] flex-col justify-between rounded-md bg-surface-sunken p-4 lg:col-span-2">
            <p className="text-13 text-fg-muted">{s.label}</p>
            <p className="figure text-[26px] font-medium leading-8 tracking-[-0.02em] text-fg tabular" data-testid={`stat-${s.label}`}>
              {s.value}
            </p>
          </div>
        ))}
        <Sparkline series={series} className="col-span-2 lg:col-span-4" />
      </section>
      {!exact && (
        <p className="-mt-3 text-12 text-fg-muted" role="status">
          {q.filling ? "Still loading your history." : "Showing the most recent history. Older completions are not counted."}
        </p>
      )}

      <div className="flex flex-col gap-5">
        {groups.map((g) => (
          <section key={g.key} aria-label={g.label}>
            <h2 className="flex items-center gap-2 px-3 pb-1 text-13 font-semibold text-fg">
              {g.label}
              <span className="text-12 font-normal text-fg-faint tabular">{g.items.length}</span>
            </h2>
            <ul className="divide-y divide-border-subtle border-y border-border-subtle">
              {g.items.map((t) => (
                <MyTaskRow key={t.task.id} item={t} doneAt={formatClock(t.task.completed_at as string)} />
              ))}
            </ul>
          </section>
        ))}
        {q.filling && q.items.length === 0 && <CompletedSkeleton listOnly />}
      </div>
      {more && (
        <div className="flex justify-center">
          <Button variant="secondary" loading={q.isFetchingNextPage} onClick={showMore}>
            Show more
          </Button>
        </div>
      )}
    </div>
  );
}

/** Completions per day over the last 14 days, today on the right. */
function Sparkline({ series, className }: { series: { key: string; label: string; count: number }[]; className?: string }) {
  const max = Math.max(1, ...series.map((d) => d.count));
  const total = series.reduce((n, d) => n + d.count, 0);
  return (
    <div className={cn("flex min-h-[88px] flex-col justify-between rounded-md bg-surface-sunken p-4", className)}>
      <p className="text-13 text-fg-muted">
        Last 14 days <span className="text-fg-faint tabular">({total})</span>
      </p>
      <ol className="flex h-10 items-end gap-1" aria-label="Tasks completed per day, last 14 days">
        {series.map((d) => (
          <li
            key={d.key}
            className="flex h-full flex-1 items-end"
            title={`${d.label}: ${d.count}`}
            aria-label={`${d.label}: ${d.count} completed`}
          >
            <span
              aria-hidden
              className={cn("block w-full rounded-[3px]", d.count ? "bg-green" : "bg-border")}
              style={{ height: d.count ? `${Math.max(12, (d.count / max) * 100)}%` : "3px" }}
            />
          </li>
        ))}
      </ol>
    </div>
  );
}

function CompletedSkeleton({ listOnly = false }: { listOnly?: boolean }) {
  return (
    <div role="status" aria-label="Loading completed tasks" className="flex flex-col gap-6 pt-2">
      {!listOnly && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-12">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[88px] lg:col-span-2" />
          ))}
          <Skeleton className="col-span-2 h-[88px] lg:col-span-4" />
        </div>
      )}
      <div className="divide-y divide-border-subtle">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="flex min-h-12 items-center gap-3 px-3">
            <Skeleton className="size-2.5 rounded-full" />
            <div className="flex flex-1 flex-col gap-1.5">
              <Skeleton className="h-3" style={{ width: `${35 + ((i * 13) % 30)}%` }} />
              <Skeleton className="h-2.5 w-32" />
            </div>
            <Skeleton className="h-3 w-14" />
          </div>
        ))}
      </div>
    </div>
  );
}
