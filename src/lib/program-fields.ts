// Customer-field model for Program setup (FR-PRG-002). The structured editor works on this
// model and writes the program's field definition in the supported subset only; the backend
// remains the validator. Nothing here knows any particular program.
import type { Classification } from "@/lib/schema-form";

export type FieldKind =
  | "GROUP"
  | "REPEATING_GROUP"
  | "LIST"
  | "TEXT"
  | "CHOICE"
  | "WHOLE_NUMBER"
  | "DECIMAL"
  | "YES_NO"
  | "DATE"
  | "DATE_TIME";
export type Sharing = "IMMEDIATE" | "POST_VERIFICATION" | "BACKEND_ONLY";
// Loose node type: a draft may be incomplete, so nothing is assumed beyond "an object".
export type Node = Record<string, unknown>;
export type Row = {
  path: string[];
  depth: number;
  label: string;
  kind: FieldKind;
  required: boolean;
  classification: Classification | null;
  node: Node;
};

export const KIND_LABELS: Record<FieldKind, string> = {
  GROUP: "Group",
  REPEATING_GROUP: "Repeating group",
  LIST: "List",
  TEXT: "Text",
  CHOICE: "Choice",
  WHOLE_NUMBER: "Whole number",
  DECIMAL: "Decimal number",
  YES_NO: "Yes / No",
  DATE: "Date",
  DATE_TIME: "Date and time",
};
export const LEAF_KINDS: FieldKind[] = [
  "TEXT",
  "CHOICE",
  "WHOLE_NUMBER",
  "DECIMAL",
  "YES_NO",
  "DATE",
  "DATE_TIME",
];
const DECIMAL = /^\^\[0-9\]\{1,(\d+)\}\(\\\.\[0-9\]\{1,(\d+)\}\)\?\$$/;

const isObj = (v: unknown): v is Node => typeof v === "object" && v !== null && !Array.isArray(v);
const props = (n: Node): Record<string, Node> =>
  isObj(n.properties) ? (n.properties as Record<string, Node>) : {};
const requiredOf = (n: Node): string[] =>
  Array.isArray(n.required) ? (n.required as string[]) : [];

/** The object whose properties are the children of `node` (a group, or a repeating group's item). */
function holder(node: Node): Node | null {
  if (node.type === "object") return node;
  if (node.type === "array" && isObj(node.items) && node.items.type === "object") return node.items;
  return null;
}

/** The node that carries type, choices, limits and the data protection label of a leaf or list. */
export function valueNode(node: Node): Node {
  return node.type === "array" && isObj(node.items) ? node.items : node;
}

export function kindOf(node: Node): FieldKind {
  if (node.type === "object") return "GROUP";
  if (node.type === "array") return holder(node) ? "REPEATING_GROUP" : "LIST";
  if (node.type === "boolean") return "YES_NO";
  if (node.type === "integer") return "WHOLE_NUMBER";
  if (node["x-value-type"] === "decimal") return "DECIMAL";
  if (node.format === "date") return "DATE";
  if (node.format === "date-time") return "DATE_TIME";
  if (Array.isArray(node.enum)) return "CHOICE";
  return "TEXT";
}

export function getNode(schema: Node, path: string[]): Node | null {
  let cur: Node | null = schema;
  for (const key of path) {
    const h: Node | null = cur ? holder(cur) : null;
    cur = h ? (props(h)[key] ?? null) : null;
  }
  return cur;
}

export function rows(schema: Node): Row[] {
  const out: Row[] = [];
  const walk = (parent: Node, path: string[]) => {
    const req = new Set(requiredOf(parent));
    for (const [key, node] of Object.entries(props(parent))) {
      if (!isObj(node)) continue;
      const cls = valueNode(node)["x-classification"];
      out.push({
        path: [...path, key],
        depth: path.length,
        label: typeof node.title === "string" && node.title ? node.title : key,
        kind: kindOf(node),
        required: req.has(key),
        classification: typeof cls === "string" ? (cls as Classification) : null,
        node,
      });
      const h = holder(node);
      if (h) walk(h, [...path, key]);
    }
  };
  walk(schema, []);
  return out;
}

/** "a/b" -> label, for plain-language messages. */
export function labelMap(schema: Node): Map<string, string> {
  return new Map(rows(schema).map((r) => [r.path.join("/"), r.label]));
}

export function slug(label: string, taken: Iterable<string>): string {
  const base =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .replace(/^[^a-z]+/, "")
      .slice(0, 48) || "field";
  const used = new Set(taken);
  let key = base;
  for (let i = 2; used.has(key); i++) key = `${base}_${i}`;
  return key;
}

export function decimalPattern(whole: number, places: number): string {
  return `^[0-9]{1,${whole}}(\\.[0-9]{1,${places}})?$`;
}

export function decimalDigits(node: Node): { whole: number; places: number } | null {
  const m = typeof node.pattern === "string" ? node.pattern.match(DECIMAL) : null;
  return m ? { whole: Number(m[1]), places: Number(m[2]) } : null;
}

function leaf(kind: FieldKind, title: string, cls: unknown, description: unknown): Node {
  const base: Node = { title, "x-classification": cls ?? "CONFIDENTIAL" };
  if (typeof description === "string" && description) base.description = description;
  switch (kind) {
    case "CHOICE":
      return { type: "string", ...base, enum: ["OPTION_1", "OPTION_2"] };
    case "WHOLE_NUMBER":
      return { type: "integer", ...base };
    case "DECIMAL":
      return {
        type: "string",
        ...base,
        pattern: decimalPattern(10, 2),
        maxLength: 13,
        "x-value-type": "decimal",
      };
    case "YES_NO":
      return { type: "boolean", ...base };
    case "DATE":
      return { type: "string", ...base, format: "date" };
    case "DATE_TIME":
      return { type: "string", ...base, format: "date-time" };
    default:
      return { type: "string", ...base, maxLength: 100 };
  }
}

function emptyGroup(title: string): Node {
  return { type: "object", title, properties: {}, required: [], additionalProperties: false };
}

function create(kind: FieldKind, title: string): Node {
  if (kind === "GROUP") return emptyGroup(title);
  if (kind === "REPEATING_GROUP")
    return { type: "array", title, maxItems: 5, items: emptyGroup(title) };
  if (kind === "LIST")
    return { type: "array", title, maxItems: 5, items: leaf("TEXT", title, "CONFIDENTIAL", "") };
  return leaf(kind, title, "CONFIDENTIAL", "");
}

function edit(schema: Node, fn: (draft: Node) => void): Node {
  const draft = structuredClone(schema);
  fn(draft);
  return draft;
}

/** Add a field or group under `parentPath` ([] for the top level). Returns the new path. */
export function addField(
  schema: Node,
  parentPath: string[],
  label: string,
  kind: FieldKind,
): { schema: Node; path: string[] } {
  let path = parentPath;
  const next = edit(schema, (draft) => {
    const parent = parentPath.length ? getNode(draft, parentPath) : draft;
    const h = parent ? holder(parent) : null;
    if (!h) return;
    if (!isObj(h.properties)) h.properties = {};
    const key = slug(label, Object.keys(props(h)));
    props(h)[key] = create(kind, label);
    path = [...parentPath, key];
  });
  return { schema: next, path };
}

export function removeField(schema: Node, path: string[]): Node {
  return edit(schema, (draft) => {
    const parent = path.length > 1 ? getNode(draft, path.slice(0, -1)) : draft;
    const h = parent ? holder(parent) : null;
    const key = path[path.length - 1]!;
    if (!h) return;
    delete props(h)[key];
    if (Array.isArray(h.required)) h.required = requiredOf(h).filter((k) => k !== key);
  });
}

/**
 * Move a field or group one place up or down among its siblings. Only the order people see
 * changes: the field keeps its name, settings and group.
 */
export function moveField(schema: Node, path: string[], direction: -1 | 1): Node {
  return edit(schema, (draft) => {
    const parent = path.length > 1 ? getNode(draft, path.slice(0, -1)) : draft;
    const h = parent ? holder(parent) : null;
    if (!h) return;
    const entries = Object.entries(props(h));
    const from = entries.findIndex(([k]) => k === path[path.length - 1]);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= entries.length) return;
    [entries[from], entries[to]] = [entries[to]!, entries[from]!];
    h.properties = Object.fromEntries(entries);
  });
}

/** Where a field sits among its siblings (1-based), for labels and to disable the end moves. */
export function positionOf(schema: Node, path: string[]): { index: number; count: number } {
  const parent = path.length > 1 ? getNode(schema, path.slice(0, -1)) : schema;
  const h = parent ? holder(parent) : null;
  const keys = h ? Object.keys(props(h)) : [];
  return { index: keys.indexOf(path[path.length - 1] ?? "") + 1, count: keys.length };
}

/**
 * The order of every group as the program stores it: group -> field names, where the top level
 * is "" and the entries of a repeating group are "/name/*". The database does not keep the
 * order of fields, so the editor saves this list with the program.
 */
export function fieldOrder(schema: Node): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const walk = (node: Node, pointer: string) => {
    if (node.type === "array") {
      if (isObj(node.items)) walk(node.items, `${pointer}/*`);
      return;
    }
    if (node.type !== "object") return;
    const keys = Object.keys(props(node));
    if (keys.length > 1) out[pointer] = keys;
    for (const key of keys) walk(props(node)[key]!, `${pointer}/${key}`);
  };
  walk(schema, "");
  return out;
}

/**
 * Give a field the key that matches its label. Used only for fields added in the current
 * editing session: once saved, a key is what sending systems send and never changes silently.
 */
export function rekey(
  schema: Node,
  path: string[],
  label: string,
): { schema: Node; path: string[] } {
  let next = path;
  const out = edit(schema, (draft) => {
    const parent = path.length > 1 ? getNode(draft, path.slice(0, -1)) : draft;
    const h = parent ? holder(parent) : null;
    const old = path[path.length - 1]!;
    if (!h || !(old in props(h))) return;
    const key = slug(
      label,
      Object.keys(props(h)).filter((k) => k !== old),
    );
    if (key === old) return;
    h.properties = Object.fromEntries(
      Object.entries(props(h)).map(([k, v]) => [k === old ? key : k, v]),
    );
    if (Array.isArray(h.required)) h.required = requiredOf(h).map((k) => (k === old ? key : k));
    next = [...path.slice(0, -1), key];
  });
  return { schema: out, path: next };
}

export function setRequired(schema: Node, path: string[], required: boolean): Node {
  return edit(schema, (draft) => {
    const parent = path.length > 1 ? getNode(draft, path.slice(0, -1)) : draft;
    const h = parent ? holder(parent) : null;
    const key = path[path.length - 1]!;
    if (!h) return;
    const list = requiredOf(h).filter((k) => k !== key);
    h.required = required ? [...list, key] : list;
  });
}

/** Change one attribute; `undefined` removes it. Value attributes of a list go to its items. */
export function setAttribute(schema: Node, path: string[], name: string, value: unknown): Node {
  const onContainer = name === "title" || name === "maxItems" || name === "description";
  return edit(schema, (draft) => {
    const node = getNode(draft, path);
    if (!node) return;
    const target = onContainer ? node : valueNode(node);
    if (value === undefined || value === "") delete target[name];
    else target[name] = value;
    if (name === "title" && node.type === "array" && isObj(node.items)) node.items.title = value;
  });
}

/** Change a leaf's type, keeping its label, description and data protection label. */
export function setKind(schema: Node, path: string[], kind: FieldKind): Node {
  return edit(schema, (draft) => {
    const node = getNode(draft, path);
    if (!node) return;
    const current = valueNode(node);
    const fresh = leaf(
      kind,
      String(current.title ?? ""),
      current["x-classification"],
      current.description,
    );
    if (node.type === "array") node.items = fresh;
    else {
      for (const k of Object.keys(node)) delete node[k];
      Object.assign(node, fresh);
    }
  });
}

export function setDecimal(schema: Node, path: string[], whole: number, places: number): Node {
  const w = Math.min(Math.max(Math.trunc(whole) || 1, 1), 15);
  const p = Math.min(Math.max(Math.trunc(places) || 1, 1), 6);
  const a = setAttribute(schema, path, "pattern", decimalPattern(w, p));
  return setAttribute(a, path, "maxLength", w + p + 1);
}

/** Key of the program's sharing limit for a field, or null where limits do not apply (lists). */
export function sharingKey(schema: Node, path: string[]): string | null {
  for (let i = 1; i <= path.length; i++) {
    const node = getNode(schema, path.slice(0, i));
    if (!node || node.type === "array") return null;
  }
  return path.length >= 1 && path.length <= 4 ? `input:/${path.join("/")}` : null;
}

export function defaultSharing(cls: Classification | null): Sharing {
  if (cls === "INTERNAL") return "IMMEDIATE";
  return cls === "SENSITIVE_PII" ? "BACKEND_ONLY" : "POST_VERIFICATION";
}

/** Drop limits of fields that no longer exist, so a removed field leaves no stale setting. */
export function pruneLimits(schema: Node, limits: Record<string, string>): Record<string, string> {
  const keep = new Set(rows(schema).map((r) => sharingKey(schema, r.path)));
  return Object.fromEntries(Object.entries(limits).filter(([k]) => keep.has(k)));
}
