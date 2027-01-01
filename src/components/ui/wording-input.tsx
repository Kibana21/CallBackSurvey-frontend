"use client";

import { useId, useRef } from "react";
import { fieldGroups, type FieldInfo } from "@/lib/conditions";

const TOKEN = /\{\{(input:[^}|]+)(?:\|[a-z_]+)?\}\}/g;

/** Stored wording -> what the author sees: a customer field appears as [its label]. */
export function shown(wording: string, fields: FieldInfo[]): string {
  return wording.replace(TOKEN, (whole, fact: string) => {
    const field = fields.find((f) => f.fact === fact);
    return field ? `[${field.label}]` : whole;
  });
}

function token(field: FieldInfo): string {
  const format = field.kind === "date" || field.kind === "date-time" ? "|date_long" : "";
  return `{{${field.fact}${format}}}`;
}

/** What the author typed -> stored wording: [a field's label] becomes that customer field. */
export function stored(display: string, fields: FieldInfo[]): string {
  return display.replace(/\[([^\][]+)\]/g, (whole, label: string) => {
    const field = fields.find((f) => f.label.toLowerCase() === label.trim().toLowerCase());
    return field ? token(field) : whole;
  });
}

/**
 * Wording spoken by the assistant (design-system §4.1 `ui/wording-input`). A customer field is
 * inserted from a list by its label and reads as [Label] in the text; the author never types a
 * reference by hand.
 */
export function WordingInput({
  id,
  value,
  onChange,
  fields,
  disabled = false,
  rows = 3,
  maxLength = 1000,
  placeholder,
  inputRef,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  /** Customer fields that can be spoken (lists and groups are left out by the caller). */
  fields: FieldInfo[];
  disabled?: boolean;
  rows?: number;
  maxLength?: number;
  placeholder?: string;
  inputRef?: React.RefObject<HTMLTextAreaElement | null>;
}) {
  const own = useRef<HTMLTextAreaElement>(null);
  const ref = inputRef ?? own;
  const pickId = useId();
  const display = shown(value, fields);
  const insert = (fact: string) => {
    const field = fields.find((f) => f.fact === fact);
    if (!field) return;
    const el = ref.current;
    const at = el ? el.selectionStart : display.length;
    const piece = `[${field.label}]`;
    const next = `${display.slice(0, at)}${piece}${display.slice(el ? el.selectionEnd : at)}`;
    onChange(stored(next, fields));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + piece.length, at + piece.length);
    });
  };
  return (
    <div className="flex flex-col gap-1.5">
      <textarea
        ref={ref}
        id={id}
        className="control"
        rows={rows}
        maxLength={maxLength}
        disabled={disabled}
        placeholder={placeholder}
        value={display}
        onChange={(e) => onChange(stored(e.target.value, fields))}
      />
      {!disabled && fields.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={pickId} className="text-caption text-ink-muted">
            Insert customer field
          </label>
          <select
            id={pickId}
            className="control h-8 w-auto max-w-full text-small"
            value=""
            onChange={(e) => insert(e.target.value)}
          >
            <option value="">Choose a field…</option>
            {fieldGroups(fields).map(([group, items]) => (
              <optgroup key={group} label={group}>
                {items.map((f) => (
                  <option key={f.fact} value={f.fact}>
                    {f.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
      )}
    </div>
  );
}
