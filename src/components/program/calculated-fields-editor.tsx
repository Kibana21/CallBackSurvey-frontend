"use client";

import { Plus, Save, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { bffPost, useCsrf } from "@/components/csrf";
import { Button } from "@/components/ui/button";
import { Card, SectionLabel } from "@/components/ui/card";
import { ConditionBuilder } from "@/components/ui/condition-builder";
import { Callout, EmptyState } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { ListRowButton } from "@/components/ui/list-row";
import { Tag } from "@/components/ui/status";
import { ValidationSummary } from "@/components/ui/validation-summary";
import { customerFields, defaultRow, sentence, suggestedField } from "@/lib/conditions";
import type { Finding } from "@/lib/findings";
import { CLASSIFICATION_LABELS } from "@/lib/labels";
import { problemMessage } from "@/lib/problems";
import { code, slug } from "@/lib/studio";
import { useCompactScreen, useUnsavedGuard } from "@/lib/unsaved";

type Doc = Record<string, unknown>;
type Calculated = {
  name: string;
  title: string;
  description?: string;
  values: string[];
  rows: { when: unknown; value: string }[];
  default: string;
  "x-classification": string;
};
const words = (value: string) => {
  const s = value.toLowerCase().replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/**
 * Calculated fields (configuration-authoring.md §4.2): a value the platform works out from the
 * customer fields with a table of rules, for example a risk level. The first rule that applies
 * gives the value; otherwise the "otherwise" value is used. No formula is typed.
 */
export function CalculatedFieldsEditor({
  version,
  editable,
  findings,
}: {
  version: {
    version_id: string;
    row_version: number;
    input_schema: Doc;
    program_document: Doc;
    manual_intake_allowed: boolean;
  };
  editable: boolean;
  findings: Finding[];
}) {
  const csrf = useCsrf();
  const router = useRouter();
  const compact = useCompactScreen();
  const canEdit = editable && !compact;
  const [list, setList] = useState<Calculated[]>(
    Array.isArray(version.program_document.derived_facts)
      ? (version.program_document.derived_facts as Calculated[])
      : [],
  );
  const [selected, setSelected] = useState<number | null>(list.length ? 0 : null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useUnsavedGuard(dirty);
  const fields = customerFields(version.input_schema).filter((f) => f.kind !== "object_array");
  const current = selected === null ? null : (list[selected] ?? null);
  const update = (next: Calculated) => {
    setList(list.map((c, i) => (i === selected ? next : c)));
    setDirty(true);
    setNotice(null);
  };

  async function save() {
    setBusy(true);
    setError(null);
    const { status, data } = await bffPost(`/bff/program-versions/${version.version_id}`, csrf, {
      expected_row_version: version.row_version,
      input_schema: version.input_schema,
      program_document: { ...version.program_document, derived_facts: list },
      manual_intake_allowed: version.manual_intake_allowed,
    });
    setBusy(false);
    if (status === 200) {
      setDirty(false);
      setNotice("Draft saved.");
      router.refresh();
      return;
    }
    setError(problemMessage(typeof data.code === "string" ? data.code : undefined));
  }

  return (
    <div className="flex flex-col gap-4">
      {compact && editable && (
        <Callout kind="info" role="note">
          Calculated fields are shown read-only on a small screen. Use a wider screen to edit them.
        </Callout>
      )}
      {error && <Callout kind="error">{error}</Callout>}
      {notice && <Callout kind="success">{notice}</Callout>}
      <ValidationSummary
        findings={findings.filter((f) => f.pointer.startsWith("/derived_facts"))}
        title="Checks on the calculated fields"
        reader={!editable}
      />
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <Card className="flex flex-col" aria-labelledby="calc-list">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <SectionLabel id="calc-list">Calculated fields</SectionLabel>
            {dirty && <Tag>Unsaved changes</Tag>}
          </div>
          {list.length === 0 ? (
            <div className="px-4 pb-4">
              <EmptyState title="This program has no calculated fields.">
                Add one when surveys or survey selection need a value worked out from the customer
                fields, such as a risk level.
              </EmptyState>
            </div>
          ) : (
            <ul
              className="m-0 list-none border-t border-line-soft p-0"
              aria-label="Calculated fields"
            >
              {list.map((c, i) => (
                <li key={i} className="border-b border-line-soft last:border-b-0">
                  <ListRowButton
                    selected={i === selected}
                    onClick={() => setSelected(i)}
                    trailing={
                      <>
                        <Tag>{c.values.length} values</Tag>
                        <Tag>{CLASSIFICATION_LABELS[c["x-classification"]] ?? "No label"}</Tag>
                      </>
                    }
                  >
                    {c.title}
                  </ListRowButton>
                </li>
              ))}
            </ul>
          )}
          {canEdit && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line-soft px-4 py-3">
              <Button
                type="button"
                variant="secondary"
                disabled={list.length >= 20}
                onClick={() => {
                  setList([
                    ...list,
                    {
                      name: slug(
                        "calculated field",
                        list.map((c) => c.name),
                      ),
                      title: "New calculated field",
                      values: ["STANDARD", "HIGH"],
                      rows: [],
                      default: "STANDARD",
                      "x-classification": "CONFIDENTIAL",
                    },
                  ]);
                  setSelected(list.length);
                  setDirty(true);
                }}
              >
                <Plus aria-hidden="true" />
                Add calculated field
              </Button>
              <span className="grow" />
              <Button type="button" onClick={save} disabled={busy || !dirty}>
                <Save aria-hidden="true" />
                {busy ? "Saving…" : "Save draft"}
              </Button>
            </div>
          )}
        </Card>
        <Card className="flex min-w-0 flex-col gap-4 p-5" aria-labelledby="calc-panel">
          <SectionLabel id="calc-panel">{current ? current.title : "Field details"}</SectionLabel>
          {!current ? (
            <p className="m-0 text-body-sm text-ink-secondary">
              Choose a calculated field to see {canEdit ? "and change " : ""}how it is worked out.
            </p>
          ) : (
            <>
              <Field id="calc-title" label="Label shown to authors">
                <input
                  id="calc-title"
                  className="control"
                  maxLength={120}
                  disabled={!canEdit}
                  value={current.title}
                  onChange={(e) => {
                    const others = list.filter((_, i) => i !== selected).map((c) => c.name);
                    const generated =
                      current.name === slug(current.title, others) ||
                      /^calculated_field/.test(current.name);
                    update({
                      ...current,
                      title: e.target.value,
                      name:
                        generated && e.target.value.trim()
                          ? slug(e.target.value, others)
                          : current.name,
                    });
                  }}
                />
              </Field>
              <Field
                id="calc-values"
                label="Possible values"
                hint="One per line, for example Standard, Elevated, High."
              >
                <textarea
                  id="calc-values"
                  className="control"
                  disabled={!canEdit}
                  defaultValue={current.values.map(words).join("\n")}
                  key={`${selected}-${current.values.length}`}
                  onBlur={(e) => {
                    const values = [
                      ...new Set(
                        e.target.value
                          .split("\n")
                          .map((v) => code(v.trim(), [], ""))
                          .filter(Boolean),
                      ),
                    ].slice(0, 20);
                    if (values.length < 2) return;
                    update({
                      ...current,
                      values,
                      default: values.includes(current.default) ? current.default : values[0]!,
                      rows: current.rows.map((r) => ({
                        ...r,
                        value: values.includes(r.value) ? r.value : values[0]!,
                      })),
                    });
                  }}
                />
              </Field>
              <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
                <legend className="p-0 pb-1.5 text-small font-medium text-ink-2">
                  Rules, in order: the first one that applies gives the value
                </legend>
                {current.rows.map((row, r) => (
                  <div
                    key={r}
                    className="flex flex-col gap-2 rounded-inner border border-line p-2.5"
                  >
                    <ConditionBuilder
                      lead="When"
                      condition={row.when}
                      fields={fields}
                      disabled={!canEdit}
                      onChange={(next) =>
                        update({
                          ...current,
                          rows: current.rows.map((x, j) =>
                            j === r ? { ...x, when: next ?? { always: true } } : x,
                          ),
                        })
                      }
                    />
                    <div className="flex flex-wrap items-end gap-2">
                      <Field id={`calc-row-${r}`} label="the value is" className="min-w-40">
                        <select
                          id={`calc-row-${r}`}
                          className="control"
                          disabled={!canEdit}
                          value={row.value}
                          onChange={(e) =>
                            update({
                              ...current,
                              rows: current.rows.map((x, j) =>
                                j === r ? { ...x, value: e.target.value } : x,
                              ),
                            })
                          }
                        >
                          {current.values.map((v) => (
                            <option key={v} value={v}>
                              {words(v)}
                            </option>
                          ))}
                        </select>
                      </Field>
                      {canEdit && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            update({ ...current, rows: current.rows.filter((_, j) => j !== r) })
                          }
                        >
                          <X aria-hidden="true" />
                          Remove rule
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
                {canEdit && current.rows.length < 50 && (
                  <div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={fields.length === 0}
                      onClick={() => {
                        const first = suggestedField(fields);
                        if (!first) return;
                        update({
                          ...current,
                          rows: [
                            ...current.rows,
                            {
                              when: defaultRow(first),
                              value: current.values[current.values.length - 1] ?? current.default,
                            },
                          ],
                        });
                      }}
                    >
                      <Plus aria-hidden="true" />
                      Add a rule
                    </Button>
                  </div>
                )}
              </fieldset>
              <Field id="calc-default" label="Otherwise the value is">
                <select
                  id="calc-default"
                  className="control sm:max-w-xs"
                  disabled={!canEdit}
                  value={current.default}
                  onChange={(e) => update({ ...current, default: e.target.value })}
                >
                  {current.values.map((v) => (
                    <option key={v} value={v}>
                      {words(v)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                id="calc-class"
                label="Data protection label"
                hint="At least as strict as the strictest customer field the rules read."
              >
                <select
                  id="calc-class"
                  className="control sm:max-w-xs"
                  disabled={!canEdit}
                  value={current["x-classification"]}
                  onChange={(e) => update({ ...current, "x-classification": e.target.value })}
                >
                  {(["INTERNAL", "CONFIDENTIAL", "PII"] as const).map((c) => (
                    <option key={c} value={c}>
                      {CLASSIFICATION_LABELS[c]}
                    </option>
                  ))}
                </select>
              </Field>
              <p className="m-0 rounded-inner border border-line bg-surface-muted px-3 py-2 text-body-sm">
                <strong className="font-semibold">{current.title}</strong> is{" "}
                {current.rows
                  .map((r) => `${words(r.value)} when ${sentence(r.when, fields)}; `)
                  .join("")}
                otherwise {words(current.default)}.
              </p>
              {canEdit && (
                <div>
                  <Button
                    type="button"
                    variant="danger"
                    onClick={() => {
                      setList(list.filter((_, i) => i !== selected));
                      setSelected(null);
                      setDirty(true);
                    }}
                  >
                    <Trash2 aria-hidden="true" />
                    Remove calculated field
                  </Button>
                </div>
              )}
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
