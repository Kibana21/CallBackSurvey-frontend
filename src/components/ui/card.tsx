import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Card({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={cn(
        "rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)]",
        className,
      )}
      {...props}
    />
  );
}

/** Small uppercase section label used as a card title. */
export function SectionLabel({
  as: Tag = "h2",
  id,
  className,
  children,
}: {
  as?: "h2" | "h3" | "span";
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Tag
      id={id}
      className={cn(
        "m-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted",
        className,
      )}
    >
      {children}
    </Tag>
  );
}

export function CardHeader({
  title,
  id,
  actions,
  className,
}: {
  title: ReactNode;
  id?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3", className)}>
      <SectionLabel id={id}>{title}</SectionLabel>
      {actions}
    </div>
  );
}
