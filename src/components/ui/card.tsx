import type { ComponentPropsWithRef, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Card({ className, ...props }: ComponentPropsWithRef<"section">) {
  return (
    <section
      className={cn("rounded-card border border-line bg-surface shadow-card", className)}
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
  as?: "h2" | "h3" | "h4" | "span";
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Tag
      id={id}
      className={cn(
        "m-0 text-label font-semibold uppercase tracking-label text-ink-muted",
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
