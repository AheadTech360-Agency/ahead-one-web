"use client";

import { CircleAlert, FolderKanban, Users } from "lucide-react";
import { useState } from "react";
import type { BreakdownGroup, BreakdownItem } from "@/lib/api/types";
import { errorMessage } from "@/lib/api/client";
import { cn } from "@/lib/utils";
import { Avatar } from "@/ui/avatar";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";
import { useTeamBreakdown } from "../api";
import { formatCount } from "../lib/logic";

export type BreakdownBy = "project" | "member";

const col = "grid grid-cols-[minmax(0,1fr)_52px_64px_52px] items-center gap-2 sm:gap-3";

/** Segmented switch: the usual overview, or the numbers per project / per member. */
export function BreakdownSwitch({ value, onChange }: { value: BreakdownBy | "overview"; onChange: (v: BreakdownBy | "overview") => void }) {
  const opts: { id: BreakdownBy | "overview"; label: string }[] = [
    { id: "overview", label: "Overview" },
    { id: "project", label: "By project" },
    { id: "member", label: "By member" },
  ];
  return (
    <div role="radiogroup" aria-label="Dashboard layout" className="inline-flex rounded-md border border-border bg-surface p-0.5">
      {opts.map((o) => {
        const on = value === o.id;
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.id)}
            className={cn(
              "h-8 rounded-[3px] px-3.5 text-13 font-medium outline-none transition-colors duration-[var(--dur-fast)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
              on ? "bg-navy-deep text-white" : "text-fg-muted hover:bg-hover",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Figures({ open, overdue, done, strong }: { open: number; overdue: number; done: number; strong?: boolean }) {
  return (
    <>
      <span role="cell" className={cn("text-right text-13 tabular", strong ? "font-semibold text-fg" : "text-fg")}>
        {formatCount(open)}
      </span>
      <span role="cell" className={cn("text-right text-13 tabular", overdue > 0 ? "font-medium text-danger" : "text-fg-faint")}>
        {formatCount(overdue)}
      </span>
      <span role="cell" className="text-right text-13 tabular text-fg-muted">
        {formatCount(done)}
      </span>
    </>
  );
}

function Head({ first }: { first: string }) {
  return (
    <div role="row" className={cn(col, "border-b border-border-subtle px-4 py-2 text-11 font-medium uppercase tracking-[0.04em] text-fg-faint")}>
      <span role="columnheader">{first}</span>
      <span role="columnheader" className="text-right">
        Open
      </span>
      <span role="columnheader" className="text-right">
        Overdue
      </span>
      <span role="columnheader" className="text-right">
        Done 7d
      </span>
    </div>
  );
}

function Line({ item }: { item: BreakdownItem }) {
  return (
    <li role="row" className={cn(col, "border-b border-border-subtle py-2 pl-9 pr-4 last:border-b-0")}>
      <span role="cell" className="flex min-w-0 items-center gap-2.5">
        {item.user ? <Avatar user={item.user} size="sm" decorative /> : <span aria-hidden className="size-2.5 shrink-0 rounded-[2px]" style={{ backgroundColor: item.color || "var(--border-strong)" }} />}
        <span className="truncate text-13 text-fg">{item.name}</span>
      </span>
      <Figures open={item.open} overdue={item.overdue} done={item.done_7d} />
    </li>
  );
}

function Block({ group, by, defaultOpen }: { group: BreakdownGroup; by: BreakdownBy; defaultOpen: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const expandable = group.items.length > 0;
  return (
    <section aria-label={group.name} className="rounded-md border border-border bg-surface">
      <button
        type="button"
        onClick={() => expandable && setOpen((o) => !o)}
        aria-expanded={expandable ? open : undefined}
        className={cn(col, "w-full px-4 py-3 text-left outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring", expandable && "hover:bg-hover")}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          {group.user ? <Avatar user={group.user} size="sm" decorative /> : <span aria-hidden className="size-3 shrink-0 rounded-[2px]" style={{ backgroundColor: group.color || "var(--border-strong)" }} />}
          <span className="min-w-0">
            <span className="block truncate text-13 font-semibold text-fg">{group.name}</span>
            {by === "project" && group.unassigned_open > 0 && <span className="block text-12 text-fg-muted">{formatCount(group.unassigned_open)} unassigned</span>}
          </span>
        </span>
        <Figures open={group.open} overdue={group.overdue} done={group.done_7d} strong />
      </button>
      {open && expandable && (
        <div role="table" aria-label={by === "project" ? `People on ${group.name}` : `Projects of ${group.name}`} className="border-t border-border-subtle">
          <ul className="m-0 list-none p-0">
            {group.items.map((i) => (
              <Line key={i.id} item={i} />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export function BreakdownView({ ws, by, spaceId }: { ws: string | undefined; by: BreakdownBy; spaceId: string | undefined }) {
  const q = useTeamBreakdown(ws, by, spaceId, true);
  if (q.isPending) return <Skeleton className="h-64 w-full" />;
  if (q.isError && !q.data) {
    return <EmptyState tone="danger" icon={CircleAlert} title="This view didn't load" description={errorMessage(q.error)} action={<Button onClick={() => void q.refetch()}>Try again</Button>} />;
  }
  const groups = q.data?.groups ?? [];
  if (groups.length === 0) {
    return by === "project" ? (
      <EmptyState compact icon={FolderKanban} title="No projects yet" description="Projects you can access show here with the people working on them." />
    ) : (
      <EmptyState compact icon={Users} title="No open work is assigned" description="People show here as soon as they have tasks." />
    );
  }
  return (
    <div className={cn("flex flex-col gap-3", q.isPlaceholderData && "opacity-60 transition-opacity")}>
      <p className="text-12 text-fg-muted">{by === "project" ? "Every project with the people working on it. Open one to see who carries what." : "Every person with the projects they carry. Open one to see where their tasks are."}</p>
      <Head first={by === "project" ? "Project" : "Member"} />
      {groups.map((g, i) => (
        <Block key={g.id} group={g} by={by} defaultOpen={i === 0} />
      ))}
    </div>
  );
}
