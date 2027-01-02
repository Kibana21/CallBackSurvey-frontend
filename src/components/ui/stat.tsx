import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Compact counts read at a glance (design-system §4.4 `ui/stat`): a number with the words that
 * say exactly what it counts. A count that needs attention is marked by a coloured rule and is
 * still plain text. A count can link to the detail it summarises. No totals, charts or
 * percentages are made up here: the caller passes numbers the service returned.
 */
export function StatGrid({ children, label }: { children: ReactNode; label: string }) {
  return (
    <dl
      aria-label={label}
      className="m-0 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5"
    >
      {children}
    </dl>
  );
}

export function Stat({
  label,
  value,
  note,
  tone = "neutral",
  href,
}: {
  label: ReactNode;
  value: ReactNode;
  note?: ReactNode;
  tone?: "neutral" | "attention" | "success";
  href?: string;
}) {
  // A description list: the term is the words, the description is the number. The number is
  // shown first; the order in the markup keeps term before description.
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col-reverse justify-end gap-0.5 rounded-inner border border-l-2 border-line bg-surface px-3 py-2",
        tone === "attention" && "border-l-attention",
        tone === "success" && "border-l-success",
        tone === "neutral" && "border-l-line-strong",
      )}
    >
      <dt className="flex flex-col text-small text-ink-secondary">
        {href ? (
          <a href={href} className="text-ink-secondary underline hover:text-ink">
            {label}
          </a>
        ) : (
          label
        )}
        {note && <span className="text-caption text-ink-muted">{note}</span>}
      </dt>
      <dd className="m-0 text-heading font-semibold text-ink">{value}</dd>
    </div>
  );
}
