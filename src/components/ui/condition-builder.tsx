"use client";

import { Plus, X } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import {
  complete,
  defaultRow,
  fieldGroups,
  fromGroup,
  numberValue,
  operatorsFor,
  sentence,
  suggestedField,
  toGroup,
  type Condition,
  type FieldInfo,
  type Group,
  type Row,
} from "@/lib/conditions";

/**
 * Conditions as sentences (design-system §4.1 `ui/condition-builder`). The author picks a
 * customer field or an earlier answer by its label, a comparison in words and a value from the
 * allowed values. Nothing is typed as code, and the finished condition is read back in words.
 */
export function ConditionBuilder({
  condition,
  fields,
  onChange,
  lead,
  disabled = false,
  allowGroups = true,
}: {
  condition: unknown;
  fields: FieldInfo[];
  onChange: (next: Condition | undefined) => void;
  /** How the sentence starts, for example "Ask when". */
  lead: string;
  disabled?: boolean;
  /** Offer "any of" groups (kept out of the simple view; see More options). */
  allowGroups?: boolean;
}) {
  const id = useId();
  const group = toGroup(condition);
  if (group === null)
    return (
      <p className="m-0 rounded-inner border border-line bg-surface-muted px-3 py-2 text-body-sm">
        {lead} {sentence(condition, fields)}.{" "}
        <span className="text-ink-muted">
          This was set up with grouped conditions and is shown as it is.
        </span>
      </p>
    );
  const update = (next: Group) => onChange(fromGroup(next));
  const first = suggestedField(fields);
  const addRow = () => first && update({ ...group, rows: [...group.rows, defaultRow(first)] });
  const total = group.rows.length + group.groups.length;
  return (
    <div className="flex flex-col gap-2.5 rounded-inner border border-line bg-surface-muted p-3">
      {total > 0 && (
        <p className="m-0 text-body-sm font-medium" aria-live="polite">
          {lead} {sentence(condition, fields)}.
        </p>
      )}
      {total > 1 && (
        <div className="flex flex-wrap items-center gap-2 text-body-sm text-ink-secondary">
          <label htmlFor={`${id}-join`}>When</label>
          <select
            id={`${id}-join`}
            className="control w-auto"
            disabled={disabled}
            value={group.join}
            onChange={(e) => update({ ...group, join: e.target.value as Group["join"] })}
          >
            <option value="all">all</option>
            <option value="any" disabled={group.groups.length > 0}>
              any
            </option>
          </select>
          <span>of these are true</span>
        </div>
      )}
      {group.rows.map((row, i) => (
        <ConditionRow
          key={i}
          id={`${id}-r${i}`}
          row={row}
          fields={fields}
          disabled={disabled}
          onChange={(next) =>
            update({ ...group, rows: group.rows.map((r, j) => (j === i ? next : r)) })
          }
          onRemove={() => update({ ...group, rows: group.rows.filter((_, j) => j !== i) })}
        />
      ))}
      {group.groups.map((rows, g) => (
        <fieldset
          key={g}
          className="m-0 flex flex-col gap-2 rounded-inner border border-line bg-surface p-2.5"
        >
          <legend className="px-1 text-small font-medium text-ink-2">Any of these</legend>
          {rows.map((row, i) => (
            <ConditionRow
              key={i}
              id={`${id}-g${g}r${i}`}
              row={row}
              fields={fields}
              disabled={disabled}
              onChange={(next) =>
                update({
                  ...group,
                  groups: group.groups.map((x, j) =>
                    j === g ? x.map((r, k) => (k === i ? next : r)) : x,
                  ),
                })
              }
              onRemove={() =>
                update({
                  ...group,
                  groups: group.groups
                    .map((x, j) => (j === g ? x.filter((_, k) => k !== i) : x))
                    .filter((x) => x.length > 0),
                })
              }
            />
          ))}
          {!disabled && first && (
            <div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  update({
                    ...group,
                    groups: group.groups.map((x, j) => (j === g ? [...x, defaultRow(first)] : x)),
                  })
                }
              >
                <Plus aria-hidden="true" />
                Add to this group
              </Button>
            </div>
          )}
        </fieldset>
      ))}
      {!disabled && (
        <div className="flex flex-wrap gap-1">
          <Button type="button" variant="ghost" size="sm" onClick={addRow} disabled={!first}>
            <Plus aria-hidden="true" />
            Add condition
          </Button>
          {allowGroups && group.rows.length > 0 && group.join === "all" && first && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => update({ ...group, groups: [...group.groups, [defaultRow(first)]] })}
            >
              <Plus aria-hidden="true" />
              Add a group (any of…)
            </Button>
          )}
        </div>
      )}
      {fields.length === 0 && (
        <p className="m-0 text-body-sm text-ink-secondary">
          There is nothing to compare yet: choose the program this is written for, or add an earlier
          question.
        </p>
      )}
      {group.rows.some((r) => !complete(r, fields)) && (
        <p className="m-0 text-small text-attention">Finish each condition: choose its value.</p>
      )}
    </div>
  );
}

function ConditionRow({
  id,
  row,
  fields,
  disabled,
  onChange,
  onRemove,
}: {
  id: string;
  row: Row;
  fields: FieldInfo[];
  disabled: boolean;
  onChange: (next: Row) => void;
  onRemove: () => void;
}) {
  const field = fields.find((f) => f.fact === row.fact);
  const operators = field ? operatorsFor(field) : [];
  const op = operators.find((o) => o.op === row.op);
  const many = Array.isArray(row.value) ? (row.value as unknown[]).map(String) : [];
  return (
    <div className="flex items-start gap-1.5">
      {/* The field on its own line, then the comparison and its value: readable in a side panel. */}
      <div className="grid min-w-0 flex-1 grid-cols-2 gap-1.5 [&>*:first-child]:col-span-2">
        <select
          aria-label="Customer field or earlier answer"
          id={`${id}-field`}
          className="control"
          disabled={disabled}
          value={field ? row.fact : ""}
          onChange={(e) => {
            const next = fields.find((f) => f.fact === e.target.value);
            if (next) onChange(defaultRow(next));
          }}
        >
          {!field && <option value="">Choose a field</option>}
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
        <select
          aria-label="Comparison"
          id={`${id}-op`}
          className="control"
          disabled={disabled || !field}
          value={op ? row.op : ""}
          onChange={(e) => {
            const next = operators.find((o) => o.op === e.target.value);
            if (!next || !field) return;
            const firstValue = field.options[0]?.value;
            onChange({
              fact: row.fact,
              op: next.op,
              ...(next.value === "many"
                ? { value: many.length ? many : firstValue ? [firstValue] : [] }
                : next.value === "one"
                  ? {
                      value: Array.isArray(row.value)
                        ? (many[0] ?? firstValue ?? "")
                        : (row.value ?? firstValue ?? ""),
                    }
                  : next.value === "number" && typeof row.value !== "object"
                    ? { value: row.value }
                    : {}),
            });
          }}
        >
          {operators.map((o) => (
            <option key={o.op} value={o.op}>
              {o.label}
            </option>
          ))}
        </select>
        {field && op?.value === "one" && field.options.length > 0 && (
          <select
            aria-label="Value"
            id={`${id}-value`}
            className="control"
            disabled={disabled}
            value={String(row.value ?? "")}
            onChange={(e) => onChange({ ...row, value: e.target.value })}
          >
            {field.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        )}
        {field && op?.value === "one" && field.options.length === 0 && (
          <input
            aria-label="Value"
            id={`${id}-value`}
            className="control"
            type={field.kind === "date" ? "date" : "text"}
            disabled={disabled}
            value={String(row.value ?? "")}
            onChange={(e) => onChange({ ...row, value: e.target.value })}
          />
        )}
        {field && op?.value === "number" && (
          <input
            aria-label="Value"
            id={`${id}-value`}
            className="control"
            inputMode="decimal"
            disabled={disabled}
            defaultValue={row.value === undefined ? "" : String(row.value)}
            onChange={(e) => {
              const value = numberValue(field, e.target.value);
              onChange(value === undefined ? { fact: row.fact, op: row.op } : { ...row, value });
            }}
          />
        )}
        {field && op?.value === "many" && (
          <fieldset className="m-0 flex flex-wrap gap-x-3 gap-y-1 border-0 p-0 py-1.5">
            <legend className="sr-only">Values</legend>
            {field.options.map((o) => (
              <label key={o.value} className="flex items-center gap-1.5 text-body-sm">
                <input
                  type="checkbox"
                  className="check"
                  disabled={disabled}
                  checked={many.includes(o.value)}
                  onChange={(e) =>
                    onChange({
                      ...row,
                      value: e.target.checked
                        ? [...many, o.value]
                        : many.filter((v) => v !== o.value),
                    })
                  }
                />
                {o.label}
              </label>
            ))}
          </fieldset>
        )}
      </div>
      {!disabled && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Remove this condition"
          onClick={onRemove}
        >
          <X aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
