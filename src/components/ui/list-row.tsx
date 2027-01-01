import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

const INDENT = ["pl-4", "pl-10", "pl-16", "pl-20"];

/**
 * One selectable row of an outline list (customer fields now; sections and questions later).
 * A real button, so it is reachable and operable by keyboard; `aria-current` marks the selection.
 */
export function ListRowButton({
  selected,
  depth = 0,
  strong = false,
  trailing,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  selected: boolean;
  depth?: number;
  strong?: boolean;
  trailing?: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-current={selected ? "true" : undefined}
      className={cn(
        "flex w-full flex-wrap items-center justify-between gap-2 border-0 bg-transparent py-2.5 pr-4 text-left text-body-sm hover:bg-surface-muted",
        INDENT[Math.min(depth, INDENT.length - 1)],
        selected && "bg-brand-tint shadow-nav-active",
        strong ? "font-semibold" : "font-medium",
        className,
      )}
      {...props}
    >
      <span className="min-w-0 break-words">{children}</span>
      {trailing && <span className="flex flex-wrap items-center gap-1.5">{trailing}</span>}
    </button>
  );
}
