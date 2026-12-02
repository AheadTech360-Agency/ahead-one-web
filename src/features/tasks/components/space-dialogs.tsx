"use client";

import { CircleAlert, Globe, Lock, Trash2, UserPlus } from "lucide-react";
import { useMemo, useState } from "react";
import { errorMessage } from "@/lib/api/client";
import { useMembers, useTree, useUpdateSpace } from "@/lib/api/hooks";
import type { ProjectPermission, Role, UserSummary, Visibility } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { ROLE_LABEL, useWorkspace } from "@/lib/workspace";
import { Avatar } from "@/ui/avatar";
import { Badge } from "@/ui/badge";
import { Button } from "@/ui/button";
import { ConfirmDialog, Dialog, DialogBody, DialogContent, DialogFooter } from "@/ui/dialog";
import { EmptyState } from "@/ui/empty-state";
import { Field } from "@/ui/field";
import { IconButton } from "@/ui/icon-button";
import { Input } from "@/ui/input";
import { Select } from "@/ui/select";
import { Skeleton } from "@/ui/skeleton";
import { toast } from "@/ui/toaster";
import { UserPicker } from "@/ui/user-picker";
import { spaceVisibility } from "../../spaces-chat-contract";
import { PERMISSION_HINT, PERMISSION_LABEL } from "../lib/access";
import { PRIVATE_WARNING, VISIBILITY_OPTIONS, clampPermission, needsPrivateWarning, spaceMemberCandidates } from "../lib/space-access";
import { useRemoveSpaceMember, useSetSpaceMember, useSpaceMembers } from "../space-api";

export const SPACE_COLORS = ["#64748b", "#2563eb", "#0891b2", "#16a34a", "#ca8a04", "#ea580c", "#dc2626", "#db2777", "#9333ea", "#4f46e5"];
const PERMS: ProjectPermission[] = ["view", "comment", "edit", "manage"];

/** Two radio cards: open to the workspace, or private to a list of people. */
export function VisibilityChoice({ value, onChange, name }: { value: Visibility; onChange: (v: Visibility) => void; name: string }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-13 font-medium text-fg">Who can see it</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {VISIBILITY_OPTIONS.map((o) => {
          const Icon = o.value === "private" ? Lock : Globe;
          return (
            <label
              key={o.value}
              className={cn(
                "flex cursor-pointer items-start gap-2.5 rounded-md border p-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
                value === o.value ? "border-accent bg-accent-subtle" : "border-border hover:border-border-strong",
              )}
            >
              <input type="radio" name={name} className="sr-only" checked={value === o.value} onChange={() => onChange(o.value)} />
              <Icon className={cn("mt-0.5 size-4 shrink-0", value === o.value ? "text-accent-text" : "text-fg-faint")} aria-hidden />
              <span>
                <span className="block text-13 font-medium text-fg">{o.title}</span>
                <span className="block text-12 text-fg-muted">{o.line}</span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** The people on a private client, with the same add, permission and remove controls as a project's members. */
export function SpaceMembersEditor({ spaceId }: { spaceId: string }) {
  const { workspaceId, me } = useWorkspace();
  const members = useSpaceMembers(spaceId);
  const workspace = useMembers(workspaceId);
  const set = useSetSpaceMember(spaceId);
  const remove = useRemoveSpaceMember(spaceId);
  const [adding, setAdding] = useState<string[]>([]);
  const [addPerm, setAddPerm] = useState<ProjectPermission>("edit");
  const [removing, setRemoving] = useState<UserSummary | null>(null);

  const roleOf = useMemo(() => new Map((workspace.data ?? []).map((m) => [m.user.id, m.role as Role])), [workspace.data]);
  const candidates = useMemo(() => spaceMemberCandidates(workspace.data ?? [], members.data ?? []), [workspace.data, members.data]);

  if (members.isPending) {
    return (
      <div role="status" aria-label="Loading people" className="flex flex-col gap-2">
        <Skeleton className="h-9" />
        <Skeleton className="h-12" />
        <Skeleton className="h-12" />
      </div>
    );
  }
  if (members.isError && members.data === undefined) {
    return (
      <EmptyState
        compact
        tone="danger"
        icon={CircleAlert}
        title="Couldn't load the people list"
        description={errorMessage(members.error)}
        action={
          <Button size="sm" onClick={() => void members.refetch()}>
            Try again
          </Button>
        }
      />
    );
  }

  const rows = [...members.data].sort((a, b) => PERMS.indexOf(b.permission) - PERMS.indexOf(a.permission) || a.user.full_name.localeCompare(b.user.full_name));

  function addPeople() {
    for (const id of adding) {
      const user = candidates.find((u) => u.id === id);
      if (!user) continue;
      set.mutate(
        { user, permission: clampPermission(roleOf.get(user.id), addPerm) },
        { onError: (err) => toast.error(`Couldn't add ${user.full_name || user.email}`, { description: errorMessage(err) }) },
      );
    }
    setAdding([]);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <UserPicker users={candidates} value={adding} onChange={setAdding} placeholder="Choose people" aria-label="People to add" className="min-w-40 flex-1" />
        <Select
          aria-label="Permission for new people"
          value={addPerm}
          onValueChange={(v) => setAddPerm(v as ProjectPermission)}
          options={PERMS.map((p) => ({ value: p, label: PERMISSION_LABEL[p], description: PERMISSION_HINT[p] }))}
          className="w-36"
        />
        <Button type="button" onClick={addPeople} disabled={adding.length === 0}>
          <UserPlus aria-hidden /> Add {adding.length > 1 ? `${adding.length} people` : "person"}
        </Button>
      </div>
      {rows.length === 0 ? (
        <p className="rounded-md bg-surface-sunken px-3 py-3 text-13 text-fg-muted">
          Nobody is on the list yet. Owners can always see this client; add anyone else who should.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border-subtle rounded-md border border-border-subtle bg-surface">
          {rows.map((m) => {
            const role = roleOf.get(m.user.id);
            const name = m.user.full_name || m.user.email;
            return (
              <li key={m.user.id} className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                <Avatar user={m.user} size="md" decorative />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-13 font-medium text-fg">
                    {name}
                    {m.user.id === me?.user.id && <span className="ml-1.5 font-normal text-fg-faint">(you)</span>}
                  </p>
                  <p className="truncate text-12 text-fg-muted">{m.user.email}</p>
                </div>
                {role && <Badge tone={role === "guest" ? "warning" : "neutral"}>{ROLE_LABEL[role]}</Badge>}
                <Select
                  aria-label={`Permission for ${name}`}
                  size="sm"
                  value={m.permission}
                  onValueChange={(v) =>
                    set.mutate(
                      { user: m.user, permission: v as ProjectPermission },
                      { onError: (err) => toast.error("Couldn't change the permission", { description: `${errorMessage(err)} The previous permission is back.` }) },
                    )
                  }
                  options={PERMS.map((p) => ({ value: p, label: PERMISSION_LABEL[p], description: PERMISSION_HINT[p], disabled: role === "guest" && p === "manage" }))}
                  className="w-32"
                />
                <IconButton label={`Remove ${name}`} size="sm" onClick={() => setRemoving(m.user)}>
                  <Trash2 aria-hidden />
                </IconButton>
              </li>
            );
          })}
        </ul>
      )}
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(o) => !o && setRemoving(null)}
        title={`Remove ${removing?.full_name || removing?.email}?`}
        description="They lose this client, its projects and their task assignments here. Owners can still see everything."
        confirmLabel={`Remove ${removing?.full_name.split(" ")[0] || "person"}`}
        onConfirm={() => {
          const u = removing;
          setRemoving(null);
          if (!u) return;
          remove.mutate(u.id, { onError: (err) => toast.error(`Couldn't remove ${u.full_name || u.email}`, { description: `${errorMessage(err)} They still have access.` }) });
        }}
      />
    </div>
  );
}

/** Edit a client: name, colour, who can see it and, when private, the people on it. */
export function EditSpaceDialog({ spaceId, open, onOpenChange }: { spaceId: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Edit client" description="Its name, colour and who can see it." size="md">
        <EditSpaceForm key={spaceId} spaceId={spaceId} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

/** Mounted with the dialog, so the fields start from the client as it is when the dialog opens. */
function EditSpaceForm({ spaceId, onDone }: { spaceId: string; onDone: () => void }) {
  const { workspaceId } = useWorkspace();
  const space = useTree(workspaceId).data?.find((s) => s.id === spaceId);
  const update = useUpdateSpace(workspaceId ?? "");
  const saved = spaceVisibility(space);
  const [name, setName] = useState(space?.name ?? "");
  const [color, setColor] = useState(space?.color ?? SPACE_COLORS[0]);
  const [visibility, setVisibility] = useState<Visibility>(saved);
  const [confirming, setConfirming] = useState(false);
  const trimmed = name.trim();

  function save() {
    if (!space) return;
    update.mutate(
      {
        id: space.id,
        ...(trimmed !== space.name ? { name: trimmed } : {}),
        ...(color !== space.color ? { color } : {}),
        ...(visibility !== saved ? { visibility } : {}),
      },
      {
        onSuccess: () => {
          setConfirming(false);
          if (visibility !== saved && visibility === "private") {
            // Stay open: the people list appears now, so the right people can be added straight away.
            toast.success("Client is now private", { description: "Add the people who should keep access." });
            return;
          }
          toast.success("Client updated");
          onDone();
        },
        onError: (e) => {
          setConfirming(false);
          toast.error("Couldn't update the client", { description: errorMessage(e) });
        },
      },
    );
  }

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!trimmed) return;
          if (needsPrivateWarning(saved, visibility)) setConfirming(true);
          else save();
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
          <VisibilityChoice value={visibility} onChange={setVisibility} name="space-visibility" />
          {needsPrivateWarning(saved, visibility) && (
            <p role="note" className="rounded-sm bg-warning-subtle px-3 py-2 text-12 text-warning-text">
              {PRIVATE_WARNING}
            </p>
          )}
          {saved === "private" && visibility === "workspace" && (
            <p className="text-12 text-fg-muted">Everyone in the workspace will be able to find this client.</p>
          )}
          {saved === "private" && visibility === "private" && (
            <section aria-labelledby="space-people" className="flex flex-col gap-2">
              <h3 id="space-people" className="text-13 font-medium text-fg">
                People with access
              </h3>
              <SpaceMembersEditor spaceId={spaceId} />
            </section>
          )}
        </DialogBody>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={update.isPending && !confirming} disabled={!trimmed || !space}>
            Save changes
          </Button>
        </DialogFooter>
      </form>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Make ${space?.name ?? "this client"} private?`}
        description={PRIVATE_WARNING}
        confirmLabel="Make private"
        loading={update.isPending}
        onConfirm={save}
      />
    </>
  );
}
