"use client";

import { ArrowDown, ArrowUp, FolderPlus, Plus, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { bffPost, useCsrf } from "@/components/csrf";
import { Button } from "@/components/ui/button";
import { Card, SectionLabel } from "@/components/ui/card";
import { DisclosureGroup } from "@/components/ui/disclosure-group";
import { Callout, EmptyState } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { ListRowButton } from "@/components/ui/list-row";
import { Tag } from "@/components/ui/status";
import { ValidationSummary } from "@/components/ui/validation-summary";
import { fieldPath, type Finding } from "@/lib/findings";
import { CLASSIFICATION_LABELS, SHARING_LABELS } from "@/lib/labels";
import { problemMessage } from "@/lib/problems";
import {
  addField,
  decimalDigits,
  fieldOrder,
  defaultSharing,
  getNode,
  KIND_LABELS,
  kindOf,
  labelMap,
  LEAF_KINDS,
  moveField,
  positionOf,
  pruneLimits,
  rekey,
  removeField,
  rows,
  setAttribute,
  setDecimal,
  setKind,
  setRequired,
  sharingKey,
  valueNode,
  type FieldKind,
  type Node,
  type Row,
} from "@/lib/program-fields";
import { useCompactScreen, useUnsavedGuard } from "@/lib/unsaved";

export type EditableVersion = {
  version_id: string;
  row_version: number;
  input_schema: Node;
  program_document: Node;
  manual_intake_allowed: boolean;
};

const same = (a: string[] | null, b: string[]) => !!a && a.join("/") === b.join("/");
const limitsOf = (doc: Node): Record<string, string> =>
  typeof doc.field_sharing_limits === "object" && doc.field_sharing_limits !== null
    ? (doc.field_sharing_limits as Record<string, string>)
    : {};

export function CustomerFieldsEditor({
  version,
  editable,
  findings,
}: {
  version: EditableVersion;
  editable: boolean;
  findings: Finding[];
}) {
  const csrf = useCsrf();
  const router = useRouter();
  const compact = useCompactScreen();
  const canEdit = editable && !compact;
  const [schema, setSchema] = useState<Node>(version.input_schema);
  const [limits, setLimits] = useState<Record<string, string>>(limitsOf(version.program_document));
  const [selected, setSelected] = useState<string[] | null>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [focusLabel, setFocusLabel] = useState(0);
  // Fields added since the last save: their key still follows the label.
  const [fresh, setFresh] = useState<string[]>([]);
  // The order is saved with the program once it has been set, or when this session changes it.
  const [ordered, setOrdered] = useState("field_order" in version.program_document);
  const [moved, setMoved] = useState("");
  const labelRef = useRef<HTMLInputElement>(null);
  useUnsavedGuard(dirty);

  const list = useMemo(() => rows(schema), [schema]);
  const labels = useMemo(() => labelMap(schema), [schema]);
  const current: Row | null = list.find((r) => same(selected, r.path)) ?? null;
  const fieldFindings = findings.filter(
    (f) => f.document === "input_schema" || f.pointer.startsWith("/field_sharing_limits"),
  );

  useEffect(() => {
    if (focusLabel > 0) labelRef.current?.focus();
  }, [focusLabel]);

  function change(next: Node) {
    setSchema(next);
    setDirty(true);
    setNotice(null);
  }

  function add(kind: FieldKind) {
    // New items go into the selected group, otherwise to the top level.
    const into =
      current && (current.kind === "GROUP" || current.kind === "REPEATING_GROUP")
        ? current.path
        : current
          ? current.path.slice(0, -1)
          : [];
    const result = addField(schema, into, kind === "GROUP" ? "New group" : "New field", kind);
    change(setRequired(result.schema, result.path, false));
    setOrdered(true);
    setSelected(result.path);
    setFresh((f) => [...f, result.path.join("/")]);
    setFocusLabel((n) => n + 1);
  }

  function move(row: Row, direction: -1 | 1) {
    const next = moveField(schema, row.path, direction);
    const at = positionOf(next, row.path);
    change(next);
    setOrdered(true);
    setMoved(
      `${row.label} moved ${direction < 0 ? "up" : "down"}. Position ${at.index} of ${at.count}.`,
    );
  }

  function activate(f: Finding) {
    const path = f.pointer.startsWith("/field_sharing_limits/")
      ? f.pointer
          .split("/")[2]!
          .replace(/~1/g, "/")
          .replace(/^input:\//, "")
          .split("/")
      : fieldPath(f.pointer);
    const target =
      list.find((r) => same(path, r.path)) ?? list.find((r) => same(path.slice(0, -1), r.path));
    if (target) {
      setSelected(target.path);
      setFocusLabel((n) => n + 1);
    }
  }

  async function save() {
    setBusy(true);
    setError(null);
    const document = { ...version.program_document };
    const kept = pruneLimits(schema, limits);
    if (Object.keys(kept).length > 0) document.field_sharing_limits = kept;
    else delete document.field_sharing_limits;
    if (ordered) document.field_order = fieldOrder(schema);
    const { status, data } = await bffPost(`/bff/program-versions/${version.version_id}`, csrf, {
      expected_row_version: version.row_version,
      input_schema: schema,
      program_document: document,
      manual_intake_allowed: version.manual_intake_allowed,
    });
    setBusy(false);
    if (status === 200) {
      setDirty(false);
      setFresh([]);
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
          Customer fields are shown read-only on a small screen. Use a wider screen to edit them.
        </Callout>
      )}
      {error && <Callout kind="error">{error}</Callout>}
      {notice && <Callout kind="success">{notice}</Callout>}
      <ValidationSummary
        findings={fieldFindings}
        labels={labels}
        onActivate={activate}
        title="Checks on the customer fields"
        reader={!editable}
        note={
          canEdit
            ? "Choose an item to go to the field. Items marked “Needs your acceptance” do not block you: you confirm them when you choose Submit for approval."
            : undefined
        }
      />
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card className="flex flex-col" aria-labelledby="cf-list">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <SectionLabel id="cf-list">Customer fields</SectionLabel>
            {dirty && <Tag>Unsaved changes</Tag>}
          </div>
          {list.length === 0 ? (
            <div className="px-4 pb-4">
              <EmptyState title="This program has no customer fields yet.">
                Add the information a sending system provides with each callback request.
              </EmptyState>
            </div>
          ) : (
            <ul
              className="m-0 list-none border-t border-line-soft p-0"
              aria-label="Customer fields"
            >
              {list.map((r) => {
                const on = same(selected, r.path);
                const group = r.kind === "GROUP" || r.kind === "REPEATING_GROUP";
                return (
                  <li key={r.path.join("/")} className="border-b border-line-soft last:border-b-0">
                    <ListRowButton
                      selected={on}
                      depth={r.depth}
                      strong={group}
                      onClick={() => setSelected(r.path)}
                      trailing={
                        <>
                          <Tag>{KIND_LABELS[r.kind]}</Tag>
                          <Tag>{r.required ? "Required" : "Optional"}</Tag>
                          {r.classification && <Tag>{CLASSIFICATION_LABELS[r.classification]}</Tag>}
                        </>
                      }
                    >
                      {r.label}
                    </ListRowButton>
                  </li>
                );
              })}
            </ul>
          )}
          {canEdit && (
            <div className="flex flex-wrap items-center gap-2 border-t border-line-soft px-4 py-3">
              <Button type="button" variant="secondary" onClick={() => add("TEXT")}>
                <Plus aria-hidden="true" />
                Add field
              </Button>
              <Button type="button" variant="ghost" onClick={() => add("GROUP")}>
                <FolderPlus aria-hidden="true" />
                Add group
              </Button>
              <span className="grow" />
              <Button type="button" onClick={save} disabled={busy || !dirty}>
                <Save aria-hidden="true" />
                {busy ? "Saving…" : "Save draft"}
              </Button>
            </div>
          )}
        </Card>
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="flex flex-col gap-4 p-5" aria-labelledby="cf-panel">
            <SectionLabel id="cf-panel">
              {current ? `${KIND_LABELS[current.kind]} · ${current.label}` : "Field details"}
            </SectionLabel>
            <p className="sr-only" role="status" aria-live="polite">
              {moved}
            </p>
            {!current ? (
              <p className="m-0 text-body-sm text-ink-secondary">
                Choose a field to see {canEdit ? "and change " : ""}its details.
              </p>
            ) : (
              <FieldPanel
                row={current}
                schema={schema}
                disabled={!canEdit}
                labelRef={labelRef}
                limit={limits[sharingKey(schema, current.path) ?? ""] ?? ""}
                position={positionOf(schema, current.path)}
                onMove={(direction) => move(current, direction)}
                onSchema={change}
                onLabel={(label) => {
                  const named = setAttribute(schema, current.path, "title", label);
                  const id = current.path.join("/");
                  if (!fresh.includes(id) || !label.trim()) return change(named);
                  const moved = rekey(named, current.path, label);
                  change(moved.schema);
                  setSelected(moved.path);
                  setFresh((f) => f.map((x) => (x === id ? moved.path.join("/") : x)));
                }}
                onLimit={(value) => {
                  const key = sharingKey(schema, current.path);
                  if (!key) return;
                  const next = { ...limits };
                  if (value) next[key] = value;
                  else delete next[key];
                  setLimits(next);
                  setDirty(true);
                  setNotice(null);
                }}
                onRemove={() => {
                  change(removeField(schema, current.path));
                  setSelected(null);
                }}
              />
            )}
          </Card>
          <DisclosureGroup
            title="View technical definition"
            summary="Read-only, for integration teams"
          >
            <pre className="m-0 max-h-96 overflow-auto whitespace-pre-wrap break-words font-mono text-caption text-ink-secondary">
              {JSON.stringify(schema, null, 2)}
            </pre>
          </DisclosureGroup>
        </div>
      </div>
    </div>
  );
}

function FieldPanel({
  row,
  schema,
  disabled,
  labelRef,
  limit,
  position,
  onMove,
  onSchema,
  onLabel,
  onLimit,
  onRemove,
}: {
  row: Row;
  schema: Node;
  disabled: boolean;
  labelRef: React.RefObject<HTMLInputElement | null>;
  limit: string;
  position: { index: number; count: number };
  onMove: (direction: -1 | 1) => void;
  onSchema: (next: Node) => void;
  onLabel: (label: string) => void;
  onLimit: (value: string) => void;
  onRemove: () => void;
}) {
  const node = getNode(schema, row.path) ?? row.node;
  const value = valueNode(node);
  const kind = row.kind;
  const leafKind = kind === "LIST" ? kindOf(value) : kind;
  const isGroup = kind === "GROUP" || kind === "REPEATING_GROUP";
  const set = (name: string, v: unknown) => onSchema(setAttribute(schema, row.path, name, v));
  const num = (v: string) =>
    v.trim() === "" || Number.isNaN(Number(v)) ? undefined : Math.trunc(Number(v));
  const digits = decimalDigits(value);
  const shareKey = sharingKey(schema, row.path);
  const cls = row.classification;
  return (
    <div className="flex flex-col gap-4">
      <Field id="cf-label" label="Label shown to authors">
        <input
          ref={labelRef}
          id="cf-label"
          className="control"
          maxLength={120}
          disabled={disabled}
          value={String(node.title ?? "")}
          onChange={(e) => onLabel(e.target.value)}
        />
      </Field>
      <Field
        id="cf-description"
        label="Description"
        hint="Optional. Helps authors and integration teams."
      >
        <textarea
          id="cf-description"
          className="control"
          maxLength={1000}
          disabled={disabled}
          value={String(node.description ?? "")}
          onChange={(e) => set("description", e.target.value)}
        />
      </Field>
      {!isGroup && (
        <Field id="cf-type" label={kind === "LIST" ? "Each entry is a" : "Type"}>
          <select
            id="cf-type"
            className="control"
            disabled={disabled}
            value={leafKind}
            onChange={(e) => onSchema(setKind(schema, row.path, e.target.value as FieldKind))}
          >
            {LEAF_KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </Field>
      )}
      <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
        <legend className="p-0 text-small font-medium text-ink-2">
          Does the sending system have to provide it?
        </legend>
        <div className="flex flex-wrap gap-4 text-body-sm">
          {[true, false].map((req) => (
            <label key={String(req)} className="flex items-center gap-2">
              <input
                type="radio"
                name="cf-required"
                className="check"
                disabled={disabled}
                checked={row.required === req}
                onChange={() => onSchema(setRequired(schema, row.path, req))}
              />
              {req ? "Required" : "Optional"}
            </label>
          ))}
        </div>
      </fieldset>
      {(kind === "LIST" || kind === "REPEATING_GROUP") && (
        <Field id="cf-max-items" label="Most entries allowed">
          <input
            id="cf-max-items"
            className="control"
            inputMode="numeric"
            disabled={disabled}
            value={String(node.maxItems ?? "")}
            onChange={(e) => set("maxItems", num(e.target.value))}
          />
        </Field>
      )}
      {leafKind === "TEXT" && !isGroup && (
        <Field id="cf-max-length" label="Longest text allowed (characters)">
          <input
            id="cf-max-length"
            className="control"
            inputMode="numeric"
            disabled={disabled}
            value={String(value.maxLength ?? "")}
            onChange={(e) => set("maxLength", num(e.target.value))}
          />
        </Field>
      )}
      {leafKind === "CHOICE" && !isGroup && (
        <Field
          id="cf-choices"
          label="Choices"
          hint="One choice per line, as the sending system sends it."
        >
          <textarea
            id="cf-choices"
            className="control"
            disabled={disabled}
            value={Array.isArray(value.enum) ? value.enum.join("\n") : ""}
            onChange={(e) =>
              set(
                "enum",
                e.target.value.split("\n").map((s) => s.trimStart()),
              )
            }
            onBlur={(e) =>
              set(
                "enum",
                e.target.value
                  .split("\n")
                  .map((s) => s.trim())
                  .filter(Boolean),
              )
            }
          />
        </Field>
      )}
      {leafKind === "WHOLE_NUMBER" && !isGroup && (
        <div className="grid grid-cols-2 gap-3">
          <Field id="cf-min" label="Smallest value">
            <input
              id="cf-min"
              className="control"
              inputMode="numeric"
              disabled={disabled}
              value={String(value.minimum ?? "")}
              onChange={(e) => set("minimum", num(e.target.value))}
            />
          </Field>
          <Field id="cf-max" label="Largest value">
            <input
              id="cf-max"
              className="control"
              inputMode="numeric"
              disabled={disabled}
              value={String(value.maximum ?? "")}
              onChange={(e) => set("maximum", num(e.target.value))}
            />
          </Field>
        </div>
      )}
      {leafKind === "DECIMAL" &&
        !isGroup &&
        (digits ? (
          <div className="grid grid-cols-2 gap-3">
            <Field id="cf-whole" label="Whole digits">
              <input
                id="cf-whole"
                className="control"
                inputMode="numeric"
                disabled={disabled}
                value={String(digits.whole)}
                onChange={(e) =>
                  onSchema(setDecimal(schema, row.path, Number(e.target.value), digits.places))
                }
              />
            </Field>
            <Field id="cf-places" label="Decimal places">
              <input
                id="cf-places"
                className="control"
                inputMode="numeric"
                disabled={disabled}
                value={String(digits.places)}
                onChange={(e) =>
                  onSchema(setDecimal(schema, row.path, digits.whole, Number(e.target.value)))
                }
              />
            </Field>
          </div>
        ) : (
          <p className="m-0 text-body-sm text-ink-secondary">
            This field uses a number format set by the integration team. Change the type to set the
            digits here.
          </p>
        ))}
      {!isGroup && (
        <Field
          id="cf-class"
          label="Data protection label"
          hint="Decides how the value is stored, masked and shared with the assistant."
        >
          <select
            id="cf-class"
            className="control"
            disabled={disabled}
            value={cls ?? ""}
            onChange={(e) => set("x-classification", e.target.value)}
          >
            {!cls && <option value="">Choose a label</option>}
            {(["INTERNAL", "CONFIDENTIAL", "PII"] as const).map((c) => (
              <option key={c} value={c}>
                {CLASSIFICATION_LABELS[c]}
              </option>
            ))}
            {cls === "SENSITIVE_PII" && (
              <option value="SENSITIVE_PII">{CLASSIFICATION_LABELS.SENSITIVE_PII}</option>
            )}
          </select>
        </Field>
      )}
      {!isGroup && shareKey && (
        <Field
          id="cf-sharing"
          label="The most a survey may share with the assistant"
          hint={`Standard for this label: ${SHARING_LABELS[defaultSharing(cls)]!.toLowerCase()}. A survey can be stricter, never more open.`}
        >
          <select
            id="cf-sharing"
            className="control"
            disabled={disabled}
            value={limit}
            onChange={(e) => onLimit(e.target.value)}
          >
            <option value="">Standard for this label</option>
            {Object.entries(SHARING_LABELS).map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </Field>
      )}
      {!disabled && (
        <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
          <legend className="p-0 text-small font-medium text-ink-2">
            Position in {row.depth === 0 ? "the list" : "its group"}
          </legend>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              disabled={position.index <= 1}
              onClick={() => onMove(-1)}
            >
              <ArrowUp aria-hidden="true" />
              Move up
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={position.index >= position.count}
              onClick={() => onMove(1)}
            >
              <ArrowDown aria-hidden="true" />
              Move down
            </Button>
            <span className="text-body-sm text-ink-secondary">
              {position.index} of {position.count}
            </span>
          </div>
          <p className="m-0 text-small text-ink-secondary">
            Changes the order people see, including on the manual request form. Sending systems are
            not affected.
          </p>
        </fieldset>
      )}
      {!disabled && (
        <div>
          <Button type="button" variant="danger" onClick={onRemove}>
            <Trash2 aria-hidden="true" />
            Remove {isGroup ? "group" : "field"}
          </Button>
        </div>
      )}
    </div>
  );
}
