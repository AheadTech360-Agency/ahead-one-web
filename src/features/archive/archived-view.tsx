"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, CircleAlert, RotateCw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "@/components/page";
import { api, errorMessage } from "@/lib/api/client";
import { qk } from "@/lib/api/keys";
import type { TreeSpace } from "@/lib/api/types";
import { KIND_NOUN, type DeletableKind } from "@/lib/archive/delete-forever";
import { roleAtLeast, useWorkspace } from "@/lib/workspace";
import { Button } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { SkeletonRows } from "@/ui/skeleton";
import { toast } from "@/ui/toaster";
import { DeleteForeverDialog, useCanDeleteForever, type DeleteTarget } from "./delete-forever";

type Row = { kind: DeletableKind; id: string; name: string; color: string; context?: string; projects?: number };

function archivedRows(tree: TreeSpace[]): Row[] {
  const rows: Row[] = [];
  for (const s of tree) {
    if (s.personal) continue;
    if (s.archived) rows.push({ kind: "space", id: s.id, name: s.name, color: s.color, projects: s.projects.length });
    for (const p of s.projects) {
      if (p.archived) rows.push({ kind: "project", id: p.id, name: p.name, color: p.color, context: s.name });
    }
  }
  return rows;
}

function useArchivedTree(ws: string | undefined) {
  return useQuery({
    queryKey: qk.workspace(ws ?? "").tree(true),
    queryFn: ({ signal }) => api<TreeSpace[]>(`/v1/workspaces/${ws}/tree`, { query: { include_archived: true }, signal }),
    enabled: Boolean(ws),
    staleTime: 0,
  });
}

function useRestore() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (r: Row) => api<unknown>(`/v1/${r.kind === "space" ? "spaces" : "projects"}/${r.id}/restore`, { method: "POST" }),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ["ws"], predicate: (q) => q.queryKey[2] === "tree" });
      void qc.invalidateQueries({ queryKey: ["project"] });
    },
  });
}

/** Archived clients and projects in one place: restore them, or (Admin and Owner) delete them for good. */
export function ArchivedView() {
  const { workspaceId, role } = useWorkspace();
  const tree = useArchivedTree(workspaceId);
  const restore = useRestore();
  const canDelete = useCanDeleteForever();
  const [target, setTarget] = useState<DeleteTarget | null>(null);
  const canRestore = roleAtLeast(role, "management");

  const rows = archivedRows(tree.data ?? []);

  return (
    <>
      <PageHeader title="Archived" description="Archived clients and projects are hidden from everyone but keep all their data. Restore one, or delete it for good." />
      <div className="mt-5" aria-live="polite" aria-busy={tree.isFetching}>
        {tree.isPending ? (
          <SkeletonRows rows={4} />
        ) : tree.isError && tree.data === undefined ? (
          <EmptyState tone="danger" icon={CircleAlert} title="Archived items didn't load" description={errorMessage(tree.error)} action={<Button onClick={() => void tree.refetch()}>Try again</Button>} />
        ) : rows.length === 0 ? (
          <EmptyState icon={Archive} title="Nothing is archived" description="Clients and projects you archive show up here. Archived lists are in their project's settings." />
        ) : (
          <ul className="flex flex-col divide-y divide-border-subtle rounded-md border border-border" data-testid="archived-list">
            {rows.map((r) => (
              <li key={`${r.kind}-${r.id}`} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: r.color }} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-13 font-medium text-fg">{r.name}</p>
                  <p className="truncate text-12 text-fg-muted">
                    {r.kind === "space" ? `Client, ${r.projects} ${r.projects === 1 ? "project" : "projects"}` : `Project in ${r.context}`}
                  </p>
                </div>
                {r.kind === "project" && (
                  <Button size="sm" variant="ghost" asChild>
                    <Link href={`/p/${r.id}`}>Open</Link>
                  </Button>
                )}
                {canRestore && (
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={restore.isPending && restore.variables?.id === r.id}
                    onClick={() =>
                      restore.mutate(r, {
                        onSuccess: () => toast.success(`${r.name} restored`),
                        onError: (e) => toast.error(`Couldn't restore the ${KIND_NOUN[r.kind]}`, { description: errorMessage(e) }),
                      })
                    }
                  >
                    <RotateCw aria-hidden /> Restore
                  </Button>
                )}
                {canDelete && (
                  <Button size="sm" variant="danger" onClick={() => setTarget({ kind: r.kind, id: r.id, name: r.name, projects: r.projects })} aria-label={`Delete ${r.name} permanently`}>
                    <Trash2 aria-hidden /> Delete permanently
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <DeleteForeverDialog target={target} onOpenChange={(o) => !o && setTarget(null)} />
    </>
  );
}
