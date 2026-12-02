"use client";

import { Hash, Lock, MessagesSquare, RotateCw, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { errorMessage } from "@/lib/api/client";
import { useConversations } from "@/lib/api/hooks";
import { cn } from "@/lib/utils";
import { useWorkspace } from "@/lib/workspace";
import { Avatar } from "@/ui/avatar";
import { Button } from "@/ui/button";
import { Checkbox } from "@/ui/checkbox";
import { Dialog, DialogBody, DialogContent, DialogFooter } from "@/ui/dialog";
import { EmptyState } from "@/ui/empty-state";
import { Skeleton } from "@/ui/skeleton";
import { toast } from "@/ui/toaster";
import { useForwardMessages } from "./api";
import { MAX_FORWARD_TARGETS } from "./contract";
import { conversationName, dmPartner } from "./format";
import { matchesTerm, toggleTarget } from "./reply-forward";
import { pinnedFirst } from "./reply-forward";

/** Pick up to 5 conversations, then POST /v1/messages/forward. */
export function ForwardDialog({
  open,
  onOpenChange,
  messageIds,
  onForwarded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Oldest first. */
  messageIds: string[];
  onForwarded: () => void;
}) {
  const { workspaceId, me } = useWorkspace();
  const meId = me?.user.id;
  const q = useConversations(workspaceId);
  const forward = useForwardMessages(meId);
  const [term, setTerm] = useState("");
  const [targets, setTargets] = useState<string[]>([]);

  const all = useMemo(() => pinnedFirst((q.data ?? []).filter((c) => c.is_member)), [q.data]);
  const shown = useMemo(
    () =>
      all.filter((c) => {
        const partner = c.kind === "dm" ? dmPartner(c, meId) : undefined;
        return matchesTerm(term, conversationName(c, meId), partner?.email);
      }),
    [all, term, meId],
  );

  function reset() {
    setTerm("");
    setTargets([]);
  }

  function toggle(id: string) {
    const r = toggleTarget(targets, id, MAX_FORWARD_TARGETS);
    if (r.limit) toast(`You can forward to up to ${MAX_FORWARD_TARGETS} conversations at a time.`);
    setTargets(r.next);
  }

  function submit() {
    if (targets.length === 0 || forward.isPending) return;
    forward.mutate(
      { message_ids: messageIds, conversation_ids: targets },
      {
        onSuccess: () => {
          toast.success("Forwarded");
          onOpenChange(false);
          reset();
          onForwarded();
        },
        onError: (e) => toast.error("Couldn't forward", { description: `${errorMessage(e)} Your selection is still there.` }),
      },
    );
  }

  const count = messageIds.length;
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) reset();
      }}
    >
      <DialogContent
        title={`Forward ${count} ${count === 1 ? "message" : "messages"}`}
        description={`Choose up to ${MAX_FORWARD_TARGETS} conversations.`}
        className="p-0"
        data-forward-dialog
      >
        <div className="relative mx-5 mt-2">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-fg-faint" aria-hidden />
          <input
            type="search"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Find a conversation"
            aria-label="Find a conversation"
            autoFocus
            className="h-8 w-full rounded-sm border border-border bg-surface-sunken pl-8 pr-2 text-13 text-fg placeholder:text-fg-faint focus-visible:border-ring focus-visible:bg-surface focus-visible:outline-none"
          />
        </div>
        <DialogBody className="mt-1 min-h-40 px-3">
          {q.isPending ? (
            <div className="flex flex-col gap-3 p-2" role="status" aria-label="Loading conversations">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex items-center gap-2.5" aria-hidden>
                  <Skeleton className="size-4" />
                  <Skeleton className="size-6 rounded-full" />
                  <Skeleton className="h-3 w-40" />
                </div>
              ))}
            </div>
          ) : q.isError && q.data === undefined ? (
            <EmptyState
              compact
              tone="danger"
              icon={RotateCw}
              title="Couldn't load conversations"
              description={errorMessage(q.error)}
              action={<Button size="sm" onClick={() => q.refetch()}>Try again</Button>}
            />
          ) : shown.length === 0 ? (
            <EmptyState
              compact
              icon={MessagesSquare}
              title={term ? "No conversation matches" : "No conversations yet"}
              description={term ? `Nothing matches "${term.trim()}".` : "Start a conversation first, then forward messages to it."}
            />
          ) : (
            <ul className="flex flex-col" aria-label="Conversations">
              {shown.map((c) => {
                const partner = c.kind === "dm" ? dmPartner(c, meId) : undefined;
                const checked = targets.includes(c.id);
                const name = conversationName(c, meId);
                return (
                  <li key={c.id}>
                    <label
                      className={cn(
                        "flex h-10 cursor-pointer items-center gap-2.5 rounded-sm px-2 hover:bg-hover",
                        checked && "bg-accent-subtle/50",
                      )}
                    >
                      <Checkbox checked={checked} onCheckedChange={() => toggle(c.id)} aria-label={c.kind === "channel" ? `#${name}` : name} />
                      {partner ? (
                        <Avatar user={partner} size="sm" decorative />
                      ) : c.is_private ? (
                        <Lock className="size-4 shrink-0 text-fg-faint" aria-hidden />
                      ) : (
                        <Hash className="size-4 shrink-0 text-fg-faint" aria-hidden />
                      )}
                      <span className="min-w-0 flex-1 truncate text-13 text-fg">{name}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </DialogBody>
        <DialogFooter>
          <span className="mr-auto text-12 text-fg-muted tabular" aria-live="polite">
            {targets.length} of {MAX_FORWARD_TARGETS} selected
          </span>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant="primary" loading={forward.isPending} disabled={targets.length === 0} onClick={submit}>
            Forward
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
