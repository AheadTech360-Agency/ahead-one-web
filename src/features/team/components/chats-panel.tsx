"use client";

import { Hash, Lock, MessagesSquare } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { EmptyState } from "@/ui/empty-state";
import type { ChatsGroup } from "../../spaces-chat-contract";
import { formatCount } from "../lib/logic";
import type { ListHandlers, ListKind } from "../lib/task-lists";

const KINDS: { kind: ListKind; label: string }[] = [
  { kind: "open", label: "Open" },
  { kind: "overdue", label: "Overdue" },
  { kind: "done", label: "Done 7d" },
];

function Figure({ label, value, tone, onClick, aria }: { label: string; value: number; tone?: "danger" | "good"; onClick: () => void; aria: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={aria}
      className="block rounded-sm px-2 py-1 text-left outline-none hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
    >
      <span className="block text-11 text-fg-muted">{label}</span>
      <span
        className={cn(
          "figure block text-[20px] font-medium leading-6 tracking-[-0.02em] tabular",
          tone === "danger" ? "text-danger-text" : tone === "good" ? "text-success-text" : value === 0 ? "text-fg-faint" : "text-fg",
        )}
      >
        {formatCount(value)}
      </span>
    </button>
  );
}

const toneOf = (kind: ListKind, n: number) => (kind === "overdue" && n > 0 ? "danger" : kind === "done" && n > 0 ? "good" : undefined);
const valueOf = (k: ListKind, g: { open: number; overdue: number; done_7d: number }) => (k === "open" ? g.open : k === "overdue" ? g.overdue : g.done_7d);

/** The "Chats" group, shaped like a client card: its totals, then one row per chat with Tasks on. Numbers open the task lists. */
export function ChatsPanel({ group, lists }: { group: ChatsGroup; lists: ListHandlers }) {
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-border-subtle px-4 py-3">
        <p className="flex items-center gap-2 text-14 font-semibold text-fg">
          <MessagesSquare className="size-4 text-fg-muted" aria-hidden /> All {group.name.toLowerCase()}
        </p>
        <div className="flex gap-2">
          {KINDS.map((k) => (
            <Figure
              key={k.kind}
              label={k.label}
              value={valueOf(k.kind, group)}
              tone={toneOf(k.kind, valueOf(k.kind, group))}
              onClick={() => lists.chats(k.kind)}
              aria={`${k.label} tasks across all chats: ${valueOf(k.kind, group)}`}
            />
          ))}
        </div>
      </div>
      {group.projects.length === 0 ? (
        <EmptyState compact icon={MessagesSquare} title="No chats with tasks yet" description="Switch Tasks on in a channel's details and it shows here." />
      ) : (
        <ul className="m-0 list-none divide-y divide-border-subtle p-0">
          {group.projects.map((p) => (
            <li key={p.project_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
              <Link
                href={`/messages/${p.conversation_id}`}
                className="flex min-w-0 flex-1 items-center gap-1.5 rounded-xs text-13 font-medium text-fg hover:underline focus-visible:outline-2 focus-visible:outline-ring"
              >
                {p.is_private ? <Lock className="size-3.5 shrink-0 text-fg-faint" aria-label="Private channel" /> : <Hash className="size-3.5 shrink-0 text-fg-faint" aria-hidden />}
                <span className="truncate">{p.chat_name}</span>
              </Link>
              <div className="flex gap-1">
                {KINDS.map((k) => (
                  <Figure
                    key={k.kind}
                    label={k.label}
                    value={valueOf(k.kind, p)}
                    tone={toneOf(k.kind, valueOf(k.kind, p))}
                    onClick={() => lists.chats(k.kind, { projectId: p.project_id, name: p.chat_name })}
                    aria={`${k.label} tasks in ${p.chat_name}: ${valueOf(k.kind, p)}`}
                  />
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
