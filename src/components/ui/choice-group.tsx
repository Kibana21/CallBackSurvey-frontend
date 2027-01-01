"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * A small set of choices shown side by side (design-system §4.1 `ui/choice-group`): answer
 * type, mandatory or optional. Real radio buttons, so arrow keys and screen readers work; the
 * selected choice is marked by a border and weight as well as colour.
 */
export function ChoiceGroup<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
  disabled = false,
  columns = false,
}: {
  legend: ReactNode;
  name: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  disabled?: boolean;
  columns?: boolean;
}) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
      <legend className="p-0 pb-1.5 text-small font-medium text-ink-2">{legend}</legend>
      <div className={cn("gap-2", columns ? "grid grid-cols-2 sm:grid-cols-3" : "flex flex-wrap")}>
        {options.map((o) => {
          const on = o.value === value;
          return (
            <label
              key={o.value}
              className={cn(
                "flex min-h-9 cursor-pointer items-center justify-center gap-2 rounded-control border px-3 py-1.5 text-center text-body-sm",
                on
                  ? "border-brand bg-brand-tint font-semibold text-brand-strong"
                  : "border-line-strong bg-surface font-medium text-ink hover:bg-surface-muted",
                disabled && "cursor-not-allowed opacity-60",
              )}
            >
              <input
                type="radio"
                name={name}
                className="check sr-only"
                checked={on}
                disabled={disabled}
                onChange={() => onChange(o.value)}
              />
              {o.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
