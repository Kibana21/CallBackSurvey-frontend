// A synthetic customer record as a form edits it: values are read and written by the field's
// reference, and a value that is cleared is left out, which is how "not provided" is expressed.
export type Doc = Record<string, unknown>;
const isObj = (v: unknown): v is Doc => typeof v === "object" && v !== null && !Array.isArray(v);

export function getAt(obj: Doc, fact: string): unknown {
  let cur: unknown = obj;
  for (const part of fact.replace(/^input:\//, "").split("/"))
    cur = isObj(cur) ? cur[part] : undefined;
  return cur;
}

export function setAt(obj: Doc, fact: string, value: unknown): Doc {
  const parts = fact.replace(/^input:\//, "").split("/");
  const out = structuredClone(obj);
  let cur: Doc = out;
  parts.slice(0, -1).forEach((p) => {
    if (!isObj(cur[p])) cur[p] = {};
    cur = cur[p] as Doc;
  });
  const last = parts[parts.length - 1]!;
  if (value === undefined || value === "") delete cur[last];
  else cur[last] = value;
  return out;
}
