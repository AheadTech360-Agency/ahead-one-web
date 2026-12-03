"use client";

import { cn } from "@/lib/utils";

/** A row of mutually exclusive text buttons (a view or a device), each pressed or not. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; title?: string }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={cn("inline-flex items-center gap-0.5 rounded-sm bg-surface-sunken p-0.5", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={cn(
            "h-6 rounded-xs px-2 text-12 font-medium transition-colors duration-[var(--dur-fast)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring",
            value === o.value ? "bg-surface text-fg shadow-xs" : "text-fg-muted hover:text-fg",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** An on/off switch with a visible label. */
export function Switch({ checked, onChange, children, className }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={cn("inline-flex h-7 items-center gap-2 rounded-sm px-1.5 text-12 font-medium text-fg-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring", className)}
    >
      <span aria-hidden className={cn("relative h-4 w-7 shrink-0 rounded-full border transition-colors", checked ? "border-warning-text bg-warning-text" : "border-border-strong bg-surface-sunken")}>
        <span className={cn("absolute top-0.5 size-2.5 rounded-full bg-surface shadow-xs transition-[left]", checked ? "left-[14px]" : "left-0.5 !bg-fg-faint")} />
      </span>
      {children}
    </button>
  );
}
