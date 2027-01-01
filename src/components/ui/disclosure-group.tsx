"use client";

import { ChevronRight } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Collapsed group for settings or details that most people do not need (design-system §4.1
 * `ui/disclosure-group`). Closed by default; the header shows a one-line summary of the content.
 */
export function DisclosureGroup({
  title,
  summary,
  defaultOpen = false,
  open: controlled,
  onOpenChange,
  children,
}: {
  title: ReactNode;
  summary?: ReactNode;
  defaultOpen?: boolean;
  /** Set to control the group from outside (for example a shortcut that opens it). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  const [own, setOpen] = useState(defaultOpen);
  const open = controlled ?? own;
  const id = useId();
  return (
    <div className="rounded-inner border border-line bg-surface">
      <h3 className="m-0">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => {
            onOpenChange?.(!open);
            setOpen(!open);
          }}
          className="flex w-full items-center gap-2 rounded-inner border-0 bg-transparent px-3.5 py-2.5 text-left text-body-sm font-semibold text-ink hover:bg-surface-muted"
        >
          <ChevronRight
            aria-hidden="true"
            className={cn("size-4 shrink-0 transition-transform", open && "rotate-90")}
          />
          <span>{title}</span>
          {summary && !open && (
            <span className="min-w-0 truncate font-normal text-ink-muted">{summary}</span>
          )}
        </button>
      </h3>
      {/* Closed content is not rendered, so it is absent from the accessibility tree. */}
      <div id={id} hidden={!open} className="border-t border-line-soft px-3.5 py-3">
        {open && children}
      </div>
    </div>
  );
}
