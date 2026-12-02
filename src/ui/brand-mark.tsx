import { cn } from "@/lib/utils";

/**
 * The AheadTech360 mark, inline so its fills follow the theme: brand navy and green on light,
 * a lifted navy on the dark grounds so the stroke keeps its contrast. Same paths as
 * public/brand/mark.svg, traced from the original artwork. Decorative by default; pass `label` when it
 * stands alone.
 */
export function BrandMark({ className, label }: { className?: string; label?: string }) {
  return (
    <svg
      viewBox="31.94 21.27 206.48 206.48"
      className={cn("size-6 shrink-0", className)}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path fill="var(--mark-navy)" d="M100.62 46.75 L130.10 46.66 L69.02 202.34 L33.44 202.36 Z" />
      <path fill="var(--mark-green)" fillRule="evenodd" d="M140.34 46.67 L168.25 46.73 L236.92 202.36 L192.23 202.35 L93.59 139.42 L102.19 117.64 L185.20 168.19 L154.40 84.79 L137.91 128.59 L113.90 114.12 Z M98.76 153.39 L122.11 167.60 L109.00 202.35 L78.79 202.34 Z" />
    </svg>
  );
}
