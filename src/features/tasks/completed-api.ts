"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { api } from "@/lib/api/client";
import type { MyTask, Page } from "@/lib/api/types";
import { sortByCompletion, wantsMore } from "./lib/completed";

const PAGE = 100;

/**
 * The signed-in person's finished tasks, newest completion first. Pages are fetched (up to the cap) until the
 * loaded history reaches back `days` days; `hasNext` tells whether more history exists beyond what is loaded.
 * One cache entry serves both the Completed tab and the Home figure.
 */
export function useCompletedTasks(ws: string | undefined, days: number) {
  const q = useInfiniteQuery({
    queryKey: ["ws", ws ?? "", "my-tasks", "completed"],
    queryFn: ({ pageParam, signal }) =>
      api<Page<MyTask>>(`/v1/workspaces/${ws}/tasks`, {
        query: { assignee: "me", state: "done", sort: "updated", limit: PAGE, cursor: pageParam || undefined },
        signal,
      }),
    initialPageParam: "",
    getNextPageParam: (last) => last.next_cursor ?? undefined,
    enabled: Boolean(ws),
    staleTime: 15_000,
    meta: { persist: false },
  });

  const pages = useMemo(() => q.data?.pages ?? [], [q.data]);
  const loaded = useMemo(() => pages.flatMap((p) => p.items), [pages]);
  const items = useMemo(() => sortByCompletion(loaded), [loaded]);
  const needMore = wantsMore({ hasNext: Boolean(q.hasNextPage), pages: pages.length, items: loaded, now: new Date(), days });

  const { fetchNextPage, isFetchingNextPage } = q;
  useEffect(() => {
    if (needMore && !isFetchingNextPage) void fetchNextPage();
  }, [needMore, isFetchingNextPage, fetchNextPage]);

  return {
    ...q,
    /** Everything loaded with a completion time, newest first. */
    items,
    /** Raw loaded tasks (any order), for window checks that use update time. */
    loaded,
    pageCount: pages.length,
    /** Still paging toward the window. */
    filling: needMore,
  };
}
