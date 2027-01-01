"use client";

import type { FormEvent, ReactNode, RefObject } from "react";
import { cn } from "@/lib/cn";

/**
 * Shared dialog (design-system §4.1 `ui/dialog`): native <dialog> opened with showModal(), so
 * focus is trapped and Escape closes it. The caller owns the ref, the form fields and the
 * action buttons; destructive actions state their effect in the button text.
 */
export function Dialog({
  dialogRef,
  titleId,
  title,
  description,
  error,
  onSubmit,
  actions,
  size = "md",
  children,
}: {
  dialogRef: RefObject<HTMLDialogElement | null>;
  titleId: string;
  title: ReactNode;
  description?: ReactNode;
  error?: string | null;
  onSubmit: (ev: FormEvent<HTMLFormElement>) => void;
  actions: ReactNode;
  size?: "sm" | "md" | "lg";
  children?: ReactNode;
}) {
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={cn(
        "m-auto rounded-panel border border-line bg-surface p-0 text-ink shadow-overlay",
        size === "sm" && "w-[min(92vw,440px)]",
        size === "md" && "w-[min(92vw,460px)]",
        size === "lg" && "w-[min(94vw,640px)]",
      )}
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4 p-6">
        <h2 id={titleId} className="m-0 text-heading font-semibold">
          {title}
        </h2>
        {description && <p className="m-0 text-body-sm text-ink-secondary">{description}</p>}
        {error && (
          <p
            role="alert"
            className="m-0 rounded-control border border-danger-line bg-danger-soft px-3 py-2 text-body-sm font-medium text-danger-deep"
          >
            {error}
          </p>
        )}
        {children}
        <div className="flex flex-wrap justify-end gap-2">{actions}</div>
      </form>
    </dialog>
  );
}
