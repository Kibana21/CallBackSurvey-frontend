import type { HTMLAttributes, ReactNode, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/**
 * Card-framed, horizontally scrollable data table (VAC-05). The scroll container is a labelled,
 * focusable region so keyboard users can scroll it (axe scrollable-region-focusable).
 */
export function TableCard({
  children,
  footer,
  label,
}: {
  children: ReactNode;
  footer?: ReactNode;
  label: string;
}) {
  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)]">
      <div className="overflow-x-auto" role="region" aria-label={label} tabIndex={0}>
        {children}
      </div>
      {footer && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 text-[13px] text-ink-secondary">
          {footer}
        </div>
      )}
    </div>
  );
}

export function Table({ className, ...props }: HTMLAttributes<HTMLTableElement>) {
  return (
    <table
      className={cn("w-full border-separate border-spacing-0 text-[13.5px]", className)}
      {...props}
    />
  );
}

export function Th({ className, ...props }: ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      scope="col"
      className={cn(
        "whitespace-nowrap border-b border-line bg-surface-muted px-4 py-2.5 text-left text-[11.5px] font-semibold uppercase tracking-[0.04em] text-ink-muted",
        className,
      )}
      {...props}
    />
  );
}

export function Td({ className, ...props }: TdHTMLAttributes<HTMLTableCellElement>) {
  return (
    <td
      className={cn(
        "border-b border-line-soft px-4 py-3 align-middle text-ink group-last/row:border-b-0",
        className,
      )}
      {...props}
    />
  );
}

export function Tr({ className, ...props }: HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn("group/row hover:bg-surface-muted", className)} {...props} />;
}
