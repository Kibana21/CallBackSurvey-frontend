import { AlertTriangle, CheckCircle2, Info, OctagonAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Kind = "info" | "warning" | "success" | "error";
const STYLES: Record<Kind, string> = {
  info: "border-info-line bg-info-soft text-info-ink",
  warning: "border-attention-line bg-attention-soft text-attention",
  success: "border-success-line bg-success-soft text-success",
  error: "border-danger-line bg-danger-soft text-danger-deep",
};
const ICONS = { info: Info, warning: AlertTriangle, success: CheckCircle2, error: OctagonAlert };

/** Inline callout. Errors use role="alert", others role="status" (announced politely). */
export function Callout({
  kind = "info",
  title,
  children,
  className,
  role,
}: {
  kind?: Kind;
  title?: ReactNode;
  children?: ReactNode;
  className?: string;
  role?: "alert" | "status" | "note";
}) {
  const Icon = ICONS[kind];
  return (
    <div
      role={role ?? (kind === "error" ? "alert" : "status")}
      className={cn(
        "flex items-start gap-2.5 rounded-[10px] border px-3.5 py-3 text-[13px] leading-5",
        STYLES[kind],
        className,
      )}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <div className="min-w-0">
        {title && <strong className="font-semibold">{title}</strong>} {children}
      </div>
    </div>
  );
}

export function EmptyState({
  title = "Nothing to show",
  children,
  action,
}: {
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-start gap-1.5 rounded-[var(--radius-card)] border border-dashed border-line-strong bg-surface px-5 py-6">
      <p className="empty m-0 text-[14px] font-semibold text-ink">{title}</p>
      {children && <p className="m-0 text-[13px] text-ink-secondary">{children}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ children }: { children: ReactNode }) {
  return <Callout kind="error">{children}</Callout>;
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("h-3 rounded-md bg-line-soft", className)} />;
}
