"use client";

import { Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "./ui/button";

import {
  fieldId,
  initialValue,
  isScalar,
  type ArrayNode,
  type FieldErrors,
  type JsonValue,
  type ObjectNode,
  type ScalarNode,
  type SchemaNode,
} from "@/lib/schema-form";

type Props = {
  node: SchemaNode;
  name: string;
  pointer: string;
  value: JsonValue;
  required: boolean;
  errors: FieldErrors;
  onChange: (path: (string | number)[], value: JsonValue) => void;
  path: (string | number)[];
  /** One column with full-width controls, for a narrow side panel. */
  compact?: boolean;
};

function ErrorText({ pointer, errors }: { pointer: string; errors: FieldErrors }) {
  const message = errors[pointer];
  return message ? (
    <span id={`${fieldId(pointer)}-error`} className="field-error">
      {message}
    </span>
  ) : null;
}

function ScalarField({
  node,
  name,
  pointer,
  value,
  required,
  errors,
  onChange,
  path,
}: Props & { node: ScalarNode }) {
  const id = fieldId(pointer);
  const invalid = !!errors[pointer];
  const describedBy = invalid ? `${id}-error` : undefined;
  const label = (
    <label htmlFor={id} className="text-small font-medium text-ink-2">
      {node.title}
      {required ? " (required)" : " (optional)"}
    </label>
  );
  if (node.type === "boolean" && !required) {
    // Optional Yes/No: three explicit states. "Not provided" leaves the value out.
    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        {label}
        <select
          id={id}
          name={name}
          className="control"
          value={value === true ? "yes" : value === false ? "no" : ""}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          onChange={(e) => onChange(path, e.target.value === "" ? null : e.target.value === "yes")}
        >
          <option value="">Not provided</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </select>
        <ErrorText pointer={pointer} errors={errors} />
      </div>
    );
  }
  if (node.type === "boolean") {
    return (
      <div className="flex items-center gap-2.5 py-1">
        <input
          id={id}
          name={name}
          type="checkbox"
          className="check"
          checked={Boolean(value)}
          onChange={(e) => onChange(path, e.target.checked)}
          aria-describedby={describedBy}
        />
        <label htmlFor={id} className="text-body-sm text-ink-2">
          {node.title}
        </label>
        <ErrorText pointer={pointer} errors={errors} />
      </div>
    );
  }
  if (node.enum) {
    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        {label}
        <select
          id={id}
          name={name}
          className="control"
          value={value === null || value === undefined ? "" : String(value)}
          required={required}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          onChange={(e) =>
            onChange(
              path,
              node.type === "integer" && e.target.value !== ""
                ? Number(e.target.value)
                : e.target.value,
            )
          }
        >
          <option value="">{required ? "Choose…" : "Not provided"}</option>
          {node.enum.map((o) => (
            <option key={String(o)} value={String(o)}>
              {String(o)}
            </option>
          ))}
        </select>
        <ErrorText pointer={pointer} errors={errors} />
      </div>
    );
  }
  if (node.type === "integer") {
    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        {label}
        <input
          id={id}
          name={name}
          type="number"
          className="control"
          step={1}
          min={node.minimum}
          max={node.maximum}
          required={required}
          value={value === null || value === undefined ? "" : String(value)}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          onChange={(e) => onChange(path, e.target.value === "" ? "" : Number(e.target.value))}
        />
        <ErrorText pointer={pointer} errors={errors} />
      </div>
    );
  }
  const type =
    node.format === "date" ? "date" : node.format === "date-time" ? "datetime-local" : "text";
  // Decimal business values are pattern-validated strings: collect verbatim, never as numbers.
  const decimal = !!node.pattern && /\\d/.test(node.pattern) && /\\\./.test(node.pattern);
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      {label}
      <input
        id={id}
        name={name}
        type={type}
        className="control"
        inputMode={decimal ? "decimal" : undefined}
        pattern={type === "text" ? node.pattern : undefined}
        minLength={node.minLength}
        maxLength={node.maxLength}
        required={required}
        autoComplete="off"
        value={value === null || value === undefined ? "" : String(value)}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        onChange={(e) => onChange(path, e.target.value)}
      />
      <ErrorText pointer={pointer} errors={errors} />
    </div>
  );
}

function ObjectFields({
  node,
  name,
  pointer,
  value,
  errors,
  onChange,
  path,
  compact,
}: Props & { node: ObjectNode }) {
  const obj = (value ?? {}) as Record<string, JsonValue>;
  const body = Object.entries(node.properties).map(([key, child]) => (
    <SchemaFields
      key={key}
      node={child}
      name={`${name}.${key}`}
      pointer={`${pointer}/${key}`}
      value={obj[key] ?? null}
      required={(node.required ?? []).includes(key)}
      errors={errors}
      onChange={onChange}
      path={[...path, key]}
      compact={compact}
    />
  ));
  if (pointer === "") return <>{body}</>;
  return (
    <fieldset
      className={cn(
        "m-0 grid min-w-0 grid-cols-1 gap-4 rounded-inner border border-line-soft bg-surface-muted/60 p-4 pt-2 md:col-span-2",
        !compact && "md:grid-cols-2",
      )}
    >
      <legend className="px-1 text-label font-semibold uppercase tracking-label text-ink-muted">
        {node.title}
      </legend>
      {body}
    </fieldset>
  );
}

function ArrayFields({
  node,
  name,
  pointer,
  value,
  errors,
  onChange,
  path,
  compact,
}: Props & { node: ArrayNode }) {
  const items = Array.isArray(value) ? value : [];
  const blank =
    node.items.type === "object"
      ? (initialValue(node.items) as JsonValue)
      : node.items.type === "boolean"
        ? false
        : "";
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-3 rounded-inner border border-line-soft p-4 pt-2 md:col-span-2">
      <legend className="px-1 text-label font-semibold uppercase tracking-label text-ink-muted">
        {node.title} ({items.length} of at most {node.maxItems})
      </legend>
      <ErrorText pointer={pointer} errors={errors} />
      {items.map((item, i) => (
        <div
          key={i}
          className={cn(
            "flex gap-3 border-l-2 border-line-strong pl-3 [&>*:first-child]:flex-1",
            compact ? "flex-col items-start [&>*:first-child]:w-full" : "items-end",
          )}
        >
          <SchemaFields
            node={node.items}
            name={`${name}.${i}`}
            pointer={`${pointer}/${i}`}
            value={item}
            required
            errors={errors}
            onChange={onChange}
            path={[...path, i]}
            compact={compact}
          />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              onChange(
                path,
                items.filter((_, j) => j !== i),
              )
            }
            aria-label={`Remove ${node.items.title} ${i + 1}`}
          >
            <Trash2 aria-hidden="true" />
            Remove
          </Button>
        </div>
      ))}
      {items.length < node.maxItems && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          className="self-start"
          onClick={() => onChange(path, [...items, blank])}
        >
          <Plus aria-hidden="true" />
          Add {node.items.title.toLowerCase()}
        </Button>
      )}
    </fieldset>
  );
}

/** Renders any node of the supported subset; no program-specific code (AC-F003-014). */
export function SchemaFields(props: Props) {
  const { node } = props;
  if (isScalar(node)) return <ScalarField {...props} node={node} />;
  if (node.type === "object") return <ObjectFields {...props} node={node} />;
  return <ArrayFields {...props} node={node} />;
}
