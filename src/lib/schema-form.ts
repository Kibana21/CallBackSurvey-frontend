// Schema-driven form support for the CP-02 program-input subset (ADR-017;
// 04-contracts/program-schemas/program-input.meta.schema.json). This is not a general form
// builder: it handles exactly the subset the backend accepts. The backend remains the validator.

export type Classification = "INTERNAL" | "CONFIDENTIAL" | "PII" | "SENSITIVE_PII";

type Base = { title: string; description?: string };
export type StringNode = Base & {
  type: "string";
  "x-classification": Classification;
  enum?: string[];
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  format?: "date" | "date-time";
};
export type IntegerNode = Base & {
  type: "integer";
  "x-classification": Classification;
  minimum?: number;
  maximum?: number;
  enum?: number[];
};
export type BooleanNode = Base & { type: "boolean"; "x-classification": Classification };
export type ScalarNode = StringNode | IntegerNode | BooleanNode;
export type ObjectNode = Base & {
  type: "object";
  properties: Record<string, SchemaNode>;
  required?: string[];
};
export type ArrayNode = Base & {
  type: "array";
  items: ScalarNode | ObjectNode;
  minItems?: number;
  maxItems: number;
  uniqueItems?: boolean;
};
export type SchemaNode = ScalarNode | ObjectNode | ArrayNode;

export type JsonValue = string | number | boolean | null | JsonValue[] | { [k: string]: JsonValue };
export type FormValue = Record<string, JsonValue>;

export function isScalar(node: SchemaNode): node is ScalarNode {
  return node.type === "string" || node.type === "integer" || node.type === "boolean";
}

/** DOM id for a JSON Pointer (stable, valid id characters only). */
export function fieldId(pointer: string): string {
  return "f" + pointer.replace(/[^A-Za-z0-9]/g, "-");
}

function emptyValue(node: SchemaNode, required = true): JsonValue {
  if (node.type === "object") {
    const out: FormValue = {};
    for (const [k, child] of Object.entries(node.properties))
      out[k] = emptyValue(child, (node.required ?? []).includes(k));
    return out;
  }
  if (node.type === "array") {
    return Array.from({ length: node.minItems ?? 0 }, () => emptyValue(node.items));
  }
  // A required Yes/No starts as No (a tick box). An optional one starts as "not provided":
  // a missing answer is not the answer No.
  if (node.type === "boolean") return required ? false : null;
  return "";
}

export function initialValue(schema: ObjectNode): FormValue {
  return emptyValue(schema) as FormValue;
}

/** Immutable update at a path of keys/indexes. */
export function setAt(root: JsonValue, path: (string | number)[], value: JsonValue): JsonValue {
  if (path.length === 0) return value;
  const [head, ...rest] = path;
  if (Array.isArray(root)) {
    const copy = [...root];
    copy[head as number] = setAt(copy[head as number] ?? null, rest, value);
    return copy;
  }
  const obj = (root ?? {}) as Record<string, JsonValue>;
  return { ...obj, [head as string]: setAt(obj[head as string] ?? null, rest, value) };
}

function convertDateTime(local: string): string {
  // <input type="datetime-local"> has no zone: interpret as the user's local time, send UTC.
  const d = new Date(local);
  return Number.isNaN(d.getTime()) ? local : d.toISOString().replace(".000Z", "Z");
}

/**
 * Build the submitted document: empty optional leaves are omitted, integers parsed, date-time
 * converted to RFC 3339 UTC. Decimal strings are sent verbatim (never parsed to numbers).
 * Returns undefined for an empty optional subtree so that it is omitted.
 */
export function toDocument(
  node: SchemaNode,
  value: JsonValue,
  required: boolean,
): JsonValue | undefined {
  if (node.type === "object") {
    const src = (value ?? {}) as Record<string, JsonValue>;
    const out: FormValue = {};
    for (const [k, child] of Object.entries(node.properties)) {
      const v = toDocument(child, src[k] ?? null, (node.required ?? []).includes(k));
      if (v !== undefined) out[k] = v;
    }
    return Object.keys(out).length === 0 && !required ? undefined : out;
  }
  if (node.type === "array") {
    const items = Array.isArray(value) ? value : [];
    const out = items
      .map((item) => toDocument(node.items, item, true))
      .filter((v): v is JsonValue => v !== undefined);
    return out.length === 0 && !required ? undefined : out;
  }
  if (node.type === "boolean") {
    // An optional Yes/No that was not answered is left out; it is never sent as No.
    if (value === null || value === undefined || value === "") return required ? false : undefined;
    return value === true;
  }
  if (value === "" || value === null || value === undefined) return required ? "" : undefined;
  if (node.type === "integer") {
    const n = Number(value);
    return Number.isInteger(n) ? n : String(value);
  }
  if (node.format === "date-time") return convertDateTime(String(value));
  return String(value);
}

export type FieldErrors = Record<string, string>;

/** Client-side guidance only (mirrors the subset); the backend re-validates everything. */
export function validateDocument(
  node: SchemaNode,
  value: JsonValue | undefined,
  pointer = "",
  required = true,
  errors: FieldErrors = {},
): FieldErrors {
  if (value === undefined || value === "" || value === null) {
    if (required && isScalar(node) && node.type !== "boolean") errors[pointer] = "Required.";
    if (required && node.type === "array" && (node.minItems ?? 0) > 0)
      errors[pointer] = "Add at least one entry.";
    return errors;
  }
  if (node.type === "object") {
    const obj = value as Record<string, JsonValue>;
    for (const [k, child] of Object.entries(node.properties)) {
      validateDocument(child, obj[k], `${pointer}/${k}`, (node.required ?? []).includes(k), errors);
    }
    return errors;
  }
  if (node.type === "array") {
    const items = value as JsonValue[];
    if (items.length > node.maxItems) errors[pointer] = `At most ${node.maxItems} entries.`;
    if ((node.minItems ?? 0) > items.length) errors[pointer] = `At least ${node.minItems} entries.`;
    if (node.uniqueItems && new Set(items.map((i) => JSON.stringify(i))).size !== items.length)
      errors[pointer] = "Entries must be unique.";
    items.forEach((item, i) => validateDocument(node.items, item, `${pointer}/${i}`, true, errors));
    return errors;
  }
  if (node.type === "integer") {
    if (typeof value !== "number" || !Number.isInteger(value))
      errors[pointer] = "Enter a whole number.";
    else if (node.minimum !== undefined && value < node.minimum)
      errors[pointer] = `Minimum ${node.minimum}.`;
    else if (node.maximum !== undefined && value > node.maximum)
      errors[pointer] = `Maximum ${node.maximum}.`;
    return errors;
  }
  if (node.type === "string") {
    const s = String(value);
    if (node.enum && !node.enum.includes(s)) errors[pointer] = "Choose one of the options.";
    else if (node.minLength !== undefined && s.length < node.minLength)
      errors[pointer] = "Too short.";
    else if (node.maxLength !== undefined && s.length > node.maxLength)
      errors[pointer] = `At most ${node.maxLength} characters.`;
    else if (node.pattern && !new RegExp(node.pattern, "u").test(s))
      errors[pointer] = "The format is not valid.";
  }
  return errors;
}

/** Map backend 422 pointers (`/variables/...`) to form pointers. */
export function serverErrors(errors: { pointer: string; code: string }[] | undefined): FieldErrors {
  const out: FieldErrors = {};
  for (const e of errors ?? []) {
    const p = e.pointer.startsWith("/variables") ? e.pointer.slice("/variables".length) : e.pointer;
    out[p] = `Rejected by the service (${e.code.replace(/_/g, " ")}).`;
  }
  return out;
}
