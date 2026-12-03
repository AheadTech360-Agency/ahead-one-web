"use client";

import { CircleAlert, Copy, Link2, RotateCw, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { errorMessage } from "@/lib/api/client";
import { useMe, useMembers } from "@/lib/api/hooks";
import type { FileSharing, FileVisibility, UserSummary } from "@/lib/api/types";
import {
  buildSharingBody,
  draftFromSharing,
  isDirty,
  MAX_SHARED_PEOPLE,
  setViewOnly,
  togglePerson,
  VISIBILITIES,
  type ShareDraft,
} from "@/lib/files/sharing";
import { cn } from "@/lib/utils";
import { useWorkspace } from "@/lib/workspace";
import { Avatar } from "@/ui/avatar";
import { Button } from "@/ui/button";
import { Checkbox, Switch } from "@/ui/checkbox";
import { ConfirmDialog, Dialog, DialogBody, DialogContent, DialogFooter } from "@/ui/dialog";
import { Input } from "@/ui/input";
import { Skeleton } from "@/ui/skeleton";
import { toast } from "@/ui/toaster";
import { useFileSharing, useSetFileSharing } from "./api";
import { copyFileLink, copyPublicLink } from "./copy-link";

type Target = { id: string; filename: string };

/** Who can open a file: workspace visibility, named people (optionally view-only) and a public link. */
export function ShareDialog({ file, onOpenChange }: { file: Target | null; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={Boolean(file)} onOpenChange={onOpenChange}>
      {file && <ShareBody key={file.id} file={file} onClose={() => onOpenChange(false)} />}
    </Dialog>
  );
}

function ShareBody({ file, onClose }: { file: Target; onClose: () => void }) {
  const { workspaceId } = useWorkspace();
  const q = useFileSharing(file.id);
  const name = file.filename.length > 40 ? `${file.filename.slice(0, 39)}…` : file.filename;
  return (
    <DialogContent title={`Share “${name}”`} description="Choose who can open this file." size="md">
      {q.isPending ? (
        <DialogBody role="status" aria-label="Loading sharing settings" className="flex flex-col gap-3 py-4">
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-2/3" />
        </DialogBody>
      ) : q.isError ? (
        <>
          <DialogBody role="alert" className="flex items-start gap-2 py-4 text-13 text-danger-text">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {errorMessage(q.error, "Couldn't load the sharing settings.")}
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>
              Close
            </Button>
            <Button onClick={() => void q.refetch()}>Try again</Button>
          </DialogFooter>
        </>
      ) : !q.data.can_manage ? (
        <>
          <DialogBody className="py-4 text-13 text-fg-muted">Only the person who added this file, an Admin or an Owner can change who it is shared with.</DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={onClose}>
              Close
            </Button>
            <Button variant="secondary" onClick={() => void copyFileLink(file)}>
              <Copy aria-hidden /> Copy link
            </Button>
          </DialogFooter>
        </>
      ) : (
        <Editor key={JSON.stringify(q.data)} file={file} saved={q.data} ws={workspaceId} onClose={onClose} />
      )}
    </DialogContent>
  );
}

function Editor({ file, saved, ws, onClose }: { file: Target; saved: FileSharing; ws: string | undefined; onClose: () => void }) {
  const set = useSetFileSharing(file.id, ws);
  const [draft, setDraft] = useState<ShareDraft>(() => draftFromSharing(saved));
  const [confirmReset, setConfirmReset] = useState(false);
  const dirty = isDirty(draft, saved);
  const link = saved.public_link;

  function save(next: ShareDraft, opts?: { rotate?: boolean; done?: string }) {
    set.mutate(buildSharingBody(next, opts?.rotate), {
      onSuccess: () => {
        toast.success(opts?.done ?? "Sharing updated");
        if (!opts?.rotate) onClose();
      },
      onError: (e) => toast.error("Couldn't update sharing", { description: errorMessage(e) }),
    });
  }

  return (
    <>
      <DialogBody className="flex flex-col gap-5 py-3">
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-1.5 text-13 font-medium text-fg">Who can open it</legend>
          {VISIBILITIES.map((v) => (
            <label
              key={v.value}
              className="flex cursor-pointer items-start gap-2.5 rounded-sm px-1.5 py-1.5 hover:bg-surface-sunken has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
            >
              <input
                type="radio"
                name="file-visibility"
                value={v.value}
                checked={draft.visibility === v.value}
                disabled={set.isPending}
                onChange={() => setDraft({ ...draft, visibility: v.value as FileVisibility })}
                className="mt-1 size-4 accent-[var(--accent)]"
              />
              <span className="flex flex-col">
                <span className="text-13 text-fg">{v.label}</span>
                <span className="text-12 text-fg-muted">{v.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>

        {draft.visibility === "people" && <PeoplePicker draft={draft} setDraft={setDraft} disabled={set.isPending} />}

        <div className="flex flex-col gap-2 rounded-sm bg-surface-sunken p-3">
          <Switch
            label="Public link"
            description="Anyone with the link can view this file, even without an account."
            checked={draft.publicLink}
            disabled={set.isPending}
            onCheckedChange={(v) => setDraft({ ...draft, publicLink: v })}
          />
          {draft.publicLink && !link && <p className="text-12 text-fg-muted">Save to create the link.</p>}
          {draft.publicLink && link && (
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => void copyPublicLink(link.token)}>
                <Link2 aria-hidden /> Copy public link
              </Button>
              <Button size="sm" variant="ghost" disabled={set.isPending || dirty} onClick={() => setConfirmReset(true)}>
                <RotateCw aria-hidden /> Reset link
              </Button>
            </div>
          )}
          {!draft.publicLink && link && <p className="text-12 text-warning-text">Saving turns off the public link. Anyone using it loses access.</p>}
        </div>
      </DialogBody>
      <DialogFooter className="flex-wrap">
        <Button variant="secondary" className="mr-auto" onClick={() => void copyFileLink(file)}>
          <Copy aria-hidden /> Copy link
        </Button>
        <Button variant="ghost" onClick={onClose} disabled={set.isPending}>
          Cancel
        </Button>
        <Button variant="primary" disabled={!dirty} loading={set.isPending} onClick={() => save(draft)}>
          Save
        </Button>
      </DialogFooter>
      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="Reset the public link?"
        description="The current link stops working at once and a new one is created. Anyone you sent the old link to will need the new one."
        confirmLabel="Reset link"
        loading={set.isPending}
        onConfirm={() => {
          setConfirmReset(false);
          save(draftFromSharing(saved), { rotate: true, done: "Public link reset" });
        }}
      />
    </>
  );
}

export function PeoplePicker({ draft, setDraft, disabled }: { draft: ShareDraft; setDraft: (d: ShareDraft) => void; disabled: boolean }) {
  const { workspaceId } = useWorkspace();
  const members = useMembers(workspaceId);
  const me = useMe();
  const [text, setText] = useState("");
  const meId = me.data?.user.id;

  const people: UserSummary[] = useMemo(() => (members.data ?? []).map((m) => m.user).filter((u) => u.id !== meId), [members.data, meId]);
  const needle = text.trim().toLowerCase();
  const shown = people.filter((u) => !needle || u.full_name.toLowerCase().includes(needle) || u.email.toLowerCase().includes(needle));
  const full = draft.people.length >= MAX_SHARED_PEOPLE;

  return (
    <div className="flex flex-col gap-2" data-testid="share-people">
      <Input aria-label="Search people" placeholder="Search people" leading={<Search aria-hidden />} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="max-h-52 overflow-y-auto rounded-sm border border-border-subtle" aria-live="polite">
        {members.isPending ? (
          <div role="status" aria-label="Loading people" className="flex flex-col gap-2 p-3">
            <Skeleton className="h-7 w-full" />
            <Skeleton className="h-7 w-full" />
          </div>
        ) : members.isError && members.data === undefined ? (
          <p className="flex items-center gap-2 px-3 py-4 text-13 text-danger-text">
            People didn&apos;t load.
            <Button size="sm" variant="ghost" onClick={() => void members.refetch()}>
              Try again
            </Button>
          </p>
        ) : shown.length === 0 ? (
          <p className="px-3 py-4 text-13 text-fg-muted">{needle ? `Nobody matches “${text.trim()}”.` : "There is nobody else in this workspace yet."}</p>
        ) : (
          <ul>
            {shown.map((u) => {
              const picked = draft.people.find((p) => p.userId === u.id);
              return (
                <li key={u.id} className={cn("flex min-h-10 items-center gap-2.5 px-3 py-1", picked && "bg-accent-subtle")}>
                  <Checkbox
                    checked={Boolean(picked)}
                    disabled={disabled || (!picked && full)}
                    aria-label={`Share with ${u.full_name || u.email}`}
                    onCheckedChange={() => setDraft({ ...draft, people: togglePerson(draft.people, u.id) })}
                  />
                  <Avatar user={u} size="xs" decorative />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-13 text-fg">{u.full_name || u.email}</span>
                    {u.full_name && <span className="block truncate text-12 text-fg-muted">{u.email}</span>}
                  </span>
                  {picked && (
                    <span className="flex shrink-0 items-center gap-2 text-12 text-fg-muted">
                      View only
                      <Switch
                        checked={picked.viewOnly}
                        disabled={disabled}
                        aria-label={`View only for ${u.full_name || u.email}`}
                        onCheckedChange={(v) => setDraft({ ...draft, people: setViewOnly(draft.people, u.id, v) })}
                      />
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <p className="text-12 text-fg-muted">
        {draft.people.length === 0 ? "Nobody picked yet." : `${draft.people.length} ${draft.people.length === 1 ? "person" : "people"} can open it.`} View only people can watch the file but can&apos;t add it to a task or chat.
      </p>
    </div>
  );
}
