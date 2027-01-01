"use client";

import { Field } from "@/components/ui/field";
import { fieldGroups, type FieldInfo } from "@/lib/conditions";
import { getAt, setAt, type Doc } from "@/lib/customer";

/**
 * A synthetic customer, entered field by field from the program's own customer fields. Used
 * wherever a person tries something out (survey preview, survey selection examples): choices
 * come from the field's allowed values, and an optional field can be left "not provided" to see
 * what happens when information is missing. Never for real customer details.
 */
export function CustomerForm({
  fields,
  value,
  onChange,
  idPrefix,
  wide = false,
}: {
  fields: FieldInfo[];
  value: Doc;
  onChange: (next: Doc) => void;
  idPrefix: string;
  /** Two columns from medium width (a page-wide form rather than a side panel). */
  wide?: boolean;
}) {
  const editable = fields.filter((f) => f.fact.startsWith("input:") && f.kind !== "object_array");
  return (
    <>
      {fieldGroups(editable).map(([group, items]) => (
        <fieldset key={group} className="m-0 flex min-w-0 flex-col gap-2 border-0 p-0">
          <legend className="p-0 pb-1 text-label font-semibold uppercase tracking-chip text-ink-muted">
            {group}
          </legend>
          <div
            className={
              wide
                ? "grid grid-cols-1 gap-3 sm:grid-cols-2"
                : "grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2"
            }
          >
            {items.map((f) => {
              const current = getAt(value, f.fact);
              const id = `${idPrefix}-${f.fact.replace(/[^a-z0-9]/g, "-")}`;
              if (f.kind === "array") {
                const chosen = Array.isArray(current) ? (current as unknown[]) : [];
                if (f.options.length === 0) return null;
                return (
                  <fieldset key={f.fact} className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
                    <legend className="p-0 pb-1 text-small font-medium text-ink-2">
                      {f.label}
                    </legend>
                    {f.options.map((o) => (
                      <label key={o.value} className="flex items-center gap-2 text-body-sm">
                        <input
                          type="checkbox"
                          className="check"
                          checked={chosen.includes(o.value)}
                          onChange={(e) =>
                            onChange(
                              setAtList(
                                value,
                                f.fact,
                                e.target.checked
                                  ? [...chosen, o.value]
                                  : chosen.filter((v) => v !== o.value),
                              ),
                            )
                          }
                        />
                        {o.label}
                      </label>
                    ))}
                  </fieldset>
                );
              }
              return (
                <Field key={f.fact} id={id} label={f.label}>
                  {f.kind === "boolean" ? (
                    <select
                      id={id}
                      className="control"
                      value={current === true ? "yes" : current === false ? "no" : ""}
                      onChange={(e) =>
                        onChange(
                          setAt(
                            value,
                            f.fact,
                            e.target.value === "" ? undefined : e.target.value === "yes",
                          ),
                        )
                      }
                    >
                      {f.optional && <option value="">(not provided)</option>}
                      <option value="yes">Yes</option>
                      <option value="no">No</option>
                    </select>
                  ) : f.options.length > 0 ? (
                    <select
                      id={id}
                      className="control"
                      value={String(current ?? "")}
                      onChange={(e) => onChange(setAt(value, f.fact, e.target.value))}
                    >
                      {f.optional && <option value="">(not provided)</option>}
                      {f.options.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={id}
                      className="control"
                      type={f.kind === "date" ? "date" : "text"}
                      placeholder={f.optional ? "(not provided)" : undefined}
                      value={String(current ?? "")}
                      onChange={(e) =>
                        onChange(
                          setAt(
                            value,
                            f.fact,
                            f.kind === "integer" && /^-?\d+$/.test(e.target.value)
                              ? Number(e.target.value)
                              : e.target.value,
                          ),
                        )
                      }
                    />
                  )}
                </Field>
              );
            })}
          </div>
        </fieldset>
      ))}
    </>
  );
}

/** A list value is kept even when empty (an empty list is a value; it is not "not provided"). */
function setAtList(value: Doc, fact: string, list: unknown[]): Doc {
  const marker = "\u0000list";
  const out = setAt(value, fact, marker);
  const parts = fact.replace(/^input:\//, "").split("/");
  let cur: Record<string, unknown> = out;
  parts.slice(0, -1).forEach((p) => {
    cur = cur[p] as Record<string, unknown>;
  });
  cur[parts[parts.length - 1]!] = list;
  return out;
}
