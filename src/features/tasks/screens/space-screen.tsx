"use client";

import { Archive, FolderPlus, FolderX, Lock, Pencil } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { errorMessage } from "@/lib/api/client";
import { useArchiveNode, useCreateNode, useTree, useUpdateSpace } from "@/lib/api/hooks";
import { cn } from "@/lib/utils";
import { roleAtLeast, useWorkspace } from "@/lib/workspace";
import { Button } from "@/ui/button";
import { ConfirmDialog, Dialog, DialogBody, DialogContent, DialogFooter } from "@/ui/dialog";
import { EmptyState } from "@/ui/empty-state";
import { Field } from "@/ui/field";
import { Input } from "@/ui/input";
import { Skeleton } from "@/ui/skeleton";
import { toast } from "@/ui/toaster";
import { ScreenFrame, ScreenHeader } from "./screen-frame";

export const SPACE_COLORS = ["#64748b", "#2563eb", "#0891b2", "#16a34a", "#ca8a04", "#ea580c", "#dc2626", "#db2777", "#9333ea", "#4f46e5"];

/** A client (space): its projects in one place, and the place to rename it, recolour it or archive it. */
export function SpaceScreen() {
  const { spaceId } = useParams<{ spaceId: string }>();
  const router = useRouter();
  const { workspaceId, role } = useWorkspace();
  const tree = useTree(workspaceId);
  const update = useUpdateSpace(workspaceId ?? "");
  const archive = useArchiveNode(workspaceId ?? "");
  const create = useCreateNode(workspaceId ?? "");
  const [editing, setEditing] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [adding, setAdding] = useState(false);
  const canManage = roleAtLeast(role, "management");
  const space = tree.data?.find((s) => s.id === spaceId);

  if (tree.isPending) {
    return (
      <ScreenFrame>
        <Skeleton className="h-8 w-64" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      </ScreenFrame>
    );
  }
  if (!space) {
    return (
      <ScreenFrame>
        <EmptyState
          icon={FolderX}
          title="This client isn't here"
          description="It may have been archived, or you may not have access to it."
          action={
            <Button variant="secondary" asChild>
              <Link href="/">Go home</Link>
            </Button>
          }
        />
      </ScreenFrame>
    );
  }
  const projects = space.projects.filter((p) => !p.archived);

  return (
    <ScreenFrame>
      <ScreenHeader
        title={space.name}
        color={space.color}
        meta={<span>{projects.length === 1 ? "1 project" : `${projects.length} projects`}</span>}
        actions={
          canManage && !space.personal ? (
            <>
              <Button variant="secondary" onClick={() => setEditing(true)}>
                <Pencil aria-hidden /> Edit
              </Button>
              <Button variant="primary" onClick={() => setAdding(true)}>
                <FolderPlus aria-hidden /> New project
              </Button>
            </>
          ) : undefined
        }
      />

      {projects.length === 0 ? (
        <EmptyState
          icon={FolderPlus}
          title="No projects yet"
          description={canManage ? "Create the first project for this client. Tasks, lists and statuses live inside projects." : "Nothing to show here yet."}
          action={
            canManage ? (
              <Button variant="primary" onClick={() => setAdding(true)}>
                <FolderPlus aria-hidden /> New project
              </Button>
            ) : undefined
          }
        />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <li key={p.id}>
              <Link
                href={`/p/${p.id}`}
                className="group flex h-full flex-col gap-2 rounded-lg border border-border bg-surface p-4 transition-colors hover:border-border-strong hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="flex items-center gap-2">
                  <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: p.color }} />
                  <span className="min-w-0 flex-1 truncate text-15 font-semibold text-fg">{p.name}</span>
                  {p.visibility === "private" && <Lock className="size-3.5 shrink-0 text-fg-faint" aria-label="Private project" />}
                </span>
                <span className="text-13 text-fg-muted">{p.lists.length === 1 ? "1 list" : `${p.lists.length} lists`}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {canManage && !space.personal && (
        <div className="mt-6 flex justify-end">
          <Button variant="ghost" onClick={() => setArchiving(true)}>
            <Archive aria-hidden /> Archive this client
          </Button>
        </div>
      )}

      <EditSpaceDialog
        open={editing}
        onOpenChange={setEditing}
        initialName={space.name}
        initialColor={space.color}
        saving={update.isPending}
        onSave={(name, color) =>
          update.mutate(
            { id: space.id, ...(name !== space.name ? { name } : {}), ...(color !== space.color ? { color } : {}) },
            {
              onSuccess: () => {
                toast.success("Client updated");
                setEditing(false);
              },
              onError: (e) => toast.error("Couldn't update the client", { description: errorMessage(e) }),
            },
          )
        }
      />
      <NewProjectDialog
        open={adding}
        onOpenChange={setAdding}
        saving={create.isPending}
        onCreate={(name) =>
          create.mutate(
            { kind: "project", parentId: space.id, name },
            {
              onSuccess: (p) => {
                setAdding(false);
                toast.success(`Created ${name}`);
                router.push(`/p/${p.id}`);
              },
              onError: (e) => toast.error("Couldn't create the project", { description: errorMessage(e) }),
            },
          )
        }
      />
      <ConfirmDialog
        open={archiving}
        onOpenChange={setArchiving}
        title={`Archive ${space.name}?`}
        description="Its projects and tasks are hidden from everyone, but nothing is deleted. You can restore it later."
        confirmLabel="Archive client"
        loading={archive.isPending}
        onConfirm={() =>
          archive.mutate(
            { kind: "space", id: space.id },
            {
              onSuccess: () => {
                toast.success(`Archived ${space.name}`);
                router.push("/");
              },
              onError: (e) => toast.error("Couldn't archive the client", { description: errorMessage(e) }),
              onSettled: () => setArchiving(false),
            },
          )
        }
      />
    </ScreenFrame>
  );
}

function EditSpaceDialog({
  open,
  onOpenChange,
  initialName,
  initialColor,
  saving,
  onSave,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initialName: string;
  initialColor: string;
  saving: boolean;
  onSave: (name: string, color: string) => void;
}) {
  const [name, setName] = useState(initialName);
  const [color, setColor] = useState(initialColor);
  const trimmed = name.trim();
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) {
          setName(initialName);
          setColor(initialColor);
        }
        onOpenChange(o);
      }}
    >
      <DialogContent title="Edit client" description="The name and colour people see in the sidebar and on boards." size="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (trimmed) onSave(trimmed, color);
          }}
        >
          <DialogBody className="flex flex-col gap-4">
            <Field label="Name">
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus />
            </Field>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-13 font-medium text-fg">Colour</legend>
              <div className="flex flex-wrap gap-2">
                {SPACE_COLORS.map((c) => (
                  <label
                    key={c}
                    className={cn(
                      "relative size-8 cursor-pointer rounded-full border-2 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
                      color === c ? "border-fg" : "border-transparent",
                    )}
                    style={{ backgroundColor: c }}
                  >
                    <input type="radio" name="space-color" className="sr-only" checked={color === c} onChange={() => setColor(c)} aria-label={c} />
                  </label>
                ))}
              </div>
            </fieldset>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving} disabled={!trimmed}>
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function NewProjectDialog({
  open,
  onOpenChange,
  saving,
  onCreate,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  saving: boolean;
  onCreate: (name: string) => void;
}) {
  const [name, setName] = useState("");
  const trimmed = name.trim();
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o) setName("");
        onOpenChange(o);
      }}
    >
      <DialogContent title="New project" description="You can add lists and statuses once it exists." size="sm">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (trimmed) onCreate(trimmed);
          }}
        >
          <DialogBody>
            <Field label="Project name">
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus placeholder="e.g. Spring campaign" />
            </Field>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving} disabled={!trimmed}>
              Create project
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
