"use client";

import { CircleAlert, ListPlus, Search, X } from "lucide-react";
import { useEffect, useMemo } from "react";
import { errorMessage } from "@/lib/api/client";
import { useStoredState } from "@/lib/hooks/use-stored-state";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Input } from "@/ui/input";
import type { ScopeData } from "../lib/use-scope-data";
import { useScopeTasks } from "../lib/use-scope-data";
import { filterTasksByText } from "../lib/text-filter";
import { useTaskFilters } from "../lib/use-task-filters";
import { BoardSkeletonColumns, BoardView } from "./board-view";
import { CalendarView } from "./calendar-view";
import { ListView, ListViewSkeleton } from "./list-view";
import { FiltersBar, ViewSwitcher, type ViewKind } from "./toolbar";

/** View switcher, filters and the chosen view for a list or a whole project. */
export function TaskViews({
  data,
  onCreate,
  views,
  defaultView = "board",
  search,
  emptyTitle,
  emptyDescription,
}: {
  data: ScopeData;
  onCreate?: () => void;
  /** Which views to offer (all by default). */
  views?: readonly ViewKind[];
  defaultView?: ViewKind;
  /** A title search box, filtered here on the loaded tasks. */
  search?: { value: string; onChange: (v: string) => void };
  emptyTitle?: string;
  emptyDescription?: string;
}) {
  const { scope } = data;
  const [stored, setView] = useStoredState<ViewKind>(`ahead-one.view.${scope.kind}.${scope.id}`, defaultView);
  const view: ViewKind = !views || views.includes(stored) ? stored : (views[0] ?? defaultView);
  const filters = useTaskFilters();
  const { query: tq, tasks: loaded } = useScopeTasks(scope, filters.query, view !== "list");
  const text = search?.value ?? "";
  const tasks = useMemo(() => filterTasksByText(loaded, text), [loaded, text]);
  const manualOrder = filters.state.sort === "position";

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!e.altKey || e.metaKey || e.ctrlKey) return;
      const v = ({ "1": "list", "2": "board", "3": "calendar" } as const)[e.key as "1" | "2" | "3"] ?? null;
      const code = ({ Digit1: "list", Digit2: "board", Digit3: "calendar" } as const)[e.code as "Digit1"] ?? null;
      const next = v ?? code;
      if (next && (!views || views.includes(next))) {
        e.preventDefault();
        setView(next);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setView, views]);

  const loading = tq.isPending || data.statusesPending;
  const empty = !loading && !(tq.isError && tq.data === undefined) && loaded.length === 0 && filters.activeCount === 0;
  const noMatches = !loading && !empty && tasks.length === 0 && text.trim() !== "";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <ViewSwitcher value={view} onChange={setView} views={views} />
        {search && (
          <div className="w-full sm:w-56">
            <Input
              aria-label="Search tasks by title"
              placeholder="Search tasks"
              size="sm"
              value={search.value}
              leading={<Search />}
              onChange={(e) => search.onChange(e.target.value)}
              trailing={
                search.value ? (
                  <button type="button" aria-label="Clear search" onClick={() => search.onChange("")} className="rounded-xs text-fg-faint hover:text-fg focus-visible:outline-2 focus-visible:outline-ring">
                    <X className="size-3.5" aria-hidden />
                  </button>
                ) : undefined
              }
            />
          </div>
        )}
        <div className="order-last w-full min-w-0 sm:order-none sm:w-auto sm:flex-1">
          <FiltersBar
            {...filters}
            groups={data.groups}
            people={data.people}
            meId={data.meId}
            showSort={view !== "calendar"}
          />
        </div>
      </div>

      {(tq.isError && tq.data === undefined) ? (
        <EmptyState
          tone="danger"
          icon={CircleAlert}
          title="Tasks didn't load"
          description={errorMessage(tq.error)}
          action={<Button onClick={() => void tq.refetch()}>Try again</Button>}
        />
      ) : loading ? (
        view === "board" ? (
          <BoardSkeletonColumns />
        ) : (
          <ListViewSkeleton />
        )
      ) : empty && view !== "calendar" ? (
        <EmptyState
          icon={ListPlus}
          title={emptyTitle ?? (scope.kind === "list" ? "This list has no tasks yet" : "This project has no tasks yet")}
          description={
            emptyDescription ??
            (data.access.canEdit
              ? "Add the first one. Press C from anywhere to create a task."
              : "Tasks show up here as soon as someone adds them.")
          }
          action={data.access.canEdit && onCreate ? <Button variant="primary" onClick={onCreate}>Add a task</Button> : undefined}
        />
      ) : noMatches ? (
        <EmptyState compact icon={Search} title="No tasks match your search" description={`Nothing here has "${text.trim()}" in the title.`} action={<Button onClick={() => search?.onChange("")}>Clear search</Button>} />
      ) : view === "board" ? (
        <BoardView data={data} tasks={tasks} manualOrder={manualOrder} />
      ) : view === "calendar" ? (
        <CalendarView data={data} tasks={tasks} />
      ) : (
        <ListView
          data={data}
          tasks={tasks}
          manualOrder={manualOrder}
          hasMore={Boolean(tq.hasNextPage)}
          loadingMore={tq.isFetchingNextPage}
          loadMore={() => void tq.fetchNextPage()}
          filtered={filters.activeCount > 0}
          clearFilters={filters.clear}
        />
      )}
    </div>
  );
}
