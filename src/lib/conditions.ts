// Conditions in business language (configuration-authoring.md §11.1 rule 6). Authors pick a
// customer field or an earlier answer by its label, a comparison in words and a value from the
// allowed values; the sentence is written for them. Nothing here knows any particular program.
import { CLASSIFICATION_LABELS } from "@/lib/labels";

export type Condition = Record<string, unknown>;
export type FieldKind =
  | "enum"
  | "string"
  | "integer"
  | "decimal"
  | "boolean"
  | "date"
  | "date-time"
  | "array"
  | "object_array";
export type FieldInfo = {
  fact: string;
  label: string;
  group: string;
  kind: FieldKind;
  options: { value: string; label: string }[];
  optional: boolean;
  classification: string | null;
  /** Repeating groups only: the group as the program defines it, for the shared entry form. */
  definition?: unknown;
};
type Node = Record<string, unknown>;

const isObj = (v: unknown): v is Node => typeof v === "object" && v !== null && !Array.isArray(v);
const words = (key: string) => {
  const s = key.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const titleOf = (n: Node, key: string) =>
  typeof n.title === "string" && n.title ? n.title : words(key);

function leafKind(n: Node): FieldKind | null {
  if (n.type === "boolean") return "boolean";
  if (n.type === "integer") return "integer";
  if (n.type !== "string") return null;
  if (n["x-value-type"] === "decimal") return "decimal";
  if (n.format === "date" || n.format === "date-time") return n.format;
  return Array.isArray(n.enum) ? "enum" : "string";
}

/** Customer fields of a program, by label, grouped as the program defines them. */
export function customerFields(schema: unknown): FieldInfo[] {
  const out: FieldInfo[] = [];
  const walk = (node: unknown, pointer: string, group: string, required: boolean) => {
    if (!isObj(node) || !isObj(node.properties)) return;
    const req = new Set(Array.isArray(node.required) ? (node.required as string[]) : []);
    for (const [key, child] of Object.entries(node.properties as Record<string, Node>)) {
      if (!isObj(child)) continue;
      const at = `${pointer}/${key}`;
      const label = titleOf(child, key);
      const optional = !(required && req.has(key));
      if (child.type === "object") {
        walk(child, at, group ? `${group} › ${label}` : label, !optional);
      } else if (child.type === "array" && isObj(child.items)) {
        const item = child.items;
        const kind = item.type === "object" ? "object_array" : "array";
        const values = Array.isArray(item.enum) ? (item.enum as string[]) : [];
        out.push({
          fact: `input:${at}`,
          label,
          group: group || "General",
          kind,
          options: values.map((v) => ({ value: v, label: words(v.toLowerCase()) })),
          optional,
          classification:
            typeof item["x-classification"] === "string" ? item["x-classification"] : null,
          ...(kind === "object_array" ? { definition: child } : {}),
        });
      } else {
        const kind = leafKind(child);
        if (!kind) continue;
        const values = Array.isArray(child.enum) ? (child.enum as string[]) : [];
        out.push({
          fact: `input:${at}`,
          label,
          group: group || "General",
          kind,
          options: values.map((v) => ({ value: v, label: v })),
          optional,
          classification:
            typeof child["x-classification"] === "string" ? child["x-classification"] : null,
        });
      }
    }
  };
  walk(schema, "", "", true);
  return out;
}

/** Calculated fields of a program (they always have a value). */
export function calculatedFields(programDocument: unknown): FieldInfo[] {
  const list = isObj(programDocument) ? programDocument.derived_facts : null;
  return (Array.isArray(list) ? list : []).filter(isObj).map((d) => ({
    fact: `derived:${String(d.name)}`,
    label: titleOf(d, String(d.name)),
    group: "Calculated fields",
    kind: "enum" as const,
    options: (Array.isArray(d.values) ? (d.values as string[]) : []).map((v) => ({
      value: v,
      label: words(v.toLowerCase()),
    })),
    optional: false,
    classification: typeof d["x-classification"] === "string" ? d["x-classification"] : null,
  }));
}

export type Operator = { op: string; label: string; value: "none" | "one" | "many" | "number" };
const PRESENT: Operator[] = [
  { op: "is_present", label: "has a value", value: "none" },
  { op: "is_absent", label: "has no value", value: "none" },
];

/** Comparisons offered for a field, in words. */
export function operatorsFor(field: FieldInfo): Operator[] {
  const base: Operator[] = (() => {
    switch (field.kind) {
      case "boolean":
        return [
          { op: "is_true", label: "is Yes", value: "none" },
          { op: "is_false", label: "is No", value: "none" },
        ];
      case "enum":
        return [
          { op: "eq", label: "is", value: "one" },
          { op: "ne", label: "is not", value: "one" },
          { op: "in", label: "is one of", value: "many" },
          { op: "not_in", label: "is none of", value: "many" },
        ];
      case "string":
        return [
          { op: "eq", label: "is exactly", value: "one" },
          { op: "ne", label: "is not", value: "one" },
        ];
      case "integer":
      case "decimal":
        return [
          { op: "eq", label: "is", value: "number" },
          { op: "gte", label: "is at least", value: "number" },
          { op: "lte", label: "is at most", value: "number" },
          { op: "gt", label: "is more than", value: "number" },
          { op: "lt", label: "is less than", value: "number" },
        ];
      case "date":
      case "date-time":
        return [
          { op: "before", label: "is before", value: "one" },
          { op: "after", label: "is after", value: "one" },
          { op: "on_or_before", label: "is on or before", value: "one" },
          { op: "on_or_after", label: "is on or after", value: "one" },
        ];
      case "array":
        return [
          { op: "contains", label: "includes", value: "one" },
          { op: "contains_any", label: "includes any of", value: "many" },
          { op: "is_empty", label: "is empty", value: "none" },
        ];
      default:
        return [
          { op: "is_empty", label: "has no entries", value: "none" },
          { op: "count_gte", label: "has at least this many entries", value: "number" },
        ];
    }
  })();
  return field.optional ? [...base, ...PRESENT] : base;
}

type LeafNode = Node & { fact: string };
const isLeaf = (c: unknown): c is LeafNode => isObj(c) && typeof c.fact === "string";
export const isAlways = (c: unknown) => !isObj(c) || c.always === true;

function valueWords(field: FieldInfo | undefined, value: unknown): string {
  const one = (v: unknown) => field?.options.find((o) => o.value === v)?.label ?? String(v);
  if (Array.isArray(value)) {
    const parts = value.map(one);
    return parts.length <= 1
      ? (parts[0] ?? "")
      : `${parts.slice(0, -1).join(", ")} or ${parts[parts.length - 1]}`;
  }
  return one(value);
}

/** One comparison as words: "Product type is ILP or PAR". */
export function leafSentence(leaf: Node, fields: FieldInfo[]): string {
  const field = fields.find((f) => f.fact === leaf.fact);
  const label = field?.label ?? "a field that is no longer available";
  const op = String(leaf.op);
  if ((op === "any_item" || op === "all_items") && isObj(leaf.where)) {
    // A comparison on the entries of a list: "at least one of Riders has Sum assured at least …".
    const inner = isLeaf(leaf.where) ? leaf.where : null;
    const part = inner
      ? `${words(inner.fact.replace(/^item:/, "")).toLowerCase()} ${
          (
            {
              eq: "equal to",
              ne: "other than",
              gte: "of at least",
              lte: "of at most",
              gt: "above",
              lt: "below",
              is_true: "set to Yes",
              is_false: "set to No",
            } as Record<string, string>
          )[String(inner.op)] ?? "matching"
        }${inner.value === undefined ? "" : ` ${String(inner.value)}`}`
      : "entries that meet several conditions";
    return `${op === "any_item" ? "at least one of" : "every one of"} ${label} has ${part}`;
  }
  const known = field ? operatorsFor(field).find((o) => o.op === op) : undefined;
  const phrase =
    known?.label ??
    (
      {
        is_true: "is Yes",
        is_false: "is No",
        is_present: "has a value",
        is_absent: "has no value",
        eq: "is",
        ne: "is not",
        in: "is one of",
        not_in: "is none of",
        between: "is between",
      } as Record<string, string>
    )[op] ??
    "matches";
  if (leaf.value === undefined) return `${label} ${phrase}`;
  const value = valueWords(field, leaf.value);
  return `${label} ${phrase === "is one of" && !Array.isArray(leaf.value) ? "is" : phrase} ${value}`;
}

/** A whole condition as a sentence: "Sales channel is NFTF and Product type is ILP or PAR". */
export function sentence(condition: unknown, fields: FieldInfo[]): string {
  if (isAlways(condition)) return "always";
  const c = condition as Node;
  if (isLeaf(c)) return leafSentence(c, fields);
  const join = (items: unknown[], word: string, nested: boolean) => {
    const parts = items.map((i) => {
      const s = sentence(i, fields);
      return isLeaf(i) || !nested ? s : `(${s})`;
    });
    return parts.join(` ${word} `);
  };
  if (Array.isArray(c.all)) return join(c.all, "and", true);
  if (Array.isArray(c.any)) return join(c.any, "or", true);
  if ("not" in c) return `not (${sentence(c.not, fields)})`;
  return "a condition";
}

// --- the builder's model: one list joined by "all" or "any", with optional "any of" groups ---

export type Row = { fact: string; op: string; value?: unknown };
export type Group = { join: "all" | "any"; rows: Row[]; groups: Row[][] };

const toRow = (c: Node): Row => ({
  fact: String(c.fact),
  op: String(c.op),
  ...(c.value !== undefined ? { value: c.value } : {}),
});

/** The builder's view of a stored condition; null when it uses forms the builder does not
 * offer (it is then shown as a sentence and left unchanged). */
export function toGroup(condition: unknown): Group | null {
  if (isAlways(condition)) return { join: "all", rows: [], groups: [] };
  const c = condition as Node;
  if (isLeaf(c)) return "where" in c ? null : { join: "all", rows: [toRow(c)], groups: [] };
  const join = Array.isArray(c.all) ? "all" : Array.isArray(c.any) ? "any" : null;
  if (!join) return null;
  const rows: Row[] = [];
  const groups: Row[][] = [];
  for (const item of c[join] as unknown[]) {
    if (isLeaf(item) && !("where" in item)) rows.push(toRow(item));
    else if (
      join === "all" &&
      isObj(item) &&
      Array.isArray(item.any) &&
      item.any.every((x) => isLeaf(x) && !("where" in x))
    )
      groups.push((item.any as Node[]).map(toRow));
    else return null;
  }
  return { join, rows, groups };
}

/** A row is complete when it has a field, a comparison and, where needed, a value. */
export function complete(row: Row, fields: FieldInfo[]): boolean {
  const field = fields.find((f) => f.fact === row.fact);
  const op = field ? operatorsFor(field).find((o) => o.op === row.op) : undefined;
  if (!field || !op) return false;
  if (op.value === "none") return true;
  if (op.value === "many") return Array.isArray(row.value) && row.value.length > 0;
  return row.value !== undefined && row.value !== "";
}

const fromRow = (r: Row): Node =>
  r.value === undefined ? { fact: r.fact, op: r.op } : { fact: r.fact, op: r.op, value: r.value };

export function fromGroup(group: Group): Condition | undefined {
  const items: Node[] = [
    ...group.rows.map(fromRow),
    ...group.groups.filter((g) => g.length > 0).map((g) => ({ any: g.map(fromRow) })),
  ];
  if (items.length === 0) return undefined;
  if (items.length === 1 && group.groups.length === 0) return items[0];
  return { [group.join]: items };
}

/** The field a new condition starts with: one with a short list of values, else a Yes / No
 * field, else the first. The author changes it in one step; nothing odd is preselected. */
export function suggestedField(fields: FieldInfo[]): FieldInfo | undefined {
  return (
    fields.find((f) => f.kind === "enum" && f.options.length > 0) ??
    fields.find((f) => f.kind === "boolean") ??
    fields.find((f) => f.kind !== "object_array" && f.kind !== "array") ??
    fields[0]
  );
}

/** A starting row for a field: its first comparison, with a value where one is obvious. */
export function defaultRow(field: FieldInfo): Row {
  const op = operatorsFor(field)[0]!;
  if (op.value === "none") return { fact: field.fact, op: op.op };
  if (op.value === "number") return { fact: field.fact, op: op.op };
  const first = field.options[0]?.value;
  return first === undefined
    ? { fact: field.fact, op: op.op }
    : { fact: field.fact, op: op.op, value: op.value === "many" ? [first] : first };
}

/** Numbers are whole for whole-number fields and exact decimal text for decimal fields. */
export function numberValue(field: FieldInfo, text: string): unknown {
  const t = text.trim();
  if (t === "") return undefined;
  if (field.kind === "decimal") return /^-?\d+(\.\d+)?$/.test(t) ? t : undefined;
  return /^-?\d+$/.test(t) ? Number(t) : undefined;
}

export function fieldGroups(fields: FieldInfo[]): [string, FieldInfo[]][] {
  const out = new Map<string, FieldInfo[]>();
  for (const f of fields) out.set(f.group, [...(out.get(f.group) ?? []), f]);
  return [...out.entries()];
}

export function protectionLabel(field: FieldInfo): string {
  return (field.classification && CLASSIFICATION_LABELS[field.classification]) || "Not set";
}
