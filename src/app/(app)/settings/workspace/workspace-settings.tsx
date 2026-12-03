"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { PageHeader } from "@/components/page";
import { api, errorMessage, isApiError } from "@/lib/api/client";
import { qk } from "@/lib/api/keys";
import type { MeResponse, RenameWorkspace, Workspace } from "@/lib/api/types";
import { useWorkspace } from "@/lib/workspace";
import { checkWorkspaceName, WORKSPACE_NAME_MAX } from "@/lib/workspace-name";
import { Button } from "@/ui/button";
import { Field } from "@/ui/field";
import { Input } from "@/ui/input";
import { Skeleton } from "@/ui/skeleton";
import { toast } from "@/ui/toaster";

function useRenameWorkspace(ws: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => {
      const body: RenameWorkspace = { name };
      return api<Workspace>(`/v1/workspaces/${ws}`, { method: "PATCH", body });
    },
    onSuccess: (saved) => {
      // The sidebar switcher and the settings nav read the name from the "me" query.
      qc.setQueryData<MeResponse>(qk.me(), (prev) =>
        prev ? { ...prev, memberships: prev.memberships.map((m) => (m.workspace.id === ws ? { ...m, workspace: { ...m.workspace, name: saved.name } } : m)) } : prev,
      );
      void qc.invalidateQueries({ queryKey: qk.me() });
    },
  });
}

export function WorkspaceSettings() {
  const { current, role, meStatus } = useWorkspace();
  if (meStatus === "pending" || !current) {
    return (
      <>
        <PageHeader title="Workspace" description="The name your team sees." />
        <Skeleton className="mt-6 h-16 max-w-md" />
      </>
    );
  }
  return <Form key={current.workspace.id} ws={current.workspace.id} saved={current.workspace.name} isOwner={role === "owner"} />;
}

function Form({ ws, saved, isOwner }: { ws: string; saved: string; isOwner: boolean }) {
  const rename = useRenameWorkspace(ws);
  const [value, setValue] = useState(saved);
  const check = checkWorkspaceName(value);
  const changed = value.trim() !== saved;
  const error = !check.ok && changed ? check.reason : undefined;

  function save() {
    if (!check.ok || !changed) return;
    rename.mutate(check.name, {
      onSuccess: (w) => {
        setValue(w.name);
        toast.success("Workspace renamed");
      },
      onError: (e) =>
        toast.error("Couldn't rename the workspace", {
          description: isApiError(e) && e.status === 403 ? "Only the workspace Owner can rename it." : errorMessage(e),
        }),
    });
  }

  return (
    <>
      <PageHeader title="Workspace" description="The name your team sees in the sidebar and across the app." />
      <form
        className="mt-6 flex max-w-md flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Field label="Workspace name" error={error} hint={isOwner ? "Between 1 and 80 characters. The web address stays the same." : "Only the workspace Owner can change this."}>
          <Input
            value={value}
            maxLength={WORKSPACE_NAME_MAX + 20}
            readOnly={!isOwner}
            disabled={rename.isPending}
            onChange={(e) => setValue(e.target.value)}
            data-testid="workspace-name"
          />
        </Field>
        {isOwner && (
          <div className="flex gap-2">
            <Button type="submit" variant="primary" loading={rename.isPending} disabled={!check.ok || !changed} data-testid="workspace-save">
              Save name
            </Button>
            {changed && (
              <Button type="button" variant="ghost" onClick={() => setValue(saved)} disabled={rename.isPending}>
                Cancel
              </Button>
            )}
          </div>
        )}
      </form>
    </>
  );
}
