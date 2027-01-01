// Survey selection in business language (configuration-authoring.md §6.3, §11). The stored rule
// document is never shown: authors see numbered rules as sentences, an "Otherwise" choice and
// test examples. The order on screen is the order the rules are checked in.
import { sentence, type FieldInfo } from "@/lib/conditions";
import type { Finding } from "@/lib/findings";
import { pendingReasonLabel } from "@/lib/labels";

export type Rule = {
  rule_id: string;
  name: string;
  description?: string;
  priority: number;
  enabled: boolean;
  when: unknown;
  then: { survey_code: string };
  on_unknown: "BLOCK" | "SKIP";
};
export type RuleDocument = {
  allowed_survey_codes: string[];
  explicit_request: "ALLOW_LISTED" | "DISABLED";
  rules: Rule[];
  default: { action: "ASSIGN"; survey_code: string } | { action: "PENDING" };
};
/** What a test example should give. It is the author's own statement: the service never
 * rewrites it. `rule_id` is left out unless the author says which rule must decide. */
export type Expected = {
  outcome: "ASSIGNED" | "PENDING" | "REQUEST_REJECTED";
  survey_code: string | null;
  pending_reason: string | null;
  rule_id?: string | null;
};
export type SurveyStatus = "AVAILABLE" | "NOT_LIVE" | "PLACEHOLDER" | "ON_HOLD" | "INCOMPATIBLE";
export type Scenario = {
  scenario_id: string;
  name: string;
  variables: Record<string, unknown>;
  requested_survey_code: string | null;
  expected: Expected;
};
export type ScenarioResult = {
  scenario_id: string;
  name: string;
  passed: boolean;
  expected: Expected;
  actual: Expected;
  matched_rule_id: string | null;
  /** What the rules select, before asking whether that survey can be used now. */
  logical?: Expected | null;
  /** Whether the selected survey can be given to a case now. */
  survey_status?: SurveyStatus | null;
};
export type SurveyChoice = {
  code: string;
  title: string;
  live: boolean;
  /** As the service reports it for this program; absent when only the name is known. */
  status?: SurveyStatus;
  /** False for a live survey that needs customer fields this program does not have. */
  fits?: boolean;
};

const STATUS_NOTE: Record<SurveyStatus, string> = {
  AVAILABLE: "",
  NOT_LIVE: "not live yet",
  PLACEHOLDER: "no questions yet",
  ON_HOLD: "on hold",
  INCOMPATIBLE: "does not fit this program",
};

/** "" for a survey that can be used now, otherwise why not, in a few words. */
export function surveyStatusNote(s: SurveyChoice | SurveyStatus | null | undefined): string {
  if (!s) return "";
  if (typeof s === "string") return STATUS_NOTE[s] ?? "";
  if (s.status) return STATUS_NOTE[s.status] ?? "";
  return s.live ? "" : STATUS_NOTE.NOT_LIVE;
}

/**
 * Surveys offered when choosing what a rule (or "Otherwise") selects: those that fit this
 * program and are live or on hold, plus any the program already lists (a survey that is not
 * live yet is listed on purpose, under "More options"). A survey that does not fit is never
 * offered; if an existing rule already selects one it stays visible with its status, so that
 * nothing is removed silently. The service checks every choice again.
 */
export function offeredSurveys(
  surveys: SurveyChoice[],
  permitted: string[],
  current?: string,
): SurveyChoice[] {
  return surveys.filter(
    (s) =>
      s.code === current ||
      (s.fits !== false &&
        (permitted.includes(s.code) ||
          s.status === "AVAILABLE" ||
          s.status === "ON_HOLD" ||
          (s.status === undefined && s.live))),
  );
}

/** Surveys a program may add to its list: everything that fits and has (or will have)
 * questions, whether live yet or not. */
export function listableSurveys(surveys: SurveyChoice[], permitted: string[]): SurveyChoice[] {
  // A placeholder has no questions: these rules can never assign it, so it is not offered.
  return surveys.filter(
    (s) => permitted.includes(s.code) || (s.fits !== false && s.status !== "PLACEHOLDER"),
  );
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Any stored rule document in the form the editor works on. An older document (a list of
 * surveys and a default) becomes the same thing with no rules; nothing else changes. */
export function toEditable(raw: unknown): RuleDocument {
  const doc = isObj(raw) ? raw : {};
  const allowed = Array.isArray(doc.allowed_survey_codes)
    ? (doc.allowed_survey_codes as unknown[]).map(String)
    : [];
  if ("rules" in doc || "default" in doc || "explicit_request" in doc) {
    const rules = (Array.isArray(doc.rules) ? doc.rules : []).filter(isObj) as unknown as Rule[];
    const fallback = isObj(doc.default) ? doc.default : { action: "PENDING" };
    return {
      allowed_survey_codes: allowed,
      explicit_request: doc.explicit_request === "ALLOW_LISTED" ? "ALLOW_LISTED" : "DISABLED",
      rules: [...rules].sort((a, b) => a.priority - b.priority),
      default:
        fallback.action === "ASSIGN" && typeof fallback.survey_code === "string"
          ? { action: "ASSIGN", survey_code: fallback.survey_code }
          : { action: "PENDING" },
    };
  }
  const code = typeof doc.default_survey_code === "string" ? doc.default_survey_code : null;
  return {
    allowed_survey_codes: allowed,
    explicit_request: "ALLOW_LISTED", // what an older document has always meant
    rules: [],
    default: code ? { action: "ASSIGN", survey_code: code } : { action: "PENDING" },
  };
}

/** The document as it is saved: the order on screen becomes the order of evaluation, and every
 * survey a rule or "Otherwise" selects is in the list of surveys that can be selected. */
export function toStored(doc: RuleDocument): RuleDocument {
  const used = [
    ...doc.rules.map((r) => r.then.survey_code),
    ...(doc.default.action === "ASSIGN" ? [doc.default.survey_code] : []),
  ].filter(Boolean);
  return {
    allowed_survey_codes: [...new Set([...doc.allowed_survey_codes, ...used])],
    explicit_request: doc.explicit_request,
    rules: doc.rules.map((r, i) => ({ ...r, priority: (i + 1) * 10 })),
    default: doc.default,
  };
}

export function slug(name: string, taken: Set<string>, fallback: string): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || fallback;
  let out = base;
  for (let n = 2; taken.has(out); n += 1) out = `${base}-${n}`;
  return out;
}

export function surveyName(code: string | null | undefined, surveys: SurveyChoice[]): string {
  if (!code) return "no survey";
  return surveys.find((s) => s.code === code)?.title ?? code;
}

/** "If Product type is ILP and Sales channel is Non-face-to-face → select …". */
export function ruleSentence(rule: Rule, fields: FieldInfo[]): string {
  return `If ${sentence(rule.when, fields)}`;
}

/** What a test example should give, or gave, in words. */
export function expectedWords(e: Expected, doc: RuleDocument, surveys: SurveyChoice[]): string {
  if (e.outcome === "REQUEST_REJECTED") return "The request is refused";
  if (e.outcome === "PENDING")
    return e.pending_reason
      ? `Waits for review · ${pendingReasonLabel(e.pending_reason)}`
      : "Waits for review";
  if (e.rule_id === undefined) return surveyName(e.survey_code, surveys);
  const index = doc.rules.findIndex((r) => r.rule_id === e.rule_id);
  const by = e.rule_id === null ? "otherwise" : index >= 0 ? `rule ${index + 1}` : "a rule";
  return `${surveyName(e.survey_code, surveys)} · ${by}`;
}

/** The value of the "Should give" choice for an expectation, and back. */
export const WAITS = "::waits";
export const REFUSED = "::refused";
export function expectedChoice(e: Expected | null): string {
  if (!e) return "";
  if (e.outcome === "PENDING") return WAITS;
  if (e.outcome === "REQUEST_REJECTED") return REFUSED;
  return e.survey_code ?? "";
}
export function expectedFromChoice(choice: string): Expected | null {
  if (choice === "") return null;
  if (choice === WAITS) return { outcome: "PENDING", survey_code: null, pending_reason: null };
  if (choice === REFUSED)
    return { outcome: "REQUEST_REJECTED", survey_code: null, pending_reason: null };
  return { outcome: "ASSIGNED", survey_code: choice, pending_reason: null };
}

/**
 * Why a test example fails, in one sentence: what the author expects against what the rules
 * give. Three things are kept apart: the survey the rules select, whether that survey can be
 * used now, and what would therefore happen to a case.
 */
export function differenceWords(
  r: ScenarioResult,
  doc: RuleDocument,
  surveys: SurveyChoice[],
): string {
  const selected = r.logical ?? r.actual;
  const gives =
    selected.outcome === "ASSIGNED"
      ? `select ${expectedWords(selected, doc, surveys)}`
      : selected.outcome === "PENDING"
        ? `leave the case waiting (${pendingReasonLabel(selected.pending_reason).toLowerCase()})`
        : "refuse the request";
  const wanted =
    r.expected.outcome === "ASSIGNED"
      ? expectedWords(r.expected, doc, surveys)
      : r.expected.outcome === "PENDING"
        ? "the case to wait for review"
        : "the request to be refused";
  return `You expect ${wanted}. The rules ${gives}.`;
}

/** A note when the survey the rules select cannot be given to a case right now. */
export function availabilityWords(r: ScenarioResult): string {
  const note = surveyStatusNote(r.survey_status ?? null);
  return note ? `The selected survey is ${note}: a new case would wait for assignment.` : "";
}

/** Messages for the survey selection checks, in the author's words. */
export function selectionMessage(
  f: Finding,
  doc: RuleDocument,
  fields: FieldInfo[],
  surveys: SurveyChoice[],
): string {
  const at = /^\/rules\/(\d+)/.exec(f.pointer);
  const index = at ? Number(at[1]) : -1;
  const rule = index >= 0 ? doc.rules[index] : undefined;
  const named = rule ? `Rule ${index + 1} (“${rule.name}”)` : "A rule";
  const number = (id: unknown) => {
    const i = doc.rules.findIndex((r) => r.rule_id === id);
    return i >= 0 ? `rule ${i + 1}` : "another rule";
  };
  const field = (fact: unknown) =>
    fields.find((x) => x.fact === fact)?.label ?? "a field that is not available";
  const survey = surveyName(String(f.params.survey_code ?? ""), surveys);
  switch (f.code) {
    case "ASN-001":
      return "Part of the survey selection is incomplete. Check each rule has a name, a condition and a survey.";
    case "ASN-002":
      return f.params.reason === "duplicate_rule_id"
        ? `${named} is a copy of another rule. Remove one of them.`
        : `${named} has the same position as another rule. Move one of them.`;
    case "ASN-003":
      return f.params.reason === "unknown_fact"
        ? `${named} uses information that is not available when a case arrives. Rules can use customer fields and calculated fields only.`
        : `${named} has a condition that does not fit its field (${field(f.params.fact)}). Open “Edit conditions” and choose again.`;
    case "ASN-004":
      return rule
        ? `${named} selects a survey that is not in the list of surveys that can be selected.`
        : "“Otherwise” selects a survey that is not in the list of surveys that can be selected.";
    case "ASN-005":
      return `The survey “${survey}” does not fit this program: it needs a customer field the program does not provide (${field(f.params.fact)}). Choose another survey or add the field in Program setup.`;
    case "ASN-006":
      return `${named} can never apply, because ${number(f.params.after)} above it always applies first. Move it up, change it or remove it.`;
    case "ASN-007":
      return `${number(f.params.first).replace(/^r/, "R")} and ${number(f.params.second)} ${
        f.params.exact ? "can both apply" : "may both apply"
      }. The one higher in the list wins.${f.params.exact ? " A test example must cover this." : ""}`;
    case "ASN-008":
      return f.params.reason === "skip_when_missing"
        ? `${named} is skipped when information is missing, so a case may receive a survey chosen further down the list.`
        : "“Otherwise” leaves the case waiting: a supervisor must assign a survey to every case no rule applies to.";
    case "ASN-009":
      return `${named} uses “${field(f.params.fact)}”, which a sending system may leave out. When it is missing, the case waits for review.`;
    case "ASN-010":
      return f.params.reason === "customer_record_invalid"
        ? "A test example no longer fits the program’s customer fields. Remove it and add it again."
        : "A test example does not give the result you expect. Change the rules, or change what the example should give if the new result is what you want.";
    case "ASN-012":
      return `The survey “${survey}” is test-only and cannot be selected by a program that is not.`;
    case "ASN-013":
      return "Sending systems are allowed to name a survey themselves. The approver is asked to accept this.";
    case "ASN-014": {
      const missing = String(f.params.missing);
      if (missing === "rule")
        return `Add a test example in which ${number(f.params.rule_id)} applies.`;
      if (missing === "default")
        return "Add a test example in which no rule applies (“Otherwise”).";
      if (missing === "missing_information")
        return "Add a test example in which information a rule needs is not provided.";
      if (missing === "overlap")
        return `Add a test example in which ${number(f.params.first)} and ${number(f.params.second)} both apply.`;
      return "Add a test example in which a sending system names a survey that is not permitted.";
    }
    case "ASN-015":
      return f.params.state === "placeholder"
        ? `The survey “${survey}” has no questions yet. No call can start with it until a version with questions is live.`
        : `The survey “${survey}” is not live yet. Cases that need it wait for assignment until it is live, and are not assigned automatically then.`;
    default:
      return "This needs attention before the version can be submitted.";
  }
}
