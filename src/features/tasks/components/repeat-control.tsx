"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Repeat } from "lucide-react";
import { useState } from "react";
import { api, errorMessage } from "@/lib/api/client";
import type { Recurrence, SetRecurrence } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";
import { DatePicker } from "@/ui/date-picker";
import { Dialog, DialogBody, DialogClose, DialogContent, DialogFooter } from "@/ui/dialog";
import { Field } from "@/ui/field";
import { Input } from "@/ui/input";
import { Select } from "@/ui/select";
import { toast } from "@/ui/toaster";
import { describeRule, fromYmd, MAX_EVERY, PRESETS, presetOf, WEEKDAYS, ymd, type PresetKey, type Unit } from "../lib/recurrence";

const key = (taskId: string) => ["task", taskId, "recurrence"] as const;

export function useRecurrence(taskId: string) {
  return useQuery({
    queryKey: key(taskId),
    queryFn: ({ signal }) => api<Recurrence | null>(`/v1/tasks/${taskId}/recurrence`, { signal }),
    staleTime: 30_000,
  });
}

function useSaveRecurrence(taskId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: SetRecurrence | null) =>
      body
        ? api<Recurrence>(`/v1/tasks/${taskId}/recurrence`, { method: "PUT", body })
        : api<null>(`/v1/tasks/${taskId}/recurrence`, { method: "DELETE" }).then(() => null),
    onSuccess: (r) => {
      qc.setQueryData(key(taskId), r);
      void qc.invalidateQueries({ queryKey: ["task-activity", taskId] });
    },
  });
}

/** "Repeat" on a task: shows the rule in words and opens the dialog to change it. */
export function RepeatControl({ taskId, disabled }: { taskId: string; disabled: boolean }) {
  const q = useRecurrence(taskId);
  const [open, setOpen] = useState(false);
  const rule = q.data ?? null;
  return (
    <>
      <button
        type="button"
        disabled={disabled || q.isPending}
        onClick={() => setOpen(true)}
        className={cn(
          "inline-flex h-7 max-w-full items-center gap-1.5 rounded-xs px-1 text-13 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
          "enabled:hover:bg-hover disabled:cursor-default",
          rule ? "text-fg" : "text-fg-faint",
        )}
      >
        <Repeat className="size-3.5 shrink-0" aria-hidden />
        <span className="truncate">{rule ? describeRule(rule) : "Doesn't repeat"}</span>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent title="Repeat this task" size="md">
          {open && <RepeatForm taskId={taskId} rule={rule} onDone={() => setOpen(false)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function RepeatForm({ taskId, rule, onDone }: { taskId: string; rule: Recurrence | null; onDone: () => void }) {
  const save = useSaveRecurrence(taskId);
  const [preset, setPreset] = useState<PresetKey>(presetOf(rule));
  const [every, setEvery] = useState(String(rule?.every ?? 1));
  const [unit, setUnit] = useState<Unit>((rule?.unit as Unit) ?? "day");
  const [days, setDays] = useState<number[]>(rule?.weekdays ?? []);
  const [starts, setStarts] = useState<Date | null>(rule ? fromYmd(rule.starts_on) : null);
  const [ends, setEnds] = useState<Date | null>(rule?.ends_on ? fromYmd(rule.ends_on) : null);
  const [error, setError] = useState<string>();

  function toggleDay(d: number) {
    setDays((cur) => (cur.includes(d) ? cur.filter((x) => x !== d) : [...cur, d].sort((a, b) => a - b)));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(undefined);
    let body: SetRecurrence | null = null;
    if (preset !== "none") {
      const p = PRESETS.find((x) => x.key === preset);
      if (p && "rule" in p) {
        body = { ...p.rule, weekdays: [...p.rule.weekdays] };
      } else {
        const n = Number(every);
        if (!Number.isInteger(n) || n < 1 || n > MAX_EVERY[unit]) {
          setError(`Repeat every 1 to ${MAX_EVERY[unit]} ${unit}s.`);
          return;
        }
        if (unit === "week" && days.length === 0) {
          setError("Pick at least one day of the week.");
          return;
        }
        body = { every: n, unit, weekdays: unit === "month" ? [] : days };
      }
      if (starts) body.starts_on = ymd(starts);
      if (ends) body.ends_on = ymd(ends);
    }
    save.mutate(body, {
      onSuccess: () => {
        toast.success(body ? "Repeat saved" : "This task no longer repeats");
        onDone();
      },
      onError: (err) => setError(errorMessage(err)),
    });
  }

  return (
    <form onSubmit={submit} className="contents">
      <DialogBody className="flex flex-col gap-4">
        <Field label="Repeats">
          <Select value={preset} onValueChange={(v) => setPreset(v as PresetKey)} options={PRESETS.map((p) => ({ value: p.key, label: p.label }))} />
        </Field>

        {preset === "custom" && (
          <>
            <div className="grid grid-cols-[6rem_1fr] gap-3">
              <Field label="Every">
                <Input type="number" min={1} max={MAX_EVERY[unit]} value={every} onChange={(e) => setEvery(e.target.value)} />
              </Field>
              <Field label="Unit">
                <Select
                  value={unit}
                  onValueChange={(v) => setUnit(v as Unit)}
                  options={[
                    { value: "day", label: Number(every) === 1 ? "day" : "days" },
                    { value: "week", label: Number(every) === 1 ? "week" : "weeks" },
                    { value: "month", label: Number(every) === 1 ? "month" : "months" },
                  ]}
                />
              </Field>
            </div>
            {unit !== "month" && (
              <Field label={unit === "day" ? "Only on these days" : "On"} hint={unit === "day" ? "Leave all off to repeat every day. Turn off a day to skip it, like Mondays." : undefined}>
                <div role="group" aria-label="Days of the week" className="flex flex-wrap gap-1.5">
                  {WEEKDAYS.map((d) => {
                    const on = unit === "day" && days.length === 0 ? false : days.includes(d.value);
                    return (
                      <button
                        key={d.value}
                        type="button"
                        aria-pressed={on}
                        aria-label={d.long}
                        onClick={() => toggleDay(d.value)}
                        className={cn(
                          "h-8 min-w-11 rounded-sm border px-2 text-13 transition-colors duration-[var(--dur-fast)]",
                          "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
                          on ? "border-accent bg-accent text-fg-on-accent" : "border-border-strong bg-surface text-fg hover:bg-hover",
                        )}
                      >
                        {d.short}
                      </button>
                    );
                  })}
                </div>
              </Field>
            )}
          </>
        )}

        {preset !== "none" && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Starts" optional hint="Defaults to today.">
              <DatePicker value={starts} onChange={setStarts} className="w-full" />
            </Field>
            <Field label="Ends" optional hint="Leave empty to repeat until you stop it.">
              <DatePicker value={ends} onChange={setEnds} className="w-full" />
            </Field>
          </div>
        )}

        <p className="text-12 text-fg-muted">
          Each time, a new copy of this task is created with the same title, details, priority and people. The task you set this on
          stays as it is.
        </p>
        {error && (
          <p role="alert" className="rounded-sm bg-danger-subtle px-3 py-2 text-13 text-danger-text">
            {error}
          </p>
        )}
      </DialogBody>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="ghost">Cancel</Button>
        </DialogClose>
        <Button type="submit" variant="primary" loading={save.isPending}>
          Save
        </Button>
      </DialogFooter>
    </form>
  );
}
