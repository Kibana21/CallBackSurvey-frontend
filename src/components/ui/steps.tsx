import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * A short, numbered sequence of things to do on one screen (design-system §4.4 `ui/steps`): an
 * ordered list whose number sits in a marker beside each step's title, so the order is obvious
 * at a glance and is also read out as a list. It is not a wizard: every step is on the page at
 * once and nothing is locked.
 */
export function Steps({ children, className }: { children: ReactNode; className?: string }) {
  return <ol className={cn("m-0 flex list-none flex-col gap-5 p-0", className)}>{children}</ol>;
}

export function Step({
  number,
  title,
  done = false,
  children,
}: {
  number: number;
  title: ReactNode;
  /** The step already has what it needs (its marker is filled). */
  done?: boolean;
  children?: ReactNode;
}) {
  return (
    <li className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 gap-y-2">
      <span
        aria-hidden="true"
        className={cn(
          "flex size-7 items-center justify-center rounded-full border text-small font-semibold",
          done
            ? "border-brand bg-brand text-surface"
            : "border-line-strong bg-surface text-ink-secondary",
        )}
      >
        {number}
      </span>
      <div className="flex min-w-0 flex-col gap-2">
        <h3 className="m-0 pt-0.5 text-body font-semibold text-ink">
          <span className="sr-only">{`Step ${number}: `}</span>
          {title}
        </h3>
        {children}
      </div>
    </li>
  );
}
