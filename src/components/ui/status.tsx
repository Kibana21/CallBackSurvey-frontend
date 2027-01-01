import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type Tone = "ready" | "attention" | "progress" | "neutral" | "danger" | "success";

const TONES: Record<Tone, string> = {
  ready: "text-ready bg-ready-soft border-ready-line",
  attention: "text-attention bg-attention-soft border-attention-line",
  progress: "text-progress bg-progress-soft border-progress-line",
  neutral: "text-neutral bg-neutral-soft border-line-strong",
  danger: "text-danger bg-danger-soft border-danger-line",
  success: "text-success bg-success-soft border-success-line",
};

const CASE_TONE: Record<string, Tone> = {
  READY: "ready",
  PENDING_ASSIGNMENT: "attention",
  SCHEDULED: "ready",
  IN_PROGRESS: "progress",
  PENDING_EVALUATION: "progress",
  PENDING_REVIEW: "attention",
  IN_REVIEW: "attention",
  CLOSED: "neutral",
  CANCELLED: "neutral",
  ACTIVE: "success",
  REVOKED: "neutral",
  EXPIRED: "neutral",
};

export function toneFor(status: string): Tone {
  return CASE_TONE[status] ?? "neutral";
}

/** Status shown as text AND colour (never colour alone). */
export function StatusPill({
  children,
  tone,
  className,
}: {
  children: ReactNode;
  tone: Tone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 text-caption font-semibold",
        TONES[tone],
        className,
      )}
    >
      <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current" />
      {children}
    </span>
  );
}

export function Tag({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-control border border-line bg-neutral-soft px-1.5 py-px text-label font-medium text-ink-secondary",
        className,
      )}
    >
      {children}
    </span>
  );
}
