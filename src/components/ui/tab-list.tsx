"use client";

import { useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * In-page tabs for one workspace (design-system §4.1 `ui/tab-list`): the same look as LinkTabs,
 * but switching a tab does not leave the page, so unsaved work stays. Arrow keys move between
 * tabs; the panel is labelled by its tab.
 */
export function TabList<T extends string>({
  label,
  tabs,
  active,
  onChange,
  idPrefix,
}: {
  label: string;
  tabs: { id: T; label: ReactNode }[];
  active: T;
  onChange: (id: T) => void;
  idPrefix: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap gap-1 border-b border-line">
      {tabs.map((t, i) => (
        <button
          key={t.id}
          ref={(el) => {
            refs.current[i] = el;
          }}
          type="button"
          role="tab"
          id={`${idPrefix}-tab-${t.id}`}
          aria-selected={t.id === active}
          aria-controls={`${idPrefix}-panel-${t.id}`}
          tabIndex={t.id === active ? 0 : -1}
          onClick={() => onChange(t.id)}
          onKeyDown={(e) => {
            const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
            if (!step) return;
            const next = (i + step + tabs.length) % tabs.length;
            refs.current[next]?.focus();
            onChange(tabs[next]!.id);
          }}
          className={cn(
            "-mb-px border-0 border-b-2 bg-transparent px-3.5 py-2.5 text-body-sm font-medium",
            t.id === active
              ? "border-brand font-semibold text-brand-strong"
              : "border-transparent text-ink-secondary hover:text-ink",
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function TabPanel({
  idPrefix,
  id,
  active,
  children,
}: {
  idPrefix: string;
  id: string;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <div
      role="tabpanel"
      id={`${idPrefix}-panel-${id}`}
      aria-labelledby={`${idPrefix}-tab-${id}`}
      hidden={!active}
      className="flex flex-col gap-4"
    >
      {active && children}
    </div>
  );
}
