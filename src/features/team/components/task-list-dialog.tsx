"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { CircleAlert, ListChecks, RotateCw } from "lucide-react";
import { useEffect, useMemo } from "react";
import { MyTaskRow } from "@/features/tasks/components/my-task-row";
import { api, errorMessage } from "@/lib/api/client";
import type { MyTask, Page } from "@/lib/api/types";
import { useWorkspace } from "@/lib/workspace";
import { Button } from "@/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter } from "@/ui/dialog";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";
import { narrow, type TaskListSpec } from "../lib/task-lists";

const PAGE = 100;
/** Lists narrowed in the browser keep fetching until they run out; this is the most pages they will take. */
const MAX_PAGES = 10;

/** The complete list behind a dashboard number. Click a task to open it; the popup closes behind it. */
export function TaskListDialog({ spec, onClose }: { spec: TaskListSpec | null; onClose: () => void }) {
  return (
    <Dialog open={Boolean(spec)} onOpenChange={(o) => !o && onClose()}>
      {spec ? (
        <DialogContent title={spec.title} description={spec.description} size="lg">
          <ListBody key={spec.key} spec={spec} onClose={onClose} />
        </DialogContent>
      ) : null}
    </Dialog>
  );
}

function ListBody({ spec, onClose }: { spec: TaskListSpec; onClose: () => void }) {
  const { workspaceId } = useWorkspace();
  const q = useInfiniteQuery({
    queryKey: ["ws", workspaceId ?? "", "task-list", spec.key],
    queryFn: ({ pageParam, signal }) =>
      api<Page<MyTask>>(`/v1/workspaces/${workspaceId}/tasks`, { query: { ...spec.query, limit: PAGE, cursor: pageParam || undefined }, signal }),
    initialPageParam: "",
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: Boolean(workspaceId),
    staleTime: 15_000,
  });

  const pages = useMemo(() => q.data?.pages ?? [], [q.data]);
  const { items, exhausted } = useMemo(() => narrow(pages.flatMap((p) => p.items), spec), [pages, spec]);
  const narrowed = Boolean(spec.keep || spec.within);
  const more = q.hasNextPage && !exhausted;

  useEffect(() => {
    if (narrowed && more && !q.isFetchingNextPage && pages.length < MAX_PAGES) void q.fetchNextPage();
  }, [narrowed, more, q, pages.length]);

  if (q.isPending) {
    return (
      <DialogBody className="px-0" aria-busy>
        <div role="status" aria-label="Loading tasks" className="flex flex-col gap-1 px-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-12" />
          ))}
        </div>
      </DialogBody>
    );
  }
  if (q.isError && q.data === undefined) {
    return (
      <DialogBody>
        <EmptyState
          compact
          tone="danger"
          icon={CircleAlert}
          title="Couldn't load these tasks"
          description={errorMessage(q.error)}
          action={
            <Button size="sm" onClick={() => void q.refetch()}>
              <RotateCw aria-hidden /> Try again
            </Button>
          }
        />
      </DialogBody>
    );
  }
  const loadingMore = narrowed && more && pages.length < MAX_PAGES;
  return (
    <>
      <DialogBody className="px-0 py-1">
        {items.length === 0 && !loadingMore ? (
          <EmptyState compact icon={ListChecks} title={spec.empty} />
        ) : (
          <ul className="m-0 list-none p-0" aria-label={spec.title}>
            {items.map((t) => (
              <MyTaskRow key={t.task.id} item={t} onOpen={onClose} />
            ))}
          </ul>
        )}
      </DialogBody>
      <DialogFooter className="justify-between">
        <span className="text-12 text-fg-muted tabular" role="status">
          {loadingMore
            ? `${items.length} so far, still loading`
            : narrowed && more
              ? `Showing the first ${items.length}`
              : items.length === 1
                ? "1 task"
                : `${items.length} tasks`}
        </span>
        {!narrowed && q.hasNextPage ? (
          <Button size="sm" variant="secondary" loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>
            Show more
          </Button>
        ) : (
          <Button size="sm" variant="ghost" onClick={onClose}>
            Close
          </Button>
        )}
      </DialogFooter>
    </>
  );
}
