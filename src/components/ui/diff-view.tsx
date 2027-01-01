import { Tag } from "@/components/ui/status";
import { cn } from "@/lib/cn";
import { fieldWords } from "@/lib/findings";

export type DiffEntry = {
  document: string;
  pointer: string;
  change: "ADDED" | "REMOVED" | "CHANGED";
  label: string | null;
  before?: unknown;
  after?: unknown;
};

const CHANGE_LABEL = { ADDED: "Added", REMOVED: "Removed", CHANGED: "Changed" } as const;
const CHANGE_STYLE = {
  ADDED: "border-success-line bg-success-soft text-success",
  REMOVED: "border-danger-line bg-danger-soft text-danger-deep",
  CHANGED: "border-attention-line bg-attention-soft text-attention",
} as const;
const AREA: Record<string, string> = {
  input_schema: "Customer fields",
  program_document: "Program details",
  rule_document: "Survey selection",
  test_scenarios: "Survey selection checks",
  definition_document: "Survey",
};
const ATTRIBUTE: Record<string, string> = {
  title: "label",
  description: "description",
  enum: "choices",
  maxLength: "longest text",
  minLength: "shortest text",
  minimum: "smallest value",
  maximum: "largest value",
  required: "required fields",
  "x-classification": "data protection label",
  "x-value-type": "number format",
  pattern: "allowed format",
  format: "date format",
  maxItems: "most entries",
  minItems: "fewest entries",
  owner_unit: "owning unit",
  context_notes: "notes for authors",
  tags: "tags",
  verification_required: "customer verification required",
  field_sharing_limits: "sharing limits",
  allowed_survey_codes: "surveys this program may use",
  default_survey_code: "default survey",
};

const STUDIO_WORDS: Record<string, string> = {
  sections: "",
  inline: "",
  steps: "",
  en: "",
  module: "library module",
  version_no: "version",
  content_hash: "content of the pinned version",
  prompt: "wording",
  routes: "what happens next",
  applicable_if: "when to ask",
  options: "answer options",
  required: "mandatory",
  on_decline: "if the customer declines",
  expected: "answer on file",
  rubric: "things to listen for",
  profile: "conversation style",
  overrides: "wording for this survey",
  evaluation: "evaluation guidance",
  outcome_definitions: "what each result means",
  indicator_tags: "indicators",
  variable_exposure: "sharing of customer fields",
  metadata: "survey details",
  gate: "verification rule",
  clarification: "clarification",
  agent_instructions: "assistant instructions",
  examples: "conversation examples",
  opening: "opening",
  disclosures: "disclosures",
  conclusion: "closing",
  handlers: "situations",
  inactivity: "no-response steps",
  limits: "call length",
  persona: "who is calling",
  response_handling: "unclear answers",
  system_instructions: "standing instructions",
  identity_verification: "customer verification",
};

/** A location inside a survey, module or style, in the words the editor uses. */
function studioWhere(e: DiffEntry): string {
  const parts = e.pointer
    .split("/")
    .filter(Boolean)
    .map((p) => p.replace(/~1/g, "/").replace(/~0/g, "~"));
  const out: string[] = [];
  parts.forEach((p, i) => {
    const known = STUDIO_WORDS[p];
    if (known !== undefined) {
      if (known) out.push(known);
    } else if (p.startsWith("input:")) out.push("a customer field");
    else if (parts[i - 1] === "sections") out.push(`section “${words(p)}”`);
    else if (parts[i - 1] === "steps")
      out.push(`question “${e.label && i === parts.length - 1 ? e.label : words(p)}”`);
    else out.push(words(p));
  });
  if (out.length === 0) return parts[0] === "sections" ? "Sections" : "Content";
  return sentenceCase(out.join(" › "));
}

const ORDER = "/field_order";
const words = (name: string) => name.replace(/_/g, " ");
const sentenceCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function where(e: DiffEntry): string {
  const area = AREA[e.document] ?? "Configuration";
  if (e.document === "definition_document") return studioWhere(e);
  if (e.document === "program_document" && e.pointer.startsWith(ORDER)) {
    // The group is the rest of the pointer: "" is the top level, "/a/*" the entries of a.
    const group = e.pointer
      .slice(ORDER.length + 1)
      .replace(/~1/g, "/")
      .split("/")
      .filter((p) => p && p !== "*")
      .map(words)
      .join(" › ");
    return ["Customer fields", group, "order of fields"].filter(Boolean).join(" › ");
  }
  const last = e.pointer.split("/").pop() ?? "";
  const attribute = ATTRIBUTE[last];
  let field = fieldWords(e.pointer);
  // A whole field was added or removed: name it by its label, not by its internal name.
  if (e.label && !attribute) {
    const parts = field ? field.split(" › ") : [];
    field = [...parts.slice(0, -1), e.label].join(" › ");
  }
  return [area, field, attribute].filter(Boolean).join(" › ");
}

/** A value in words: never a raw document dump. */
export function plainValue(v: unknown): string {
  if (v === undefined || v === null) return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (Array.isArray(v)) return v.length === 0 ? "None" : v.map(plainValue).join(", ");
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if (typeof o.title === "string") return o.title;
    // A section of a survey: its name; a pin: the item and its version.
    if (typeof o.alias === "string") return sentenceCase(words(o.alias));
    if (typeof o.version_no === "number") return `version ${o.version_no}`;
    const n = Object.keys(o).length;
    return n === 0 ? "None" : `${n} ${n === 1 ? "setting" : "settings"}`;
  }
  return "—";
}

/** An order of fields reads as a sequence, in words. */
function shown(e: DiffEntry, v: unknown): string {
  if (e.pointer.startsWith(ORDER) && Array.isArray(v))
    return v.map((n) => words(String(n))).join(" → ");
  return plainValue(v);
}

/**
 * Version differences (design-system §4.1 `ui/diff-view`): added, changed and removed entries
 * with before and after. The change is stated in text, never by colour alone.
 */
export function DiffView({
  entries,
  summary,
  beforeLabel,
  afterLabel,
  truncated = false,
}: {
  entries: DiffEntry[];
  summary: { added: number; changed: number; removed: number };
  beforeLabel: string;
  afterLabel: string;
  truncated?: boolean;
}) {
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 flex flex-wrap gap-1.5" aria-label="Summary of changes">
        <Tag>{summary.added} added</Tag>
        <Tag>{summary.changed} changed</Tag>
        <Tag>{summary.removed} removed</Tag>
      </p>
      {entries.length === 0 ? (
        <p className="m-0 text-body-sm text-ink-secondary">
          There are no differences between these versions.
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {entries.map((e) => (
            <li key={`${e.document}${e.pointer}`} className="flex flex-col gap-1.5">
              <p className="m-0 flex flex-wrap items-center gap-2 text-body-sm font-semibold">
                <span
                  className={cn(
                    "rounded-control border px-1.5 py-px text-label font-semibold",
                    CHANGE_STYLE[e.change],
                  )}
                >
                  {CHANGE_LABEL[e.change]}
                </span>
                {where(e)}
              </p>
              <dl className="m-0 grid grid-cols-1 overflow-hidden rounded-inner border border-line text-body-sm sm:grid-cols-2">
                <div className="flex flex-col gap-0.5 border-b border-line-soft px-3 py-2 sm:border-b-0 sm:border-r">
                  <dt className="text-label font-semibold uppercase tracking-chip text-ink-muted">
                    {beforeLabel}
                  </dt>
                  <dd className="m-0 break-words">{shown(e, e.before)}</dd>
                </div>
                <div className="flex flex-col gap-0.5 px-3 py-2">
                  <dt className="text-label font-semibold uppercase tracking-chip text-ink-muted">
                    {afterLabel}
                  </dt>
                  <dd className="m-0 break-words">{shown(e, e.after)}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>
      )}
      {truncated && (
        <p className="m-0 text-body-sm text-ink-secondary">
          Only the first changes are shown. The full comparison is part of the release evidence.
        </p>
      )}
    </div>
  );
}
