import { cn } from "@/lib/utils";
import type { TeamTotals } from "@/lib/api/types";
import { formatCount, weekDelta } from "../lib/logic";
import type { ListHandlers } from "../lib/task-lists";
import { DeltaChip } from "./primitives";

type Item = { key: string; label: string; value: number; caption: React.ReactNode; tone?: "danger" | "good" };

function items(t: TeamTotals, scoped: boolean, what: "client" | "project"): Item[] {
  const d = weekDelta(t.completed_7d, t.completed_prev_7d);
  return [
    { key: "open", label: "Open tasks", value: t.open_tasks, caption: scoped ? `In this ${what}` : "Across all clients" },
    {
      key: "overdue",
      label: "Overdue",
      value: t.overdue_tasks,
      tone: t.overdue_tasks > 0 ? "danger" : undefined,
      caption: t.overdue_tasks > 0 ? "Past their due date" : "Nothing late",
    },
    {
      key: "done",
      label: "Completed this week",
      value: t.completed_7d,
      tone: t.completed_7d > 0 ? "good" : undefined,
      caption: <DeltaChip delta={d} />,
    },
    { key: "projects", label: "Active projects", value: t.active_projects, caption: `${t.members} ${t.members === 1 ? "member" : "members"}` },
  ];
}

const figure = "figure font-medium tracking-[-0.02em] tabular";

/** The whole tile is the click target: an invisible button over it keeps the label and figure readable as text. */
function Hit({ k, lists }: { k: Item; lists: ListHandlers | undefined }) {
  if (!lists) return null;
  const go = () => (k.key === "projects" ? lists.projects() : lists.kpi(k.key as "open" | "overdue" | "done"));
  return (
    <button
      type="button"
      onClick={go}
      aria-label={k.key === "projects" ? `${k.label}: ${k.value}. Show the projects` : `${k.label}: ${k.value}. Open the full list`}
      className="absolute inset-0 rounded-[inherit] outline-none transition-colors duration-[var(--dur-fast)] hover:bg-hover/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    />
  );
}
const toneClass = (tone: Item["tone"], v: number) =>
  tone === "danger" ? "text-danger-text" : tone === "good" ? "text-success-text" : v === 0 ? "text-fg-faint" : "text-fg";

/** Operations board: one ruled strip of four figures. Compact, scannable left to right. */
export function KpiStrip({ totals, scoped, what = "client", className, lists }: { totals: TeamTotals; scoped: boolean; what?: "client" | "project"; className?: string; lists?: ListHandlers }) {
  return (
    <dl className={cn("m-0 grid grid-cols-2 overflow-hidden rounded-md border border-border bg-surface lg:grid-cols-4", className)}>
      {items(totals, scoped, what).map((k, i) => (
        <div key={k.key} className={cn("relative flex min-h-[104px] flex-col justify-between p-4", i % 2 === 1 && "border-l border-border-subtle", i >= 2 && "border-t border-border-subtle lg:border-t-0", i > 0 && "lg:border-l lg:border-border-subtle")}>
          <dt className="text-12 font-medium text-fg-muted">{k.label}</dt>
          <dd className="m-0">
            <span className={cn(figure, "block text-[32px] leading-9", toneClass(k.tone, k.value))}>{formatCount(k.value)}</span>
            <span className="block truncate text-12 text-fg-muted">{k.caption}</span>
          </dd>
          <Hit k={k} lists={lists} />
        </div>
      ))}
    </dl>
  );
}

/** Executive overview: tonal tiles on a 2x2 grid beside the trend. */
export function KpiTiles({ totals, scoped, what = "client", className, lists }: { totals: TeamTotals; scoped: boolean; what?: "client" | "project"; className?: string; lists?: ListHandlers }) {
  return (
    <dl className={cn("m-0 grid grid-cols-2 gap-3", className)}>
      {items(totals, scoped, what).map((k) => (
        <div key={k.key} className="relative flex min-h-[112px] flex-col justify-between rounded-md bg-surface-sunken p-4">
          <dt className="text-12 font-medium text-fg-muted">{k.label}</dt>
          <dd className="m-0">
            <span className={cn(figure, "block text-[30px] leading-9", toneClass(k.tone, k.value))}>{formatCount(k.value)}</span>
            <span className="block truncate text-12 text-fg-muted">{k.caption}</span>
          </dd>
          <Hit k={k} lists={lists} />
        </div>
      ))}
    </dl>
  );
}
