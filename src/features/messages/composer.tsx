"use client";

import { ArrowUp, AtSign, Bold, CircleAlert, Code, FileText, Italic, List, ListOrdered, RotateCw, Smile, X } from "lucide-react";
import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { errorMessage } from "@/lib/api/client";
import type { Attachment, UserSummary } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { Avatar } from "@/ui/avatar";
import { Button } from "@/ui/button";
import { IconButton } from "@/ui/icon-button";
import { Spinner } from "@/ui/spinner";
import { toast } from "@/ui/toaster";
import { EmojiPicker } from "@/features/emoji/emoji-picker";
import { useEmoji } from "@/features/emoji/data";
import { completedShortcode, insertAt, shortcodeQuery, suggestShortcodes } from "@/features/emoji/logic";
import { ChooseFilesForChat } from "@/features/files/choose-files-targets";
import { RecordIconButton } from "@/features/recorder/record-button";
import { useRealtimeSend } from "@/features/realtime/provider";
import { VOICE_ENABLED } from "@/features/voice/contract";
import { useVoiceMessage } from "@/features/voice/voice-composer";
import { ACCEPT, checkFile } from "@/lib/files/limits";
import { MAX_ATTACHMENTS, uploadAttachment } from "./api";
import { AttachMenu } from "./attach-menu";
import { displayName, encodeMentions, formatBytes } from "./format";
import { continueList, toggleList, toggleMark } from "./markdown";
import { channelPath, encodeRefs, refLabel, refQuery, taskPath } from "./references";
import { useConversations } from "@/lib/api/hooks";
import { useSearch } from "@/features/tasks/api";
import { useWorkspace } from "@/lib/workspace";

const FORMAT_BUTTONS = [
  { label: "Bold (Ctrl+B)", kind: "mark", mark: "**", Icon: Bold },
  { label: "Italic (Ctrl+I)", kind: "mark", mark: "*", Icon: Italic },
  { label: "Code (Ctrl+E)", kind: "mark", mark: "`", Icon: Code },
  { label: "Bulleted list", kind: "list", ordered: false, Icon: List },
  { label: "Numbered list", kind: "list", ordered: true, Icon: ListOrdered },
] as const;

const MAX_LEN = 4000;
const TYPING_EVERY = 2_000;

type Upload = {
  key: string;
  /** What the chip shows. For an upload this is the File; for a file picked from Files, its name and size. */
  file: { name: string; size: number };
  /** The File to retry with (uploads only). */
  source?: File;
  progress: number;
  status: "uploading" | "done" | "error";
  attachment?: Attachment;
  error?: string;
  controller: AbortController;
};

type Draft = { text: string; mentions: [string, string][] };
const drafts = new Map<string, Draft>();

export type ComposerHandle = { addFiles: (files: File[]) => void; focus: () => void };

type Props = {
  conversationId: string;
  /** People who can be @mentioned here (conversation members). */
  candidates: UserSummary[];
  meId?: string;
  placeholder: string;
  /** Where a screen recording made from here is going, e.g. "#launch". Omit to hide the record button. */
  recordLabel?: string;
  mode?: "new" | "edit";
  initialText?: string;
  initialMentions?: Map<string, string>;
  onSubmit: (body: string, attachments: Attachment[]) => void;
  onCancel?: () => void;
  /** Up arrow in an empty composer: edit your last message. */
  onEditLast?: () => void;
  /** Escape in the box (no mention list open): cancel a reply in progress. */
  onEscape?: () => void;
  disabled?: boolean;
  autoFocus?: boolean;
};

/** Text before the caret that is an @mention in progress: "@ma" -> "ma". */
function mentionQuery(text: string, caret: number) {
  const before = text.slice(0, caret);
  const m = /(^|\s)@([^\s@]{0,30}(?: [^\s@]{0,30})?)$/.exec(before);
  if (!m) return null;
  return { query: m[2], start: caret - m[2].length - 1 };
}

export const Composer = forwardRef<ComposerHandle, Props>(function Composer(
  {
    conversationId,
    candidates,
    meId,
    placeholder,
    recordLabel,
    mode = "new",
    initialText,
    initialMentions,
    onSubmit,
    onCancel,
    onEditLast,
    onEscape,
    disabled,
    autoFocus,
  },
  ref,
) {
  const isEdit = mode === "edit";
  const [text, setText] = useState(() =>
    isEdit ? (initialText ?? "") : (drafts.get(conversationId)?.text ?? ""),
  );
  const mentions = useRef<Map<string, string>>(
    isEdit ? new Map(initialMentions) : new Map(drafts.get(conversationId)?.mentions ?? []),
  );
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [choosing, setChoosing] = useState(false);
  const [popup, setPopup] = useState<{ query: string; start: number } | null>(null);
  const [highlight, setHighlight] = useState(0);
  const [sc, setSc] = useState<{ query: string; start: number } | null>(null);
  const [scHi, setScHi] = useState(0);
  const emojiCats = useEmoji(sc !== null);
  const [dragging, setDragging] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const lastTyping = useRef(0);
  const sendFrame = useRealtimeSend();
  const listId = useId();

  // "#" references to tasks and channels (new messages only).
  const { workspaceId } = useWorkspace();
  const refs = useRef<Map<string, string>>(new Map());
  const [refPop, setRefPop] = useState<{ query: string; start: number } | null>(null);
  const [refHi, setRefHi] = useState(0);
  const [refTerm, setRefTerm] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setRefTerm(refPop?.query.trim() ?? ""), 200);
    return () => clearTimeout(t);
  }, [refPop?.query]);
  const refConvos = useConversations(refPop ? workspaceId : undefined);
  const refTasks = useSearch(refPop ? workspaceId : undefined, refTerm);
  const refItems = useMemo(() => {
    if (!refPop) return [];
    const needle = refPop.query.trim().toLowerCase();
    const channels = (refConvos.data ?? [])
      .filter((c) => c.kind === "channel" && c.name && c.name.toLowerCase().includes(needle))
      .slice(0, 3)
      .map((c) => ({ key: `c-${c.id}`, label: refLabel(c.name ?? ""), sub: "Channel", path: channelPath(c.id) }));
    const tasks = (refTerm.length >= 2 ? (refTasks.data?.tasks ?? []) : [])
      .slice(0, 4)
      .map((t) => ({ key: `t-${t.id}`, label: refLabel(t.title), sub: t.project_name, path: taskPath(t.id) }));
    return [...channels, ...tasks].slice(0, 6);
  }, [refPop, refConvos.data, refTasks.data, refTerm]);
  const refOpen = !isEdit && refPop !== null && refItems.length > 0;

  function pickRef(item: { label: string; path: string }) {
    const el = area.current;
    if (!refPop || !el) return;
    const caret = el.selectionStart;
    const next = `${text.slice(0, refPop.start)}#${item.label} ${text.slice(caret)}`;
    refs.current.set(item.label, `${window.location.origin}${item.path}`);
    setText(next);
    setRefPop(null);
    const pos = refPop.start + item.label.length + 2;
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(pos, pos);
    });
  }

  // Keep the draft per conversation so switching away and back loses nothing.
  useEffect(() => {
    if (isEdit) return;
    if (text) drafts.set(conversationId, { text, mentions: [...mentions.current] });
    else drafts.delete(conversationId);
  }, [conversationId, isEdit, text]);

  // Abort in-flight uploads on unmount.
  const uploadsRef = useRef(uploads);
  useEffect(() => {
    uploadsRef.current = uploads;
  });
  useEffect(() => () => uploadsRef.current.forEach((u) => u.status === "uploading" && u.controller.abort()), []);

  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 240)}px`;
  }, [text]);

  useEffect(() => {
    if (!autoFocus) return;
    const el = area.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [autoFocus]);

  const matches = useMemo(() => {
    if (!popup) return [];
    const q = popup.query.toLowerCase();
    return candidates
      .filter((u) => u.id !== meId)
      .map((u) => {
        const name = displayName(u).toLowerCase();
        const score = name.startsWith(q) ? 0 : name.split(" ").some((w) => w.startsWith(q)) ? 1 : name.includes(q) || u.email.toLowerCase().includes(q) ? 2 : 3;
        return { u, score };
      })
      .filter((x) => x.score < 3)
      .sort((a, b) => a.score - b.score || displayName(a.u).localeCompare(displayName(b.u)))
      .slice(0, 6)
      .map((x) => x.u);
  }, [popup, candidates, meId]);
  const popupOpen = popup !== null && matches.length > 0;
  const scMatches = useMemo(() => (sc && emojiCats ? suggestShortcodes(emojiCats, sc.query) : []), [sc, emojiCats]);
  const scOpen = !popupOpen && scMatches.length > 0;

  /** Put text at the caret (or over the selection), keep focus, and put the caret after it. */
  function insertText(insert: string, keepOpen = false) {
    const el = area.current;
    if (!el || disabled) return;
    const r = insertAt(el.value, el.selectionStart ?? el.value.length, el.selectionEnd ?? el.value.length, insert);
    setText(r.value);
    requestAnimationFrame(() => {
      // Picking several with Shift keeps focus in the picker (moving it would close the popover).
      if (!keepOpen) el.focus();
      el.setSelectionRange(r.caret, r.caret);
    });
  }

  function pickShortcode(char: string) {
    const el = area.current;
    if (!el || !sc) return;
    const caret = el.selectionStart;
    const r = insertAt(text, sc.start, caret, char);
    setText(r.value);
    setSc(null);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(r.caret, r.caret);
    });
  }

  const addFiles = useCallback(
    (files: File[]) => {
      if (isEdit || files.length === 0) return;
      const room = MAX_ATTACHMENTS - uploadsRef.current.length;
      if (room <= 0) {
        toast.error(`You can attach up to ${MAX_ATTACHMENTS} files to one message.`);
        return;
      }
      const accepted: File[] = [];
      for (const f of files.slice(0, room)) {
        const problem = checkFile(f);
        if (problem) toast.error(problem, { description: "Files up to 25 MB, video and audio up to 100 MB." });
        else accepted.push(f);
      }
      if (files.length > room) toast.error(`Only the first ${room} files were added. Messages hold up to ${MAX_ATTACHMENTS}.`);
      for (const file of accepted) startUpload(file);
      area.current?.focus();
    },
    // startUpload is stable for this conversation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isEdit, conversationId],
  );

  function startUpload(file: File, key = `${file.name}-${Date.now()}-${Math.random()}`) {
    const controller = new AbortController();
    setUploads((u) => {
      const existing = u.find((x) => x.key === key);
      const item: Upload = { key, file, source: file, progress: 0, status: "uploading", controller };
      return existing ? u.map((x) => (x.key === key ? item : x)) : [...u, item];
    });
    const patch = (p: Partial<Upload>) => setUploads((u) => u.map((x) => (x.key === key ? { ...x, ...p } : x)));
    uploadAttachment(conversationId, file, (progress) => patch({ progress }), controller.signal)
      .then((attachment) => patch({ status: "done", progress: 1, attachment }))
      .catch((e) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        patch({ status: "error", error: errorMessage(e, "The upload didn't finish.") });
      });
  }

  /** A file picked from Files was copied into this chat: show it as an attachment that is already uploaded. */
  function addCopied(attachment: Attachment) {
    setUploads((u) =>
      u.length >= MAX_ATTACHMENTS
        ? u
        : [
            ...u,
            {
              key: `copy-${attachment.id}`,
              file: { name: attachment.filename, size: attachment.size_bytes },
              progress: 1,
              status: "done",
              attachment,
              controller: new AbortController(),
            },
          ],
    );
    area.current?.focus();
  }

  function removeUpload(key: string) {
    setUploads((u) => {
      u.find((x) => x.key === key)?.controller.abort();
      return u.filter((x) => x.key !== key);
    });
  }

  useImperativeHandle(ref, () => ({ addFiles, focus: () => area.current?.focus() }), [addFiles]);

  // Voice: a finished, uploaded recording goes out at once as a message with an empty body.
  const voice = useVoiceMessage(conversationId, (att) => onSubmit("", [att]));
  const voiceOn = VOICE_ENABLED && !isEdit && !disabled;

  const busy = uploads.some((u) => u.status === "uploading");
  const failedUploads = uploads.some((u) => u.status === "error");
  const trimmed = text.trim();
  const tooLong = text.length > MAX_LEN;
  const canSend = !disabled && !busy && !failedUploads && !tooLong && (trimmed.length > 0 || (!isEdit && uploads.length > 0));

  function submit() {
    if (!canSend) {
      if (busy) toast("Wait for the files to finish uploading, then send.");
      else if (failedUploads) toast.error("Remove or retry the files that didn't upload, then send.");
      return;
    }
    // Drop mention labels the user deleted from the text.
    for (const label of [...mentions.current.keys()]) if (!text.includes(`@${label}`)) mentions.current.delete(label);
    const body = encodeRefs(encodeMentions(trimmed, mentions.current), refs.current);
    const attachments = uploads.flatMap((u) => (u.attachment ? [u.attachment] : []));
    onSubmit(body, attachments);
    if (!isEdit) {
      setText("");
      mentions.current = new Map();
      refs.current = new Map();
      setUploads([]);
      drafts.delete(conversationId);
      lastTyping.current = 0;
    }
  }

  function pick(u: UserSummary) {
    if (!popup || !area.current) return;
    const label = displayName(u);
    const caret = area.current.selectionStart;
    const next = `${text.slice(0, popup.start)}@${label} ${text.slice(caret)}`;
    mentions.current.set(label, u.id);
    setText(next);
    setPopup(null);
    const pos = popup.start + label.length + 2;
    requestAnimationFrame(() => {
      area.current?.focus();
      area.current?.setSelectionRange(pos, pos);
    });
  }

  function syncPopup(value: string, caret: number) {
    const q = mentionQuery(value, caret);
    setPopup(q);
    if (q?.query !== popup?.query) setHighlight(0);
    const r = isEdit || q ? null : refQuery(value, caret);
    setRefPop(r);
    if (r?.query !== refPop?.query) setRefHi(0);
  }

  function onChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    const value = e.target.value;
    const caret = e.target.selectionStart;
    const done = emojiCats ? completedShortcode(value, caret, emojiCats) : null;
    if (done) {
      const r = insertAt(value, done.start, caret, done.char);
      setText(r.value);
      setSc(null);
      requestAnimationFrame(() => area.current?.setSelectionRange(r.caret, r.caret));
      return;
    }
    setText(value);
    syncPopup(value, caret);
    const q = isEdit ? null : shortcodeQuery(value, caret);
    setSc(q);
    if (q?.query !== sc?.query) setScHi(0);
    if (!isEdit && value.trim() && Date.now() - lastTyping.current > TYPING_EVERY) {
      if (sendFrame({ type: "typing", conversation_id: conversationId })) lastTyping.current = Date.now();
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.nativeEvent.isComposing) return;
    if (refOpen) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const d = e.key === "ArrowDown" ? 1 : -1;
        setRefHi((h) => (h + d + refItems.length) % refItems.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        pickRef(refItems[refHi] ?? refItems[0]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setRefPop(null);
        return;
      }
    }
    if (popupOpen) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const d = e.key === "ArrowDown" ? 1 : -1;
        setHighlight((h) => (h + d + matches.length) % matches.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        pick(matches[highlight] ?? matches[0]);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setPopup(null);
        return;
      }
    }
    if (scOpen && sc) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const d = e.key === "ArrowDown" ? 1 : -1;
        setScHi((h) => (h + d + scMatches.length) % scMatches.length);
        return;
      }
      if (e.key === "Enter" || e.key === "Tab") {
        e.preventDefault();
        pickShortcode((scMatches[scHi] ?? scMatches[0]).char);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setSc(null);
        return;
      }
    }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && ["b", "i", "e"].includes(e.key.toLowerCase())) {
      const el = e.currentTarget;
      const mark = ({ b: "**", i: "*", e: "`" } as const)[e.key.toLowerCase() as "b" | "i" | "e"];
      const r = toggleMark(el.value, el.selectionStart, el.selectionEnd, mark);
      e.preventDefault();
      setText(r.value);
      requestAnimationFrame(() => {
        area.current?.focus();
        area.current?.setSelectionRange(r.start, r.end);
      });
      return;
    }
    if (e.key === "Enter" && e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && e.currentTarget.selectionStart === e.currentTarget.selectionEnd) {
      const r = continueList(e.currentTarget.value, e.currentTarget.selectionStart);
      if (r) {
        e.preventDefault();
        setText(r.value);
        requestAnimationFrame(() => area.current?.setSelectionRange(r.caret, r.caret));
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      submit();
      return;
    }
    if (e.key === "Escape" && isEdit) {
      e.preventDefault();
      e.stopPropagation();
      onCancel?.();
      return;
    }
    if (e.key === "Escape" && !isEdit && onEscape) {
      e.preventDefault();
      onEscape();
      return;
    }
    if (e.key === "ArrowUp" && !isEdit && text === "" && uploads.length === 0 && onEditLast) {
      e.preventDefault();
      onEditLast();
    }
  }

  function onPaste(e: React.ClipboardEvent) {
    const files = [...e.clipboardData.files];
    if (files.length && !isEdit) {
      e.preventDefault();
      addFiles(files);
    }
  }

  const remaining = MAX_LEN - text.length;

  return (
    <div
      className="relative"
      onDragOver={(e) => {
        if (isEdit || !e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        if (isEdit) return;
        e.preventDefault();
        setDragging(false);
        addFiles([...e.dataTransfer.files]);
      }}
    >
      {popupOpen && (
        <div
          id={listId}
          role="listbox"
          aria-label="People to mention"
          className="absolute bottom-full left-0 z-[var(--z-popover)] mb-1.5 w-72 max-w-full rounded-md border border-border bg-surface-raised p-1 shadow-popover animate-in-pop"
        >
          {matches.map((u, i) => (
            <div
              key={u.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === highlight}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(u);
              }}
              onMouseEnter={() => setHighlight(i)}
              className={cn(
                "flex h-9 cursor-default items-center gap-2 rounded-xs px-2 text-13",
                i === highlight ? "bg-hover" : "",
              )}
            >
              <Avatar user={u} size="sm" decorative />
              <span className="min-w-0 flex-1 truncate text-fg">{displayName(u)}</span>
              {u.full_name && <span className="max-w-[40%] truncate text-12 text-fg-faint">{u.email}</span>}
            </div>
          ))}
        </div>
      )}

      {refOpen && (
        <div
          role="listbox"
          aria-label="Tasks and channels to link"
          className="absolute bottom-full left-0 z-[var(--z-popover)] mb-1.5 w-80 max-w-full rounded-md border border-border bg-surface-raised p-1 shadow-popover animate-in-pop"
        >
          {refItems.map((it, i) => (
            <div
              key={it.key}
              role="option"
              aria-selected={i === refHi}
              onMouseDown={(e) => {
                e.preventDefault();
                pickRef(it);
              }}
              onMouseEnter={() => setRefHi(i)}
              className={cn("flex h-9 cursor-default items-center gap-2 rounded-xs px-2 text-13", i === refHi && "bg-hover")}
            >
              <span className="min-w-0 flex-1 truncate text-fg">{it.label}</span>
              <span className="max-w-[40%] truncate text-12 text-fg-faint">{it.sub}</span>
            </div>
          ))}
        </div>
      )}

      {scOpen && !refOpen && (
        <div
          role="listbox"
          aria-label="Emoji suggestions"
          className="absolute bottom-full left-0 z-[var(--z-popover)] mb-1.5 w-64 max-w-full rounded-md border border-border bg-surface-raised p-1 shadow-popover animate-in-pop"
        >
          {scMatches.map((e, i) => (
            <div
              key={e.code}
              role="option"
              aria-selected={i === scHi}
              onMouseDown={(ev) => {
                ev.preventDefault();
                pickShortcode(e.char);
              }}
              onMouseEnter={() => setScHi(i)}
              className={cn("flex h-9 cursor-default items-center gap-2.5 rounded-xs px-2 text-13", i === scHi && "bg-hover")}
            >
              <span className="w-6 text-center text-20" aria-hidden>
                {e.char}
              </span>
              <span className="min-w-0 flex-1 truncate text-fg">:{e.code}:</span>
            </div>
          ))}
        </div>
      )}

      <div
        className={cn(
          "rounded-md border bg-surface transition-[border-color,box-shadow] duration-[var(--dur-fast)]",
          "focus-within:border-ring",
          dragging ? "border-ring border-dashed bg-accent-subtle" : "border-border-strong",
        )}
      >
        {uploads.length > 0 && (
          <ul className="flex flex-wrap gap-1.5 px-2 pt-2" aria-label="Attachments">
            {uploads.map((u) => (
              <li
                key={u.key}
                className={cn(
                  "flex h-11 w-56 max-w-full items-center gap-2 rounded-sm border px-2",
                  u.status === "error" ? "border-danger bg-danger-subtle" : "border-border bg-surface-sunken",
                )}
              >
                <span className="flex size-7 shrink-0 items-center justify-center rounded-xs bg-surface text-fg-muted">
                  {u.status === "uploading" ? (
                    <Spinner size={14} label={`Uploading ${u.file.name}`} />
                  ) : u.status === "error" ? (
                    <CircleAlert className="size-4 text-danger-text" aria-hidden />
                  ) : (
                    <FileText className="size-4" aria-hidden />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-12 font-medium text-fg">{u.file.name}</span>
                  <span className={cn("block truncate text-11 tabular", u.status === "error" ? "text-danger-text" : "text-fg-faint")}>
                    {u.status === "uploading"
                      ? `${Math.round(u.progress * 100)}% of ${formatBytes(u.file.size)}`
                      : u.status === "error"
                        ? u.error
                        : formatBytes(u.file.size)}
                  </span>
                </span>
                {u.status === "error" && (
                  <IconButton label={`Retry ${u.file.name}`} size="sm" className="size-6" onClick={() => u.source && startUpload(u.source, u.key)}>
                    <RotateCw aria-hidden />
                  </IconButton>
                )}
                <IconButton label={`Remove ${u.file.name}`} size="sm" className="size-6" onClick={() => removeUpload(u.key)}>
                  <X aria-hidden />
                </IconButton>
              </li>
            ))}
          </ul>
        )}
        {voiceOn && voice.active && voice.strip}
        <label className="sr-only" htmlFor={`${listId}-input`}>
          {placeholder}
        </label>
        <textarea
          id={`${listId}-input`}
          ref={area}
          rows={1}
          value={text}
          disabled={disabled}
          placeholder={placeholder}
          onChange={onChange}
          onKeyDown={onKeyDown}
          onKeyUp={(e) => {
            if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) syncPopup(e.currentTarget.value, e.currentTarget.selectionStart);
          }}
          onClick={(e) => syncPopup(e.currentTarget.value, e.currentTarget.selectionStart)}
          onBlur={() => {
            setPopup(null);
            setRefPop(null);
            setSc(null);
          }}
          onPaste={onPaste}
          role="combobox"
          aria-expanded={popupOpen}
          aria-controls={popupOpen ? listId : undefined}
          aria-activedescendant={popupOpen ? `${listId}-${highlight}` : undefined}
          aria-autocomplete="list"
          aria-invalid={tooLong || undefined}
          className={cn(
            "block max-h-60 min-h-10 w-full resize-none bg-transparent px-3 py-2.5 text-14 leading-[22px] text-fg outline-none placeholder:text-fg-faint disabled:cursor-not-allowed",
            voiceOn && voice.recording && "hidden",
          )}
        />
        <div className="flex items-center gap-1 px-1.5 pb-1.5">
          {!isEdit && (
            <>
              <AttachMenu disabled={disabled} onUpload={() => fileInput.current?.click()} onChoose={() => setChoosing(true)} />
              <ChooseFilesForChat
                conversationId={conversationId}
                room={MAX_ATTACHMENTS - uploads.length}
                open={choosing && uploads.length < MAX_ATTACHMENTS}
                onOpenChange={setChoosing}
                onAdded={addCopied}
              />
              <input
                ref={fileInput}
                type="file"
                multiple
                hidden
                accept={ACCEPT}
                onChange={(e) => {
                  addFiles([...(e.target.files ?? [])]);
                  e.target.value = "";
                }}
              />
              {recordLabel && (
                <RecordIconButton
                  label="Record screen"
                  className="size-7 [&_svg]:size-3.5"
                  target={{ kind: "chat", label: recordLabel, onFile: (f) => addFiles([f]) }}
                />
              )}
              <IconButton
                label="Mention someone"
                size="sm"
                disabled={disabled}
                onClick={() => {
                  const el = area.current;
                  if (!el) return;
                  const caret = el.selectionStart ?? text.length;
                  const needsSpace = caret > 0 && !/\s/.test(text[caret - 1]);
                  const next = `${text.slice(0, caret)}${needsSpace ? " " : ""}@${text.slice(caret)}`;
                  setText(next);
                  const pos = caret + (needsSpace ? 2 : 1);
                  requestAnimationFrame(() => {
                    el.focus();
                    el.setSelectionRange(pos, pos);
                    syncPopup(next, pos);
                  });
                }}
              >
                <AtSign aria-hidden />
              </IconButton>
            </>
          )}
          <EmojiPicker onPick={insertText} onCloseFocus={(e) => {
            e.preventDefault();
            area.current?.focus();
          }}>
            <IconButton label="Add emoji" size="sm" disabled={disabled}>
              <Smile aria-hidden />
            </IconButton>
          </EmojiPicker>
          {!isEdit && <span aria-hidden className="mx-0.5 h-4 w-px bg-border" />}
          {FORMAT_BUTTONS.map((f) => (
            <IconButton
              key={f.label}
              label={f.label}
              size="sm"
              disabled={disabled}
              onClick={() => {
                const el = area.current;
                if (!el) return;
                const r =
                  f.kind === "mark"
                    ? toggleMark(el.value, el.selectionStart, el.selectionEnd, f.mark)
                    : toggleList(el.value, el.selectionStart, el.selectionEnd, f.ordered);
                setText(r.value);
                requestAnimationFrame(() => {
                  el.focus();
                  el.setSelectionRange(r.start, r.end);
                });
              }}
            >
              <f.Icon aria-hidden />
            </IconButton>
          ))}
          <span className="min-w-0 flex-1" />
          {remaining < 200 && (
            <span className={cn("px-1 text-11 tabular", remaining < 0 ? "font-medium text-danger-text" : "text-fg-faint")} aria-live="polite">
              {remaining < 0 ? `${-remaining} over the limit` : `${remaining} left`}
            </span>
          )}
          {isEdit ? (
            <>
              <Button size="sm" variant="ghost" onClick={onCancel}>
                Cancel
              </Button>
              <Button size="sm" variant="primary" onClick={submit} disabled={!canSend}>
                Save
              </Button>
            </>
          ) : voiceOn && !voice.active && trimmed.length === 0 && uploads.length === 0 ? (
            voice.micButton
          ) : (
            <button
              type="button"
              onClick={submit}
              aria-label="Send message"
              aria-disabled={!canSend}
              className={cn(
                "inline-flex size-7 items-center justify-center rounded-sm transition-colors duration-[var(--dur-fast)]",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                canSend ? "bg-accent text-fg-on-accent hover:bg-accent-hover" : "bg-active text-fg-faint",
              )}
            >
              <ArrowUp className="size-4" strokeWidth={2.25} aria-hidden />
            </button>
          )}
        </div>
      </div>
      {!isEdit && (
        <p className="mt-1 hidden px-1 text-11 text-fg-faint sm:block" aria-hidden>
          <span className="font-medium text-fg-muted">Enter</span> to send, <span className="font-medium text-fg-muted">Shift + Enter</span> for a new line.
          Format with <span className="font-medium text-fg-muted">**bold**</span>, <span className="font-medium text-fg-muted">*italic*</span> and{" "}
          <span className="font-medium text-fg-muted">`code`</span>, or press <span className="font-medium text-fg-muted">Ctrl + B</span> / <span className="font-medium text-fg-muted">Ctrl + I</span>.
        </p>
      )}
      {isEdit && (
        <p className="mt-1 px-1 text-11 text-fg-faint" aria-hidden>
          <span className="font-medium text-fg-muted">Enter</span> to save, <span className="font-medium text-fg-muted">Esc</span> to cancel
        </p>
      )}
    </div>
  );
});
