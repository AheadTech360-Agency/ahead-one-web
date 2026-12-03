"use client";

import { CheckCircle2, CircleAlert, Copy, Download, Eye, Link2, Lock, Mic, MicOff, Monitor, Pencil, RotateCw, Share2, Volume2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { durationSecs, formatClock, recordingFilename } from "@/lib/files/recording";
import { formatBytes } from "@/lib/files/limits";
import { draftProblem, draftSummary, isPrivateDraft, VISIBILITIES, type ShareDraft } from "@/lib/files/sharing";
import { Button } from "@/ui/button";
import { Checkbox, Switch } from "@/ui/checkbox";
import { Dialog, DialogBody, DialogContent, DialogFooter } from "@/ui/dialog";
import { Input } from "@/ui/input";
import { Spinner } from "@/ui/spinner";
import { copyFileLink, copyPublicLink } from "../files/copy-link";
import { RenameFileDialog } from "../files/rename";
import { PeoplePicker, ShareDialog } from "../files/share-dialog";
import { TaskPicker } from "../files/task-picker";
import { useRecorderInternal, type RecorderTarget } from "./provider";

function targetLine(t: RecorderTarget) {
  if (t.kind === "task") return `It attaches to the task “${t.title}” when you save.`;
  if (t.kind === "chat") return `It is added to your message in ${t.label}. Nothing is sent until you press send.`;
  return "It saves to Files. Only you can see it until you attach it to a task.";
}

/** Who can watch it, chosen before saving and applied right after the upload. */
function WhoCanSee({ draft, setDraft, disabled }: { draft: ShareDraft; setDraft: (d: ShareDraft) => void; disabled: boolean }) {
  const problem = draftProblem(draft);
  return (
    <section aria-labelledby="rec-who" className="flex flex-col gap-2 rounded-sm bg-surface-sunken p-3" data-testid="recording-who">
      <fieldset className="flex flex-col gap-0.5" disabled={disabled}>
        <legend id="rec-who" className="mb-1 text-13 font-medium text-fg">
          Who can see it
        </legend>
        {VISIBILITIES.map((v) => (
          <label
            key={v.value}
            className="flex cursor-pointer items-start gap-2.5 rounded-sm px-1.5 py-1 hover:bg-surface has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
          >
            <input
              type="radio"
              name="recording-visibility"
              value={v.value}
              checked={draft.visibility === v.value}
              onChange={() => setDraft({ ...draft, visibility: v.value })}
              className="mt-1 size-4 accent-[var(--accent)]"
            />
            <span className="text-13 text-fg">{v.label}</span>
          </label>
        ))}
      </fieldset>
      {draft.visibility === "people" && <PeoplePicker draft={draft} setDraft={setDraft} disabled={disabled} />}
      <div className="border-t border-border-subtle pt-2">
        <Switch
          label="Public link"
          description="Anyone with the link can watch, even without an account."
          checked={draft.publicLink}
          disabled={disabled}
          onCheckedChange={(v) => setDraft({ ...draft, publicLink: v })}
        />
      </div>
      <p className={cn("text-12", problem ? "text-warning-text" : "text-fg-muted")} role={problem ? "alert" : undefined}>
        {problem ?? draftSummary(draft)}
      </p>
    </section>
  );
}

export function RecorderDialog() {
  const r = useRecorderInternal();
  const open = r.phase === "consent" || r.phase === "starting" || r.phase === "review" || r.phase === "processing";
  return (
    <Dialog open={open} onOpenChange={(o) => !o && (r.phase === "starting" || r.phase === "processing" ? undefined : r.close())}>
      {r.phase === "review" || r.phase === "processing" ? <Review /> : <Consent />}
    </Dialog>
  );
}

function Consent() {
  const r = useRecorderInternal();
  const starting = r.phase === "starting";
  return (
    <DialogContent
      title="Record your screen"
      description="Show a task, a bug or a walkthrough instead of typing it out. You choose exactly what is shared."
      size="md"
    >
      <DialogBody className="flex flex-col gap-4">
        <ul className="flex flex-col gap-2.5 text-13 text-fg">
          <li className="flex gap-2.5">
            <Monitor className="mt-0.5 size-4 shrink-0 text-fg-faint" aria-hidden />
            <span>
              Your browser asks which <strong className="font-semibold">screen, window or tab</strong> to share. Only that is recorded, in 720p, up to 10 minutes.
            </span>
          </li>
          <li className="flex gap-2.5">
            <Eye className="mt-0.5 size-4 shrink-0 text-fg-faint" aria-hidden />
            <span>If you share your whole screen, anything that appears on it is captured, including notifications.</span>
          </li>
          <li className="flex gap-2.5">
            <Lock className="mt-0.5 size-4 shrink-0 text-fg-faint" aria-hidden />
            <span>{targetLine(r.target)}</span>
          </li>
        </ul>

        <fieldset className="flex flex-col gap-3 rounded-sm bg-surface-sunken p-3.5">
          <legend className="sr-only">Audio</legend>
          <Checkbox
            label="Record my voice"
            description="Uses your microphone. Off unless you turn it on."
            checked={r.options.voice}
            disabled={starting}
            onCheckedChange={(v) => r.setOptions({ ...r.options, voice: v === true })}
          />
          {r.systemAudioLikely ? (
            <Checkbox
              label="Include tab or system audio"
              description="Tick “Share audio” in the browser picker too. Works when you share a tab, and on some systems a whole screen."
              checked={r.options.systemAudio}
              disabled={starting}
              onCheckedChange={(v) => r.setOptions({ ...r.options, systemAudio: v === true })}
            />
          ) : (
            <p className="flex items-center gap-2 text-12 text-fg-muted">
              <Volume2 className="size-3.5 shrink-0" aria-hidden /> This browser can&apos;t share tab or system audio. Use Chrome or Edge for that.
            </p>
          )}
        </fieldset>

        {r.error && (
          <p role="alert" className="flex gap-2 rounded-sm bg-danger-subtle px-3 py-2 text-13 text-danger-text">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {r.error}
          </p>
        )}
        {starting && (
          <p role="status" className="flex items-center gap-2 text-13 text-fg-muted">
            <Spinner label="Waiting for the browser" /> Waiting for you to choose what to share.
          </p>
        )}
      </DialogBody>
      <DialogFooter>
        <Button variant="ghost" onClick={r.close} disabled={starting}>
          Cancel
        </Button>
        <Button variant="primary" onClick={r.begin} loading={starting} data-testid="recorder-start">
          Choose screen and start
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function Review() {
  const r = useRecorderInternal();
  const [picking, setPicking] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const rev = r.review;
  if (r.phase === "processing" || !rev) {
    return (
      <DialogContent title="Finishing your recording" size="sm" hideClose>
        <DialogBody className="flex items-center gap-3 py-6 text-13 text-fg-muted">
          <Spinner label="Finishing" /> Wrapping up the video.
        </DialogBody>
      </DialogContent>
    );
  }
  const saving = r.save.status === "saving";
  const saved = r.save.status === "saved";
  const filename = recordingFilename(r.title || "Screen recording", rev.mime);
  const secs = durationSecs(rev.durationMs);

  return (
    <DialogContent
      title={saved ? "Recording saved" : "Review your recording"}
      description={saved ? undefined : "Watch it back, name it, then save. Nothing is uploaded until you do."}
      size="lg"
      onInteractOutside={(e) => e.preventDefault()}
    >
      <DialogBody className="flex flex-col gap-3.5">
        <video
          src={rev.url}
          controls
          preload="metadata"
          aria-label="Recording preview"
          data-testid="recording-preview"
          className={cn("aspect-video w-full rounded-sm bg-navy-deep object-contain", saved ? "max-h-[22vh]" : "max-h-[34vh]")}
        />
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-12 text-fg-muted tabular">
          <span>{formatClock(secs * 1000)} long</span>
          <span>{formatBytes(rev.blob.size)}</span>
          <span className="inline-flex items-center gap-1">
            {rev.hasAudio ? <Mic className="size-3.5" aria-hidden /> : <MicOff className="size-3.5" aria-hidden />}
            {rev.hasAudio ? "With sound" : "No sound"}
          </span>
        </div>
        {rev.stopReason && (
          <p className="rounded-sm bg-warning-subtle px-3 py-2 text-13 text-warning-text">
            {rev.stopReason === "time" ? "It reached the 10 minute limit and stopped." : "It reached the 100 MB size limit and stopped."}
          </p>
        )}
        <label className="flex flex-col gap-1.5 text-13 font-medium text-fg">
          Title
          <Input
            value={r.title}
            maxLength={120}
            disabled={saving || saved}
            onChange={(e) => r.setTitle(e.target.value)}
            data-testid="recording-title"
          />
        </label>

        {r.target.kind === "chat" ? (
          <p className="flex items-start gap-2 text-12 text-fg-muted" data-testid="recording-chat-note">
            <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden /> Files in a chat can&apos;t be shared separately. Whoever is in the conversation can open it.
          </p>
        ) : (
          !saved && (
            <>
              <WhoCanSee draft={r.shareDraft} setDraft={r.setShareDraft} disabled={saving} />
              <p className="flex items-center gap-2 text-12 text-fg-muted">
                <Lock className="size-3.5 shrink-0" aria-hidden /> {r.target.kind === "task" ? targetLine(r.target) : isPrivateDraft(r.shareDraft) ? targetLine(r.target) : "It saves to Files with the sharing you chose."}
              </p>
            </>
          )
        )}
        {r.save.status === "saving" && (
          <div className="flex flex-col gap-1.5" role="status">
            <div
              role="progressbar"
              aria-label="Upload progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(r.save.progress * 100)}
              className="h-1.5 w-full overflow-hidden rounded-full bg-active"
            >
              <div className="h-full bg-green transition-[width] duration-[var(--dur-base)]" style={{ width: `${Math.max(3, r.save.progress * 100)}%` }} />
            </div>
            <p className="text-12 text-fg-muted tabular">Uploading {Math.round(r.save.progress * 100)}%. Keep this window open.</p>
          </div>
        )}
        {r.save.status === "error" && (
          <p role="alert" className="flex gap-2 rounded-sm bg-danger-subtle px-3 py-2 text-13 text-danger-text">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {r.save.message}
          </p>
        )}
        {saved && (
          <div className="flex flex-col gap-3 rounded-sm bg-success-subtle p-3.5">
            <p className="flex items-start gap-2 text-13 text-success-text">
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span data-testid="recording-saved">
                Saved to{" "}
                <Link href="/files?source=recordings" className="font-semibold underline underline-offset-2" onClick={r.close}>
                  Files
                </Link>
                . {r.attach.status === "attached" ? `Attached to “${r.attach.taskTitle}”, so people on the project can watch it, and the link opens for them too.` : r.share.status === "done" ? `${draftSummary({ visibility: r.share.sharing.visibility, people: r.share.sharing.people.map((p) => ({ userId: p.user.id, viewOnly: p.view_only })), publicLink: r.share.sharing.public_link !== null })}` : isPrivateDraft(r.shareDraft) ? "Only you can see it, and only you can open its link, until you attach it to a task." : r.share.status === "applying" ? "Setting who can see it." : "Sharing is not set yet."}
              </span>
            </p>
            {r.share.status === "applying" && (
              <p role="status" className="flex items-center gap-2 text-13 text-fg-muted">
                <Spinner label="Setting sharing" /> Setting who can see it.
              </p>
            )}
            {r.share.status === "failed" && (
              <p role="alert" className="text-13 text-danger-text">
                Sharing could not be set. Use Share to try again. The recording is still saved.
              </p>
            )}
            {r.attach.status === "attaching" && (
              <p role="status" className="flex items-center gap-2 text-13 text-fg-muted">
                <Spinner label="Attaching" /> Attaching to the task.
              </p>
            )}
            {r.attach.status === "error" && (
              <p role="alert" className="text-13 text-danger-text">
                {r.attach.message} The recording is still saved in Files.
              </p>
            )}
            {r.attach.status !== "attached" && r.attach.status !== "attaching" && (
              <>
                {r.target.kind === "task" ? (
                  <div>
                    <Button size="sm" onClick={() => r.target.kind === "task" && r.attachTo(r.target.taskId, r.target.title)}>
                      <RotateCw aria-hidden /> Try attaching again
                    </Button>
                  </div>
                ) : picking ? (
                  <TaskPicker
                    autoFocus
                    onPick={(t) => {
                      setPicking(false);
                      r.attachTo(t.id, t.title);
                    }}
                  />
                ) : (
                  <div>
                    <Button size="sm" variant="secondary" onClick={() => setPicking(true)} data-testid="recording-attach">
                      Attach to a task
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </DialogBody>
      <DialogFooter className={cn("flex-wrap", saved ? "justify-between" : "justify-end")}>
        {!saved && (
          <Button variant="ghost" onClick={r.close} disabled={saving} className="mr-auto">
            Discard
          </Button>
        )}
        {r.save.status === "saved" && (
          <Button variant="secondary" onClick={() => setRenaming(true)} data-testid="recording-rename">
            <Pencil aria-hidden /> Rename
          </Button>
        )}
        {r.save.status === "saved" && (
          <Button variant="secondary" onClick={() => setSharing(true)} data-testid="recording-share">
            <Share2 aria-hidden /> Share
          </Button>
        )}
        {r.save.status === "saved" && (
          <Button variant="secondary" onClick={() => void copyFileLink(r.save.status === "saved" ? r.save.attachment : { id: "", filename })} data-testid="recording-copy-link">
            <Copy aria-hidden /> Copy link
          </Button>
        )}
        {r.save.status === "saved" && r.share.status === "done" && r.share.sharing.public_link && (
          <Button variant="secondary" onClick={() => r.share.status === "done" && r.share.sharing.public_link && void copyPublicLink(r.share.sharing.public_link.token)} data-testid="recording-copy-public-link">
            <Link2 aria-hidden /> Copy public link
          </Button>
        )}
        <Button variant="secondary" asChild>
          <a href={rev.url} download={filename}>
            <Download aria-hidden /> Download
          </a>
        </Button>
        {saved ? (
          <Button variant="primary" onClick={r.close}>
            Done
          </Button>
        ) : (
          <Button variant="primary" onClick={r.saveNow} loading={saving} disabled={r.target.kind !== "chat" && draftProblem(r.shareDraft) !== null} data-testid="recording-save">
            {r.save.status === "error" ? "Retry upload" : r.target.kind === "chat" ? "Add to message" : r.target.kind === "task" ? "Save and attach" : "Save recording"}
          </Button>
        )}
      </DialogFooter>
      <RenameFileDialog
        file={renaming && r.save.status === "saved" ? { id: r.save.attachment.id, filename: r.title || r.save.attachment.filename } : null}
        onOpenChange={setRenaming}
        onRenamed={(a) => r.setTitle(a.filename)}
      />
      <ShareDialog
        file={sharing && r.save.status === "saved" ? { id: r.save.attachment.id, filename: r.save.attachment.filename } : null}
        onOpenChange={setSharing}
      />
    </DialogContent>
  );
}
