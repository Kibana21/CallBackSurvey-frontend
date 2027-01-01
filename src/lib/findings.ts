// Plain-language validation messages (configuration-authoring.md §11.1 rule 8). The code is a
// secondary reference for support; messages never contain technical terms or document content.
export type Finding = {
  code: string;
  severity: "E" | "W" | "I";
  document: string;
  pointer: string;
  params: Record<string, string | number | boolean>;
  acknowledged: boolean;
};

const CHANGE: Record<string, string> = {
  field_removed:
    "was removed. Sending systems that still send it will be refused once this version is live.",
  type_changed: "changed its type. Sending systems must send the new type.",
  enum_narrowed: "accepts fewer choices than the live version.",
  optional_to_required: "is now required. Sending systems must always send it.",
  new_required_field: "is new and required. Sending systems must send it.",
};
const REASON: Record<string, string> = {
  min_above_max: "The smallest allowed value is larger than the largest allowed value.",
  enum_empty_or_duplicate: "The list of choices is empty or contains the same choice twice.",
  pattern_invalid: "The allowed format cannot be understood.",
  unknown_field: "This refers to a field that does not exist.",
  sharing_not_permitted: "A sensitive personal field can never be shared with the assistant.",
};

/** Words for a field from a document location: "Service request › Channel". */
export function fieldPath(pointer: string): string[] {
  return pointer
    .split("/")
    .filter((p, i, all) => p && p !== "properties" && p !== "items" && all[i - 1] === "properties")
    .map((p) => p.replace(/~1/g, "/").replace(/~0/g, "~"));
}

function humanise(key: string): string {
  const s = key.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function fieldWords(pointer: string, labels?: Map<string, string>): string {
  const path = fieldPath(pointer);
  if (path.length === 0) return "";
  return path
    .map((_, i) => labels?.get(path.slice(0, i + 1).join("/")) ?? humanise(path[i]!))
    .join(" › ");
}

/** Names for what a finding mentions: a customer field, a question, a library module. */
export type Names = {
  field?: (fact: string) => string;
  question?: (name: string) => string;
  /** A workspace's own wording for a finding (survey selection names its rules by number). */
  message?: (finding: Finding) => string | null;
};

const ROUTE: Record<string, string> = {
  missing_target: "goes to a place that no longer exists. Choose where it should go.",
  backward: "would go backwards. A rule can only send the conversation forwards.",
  section_target_in_library_module:
    "names a section of a survey, which a library module cannot know. Use “Skip to the next section” instead.",
  gate_bypass:
    "would skip customer verification. Questions after verification can only be reached by passing it.",
  route_on_statement: "is on a statement. Only questions can have rules for what happens next.",
};
const STYLE: Record<string, string> = {
  not_increasing: "Each wait must be longer than the one before it.",
  last_must_end: "The last step must end the call.",
  ends_too_early: "Only the last step can end the call.",
};

function studioMessage(f: Finding, names?: Names): string | null {
  const reason = typeof f.params.reason === "string" ? f.params.reason : "";
  const fact = typeof f.params.fact === "string" ? f.params.fact : "";
  const fieldName = fact
    ? `“${names?.field?.(fact) ?? (fact.startsWith("answer") ? "an earlier answer" : "a customer field")}”`
    : "a customer field";
  switch (f.code) {
    case "SUR-001":
      return reason === "too_deep" || reason === "too_many_conditions"
        ? "This condition is too large. Use fewer or simpler conditions."
        : reason === "minItems" && f.pointer.endsWith("/sections")
          ? "Add at least one question or section."
          : reason === "minItems" && f.pointer.endsWith("/steps")
            ? "This section has no questions yet. Add a question or remove the section."
            : reason === "required" && f.pointer === ""
              ? "Choose a conversation style for this survey (Conversation tab)."
              : reason === "minLength"
                ? "Some wording is empty. Type the wording."
                : "Something here is incomplete. Open it and fill in what is missing.";
    case "SUR-002":
      return "Two items have the same name. Give each its own name under More options › Answer name.";
    case "SUR-003":
      return `The library item ${String(f.params.name ?? "")} is not published in the version chosen. Choose a live version.`;
    case "SUR-004":
      return `A newer version of ${String(f.params.name ?? "this library item")} is live. This survey keeps the older version until you update it.`;
    case "SUR-005":
      return (
        {
          opening_not_first: "An opening section must come first.",
          conclusion_not_last: "A conclusion section must come last.",
          verification_after_questions: "Customer verification must come before the questions.",
        }[reason] ??
        "A survey can have only one opening, one verification and one conclusion section."
      );
    case "SUR-006":
      return reason === "no_reference_program"
        ? "Choose the program this is written for (Customer fields tab), so its customer fields can be used."
        : reason === "unknown_indicator"
          ? "This question uses an indicator that is not listed on the Evaluation tab."
          : `${fieldName} is not available here. It may have been removed or renamed.`;
    case "SUR-007":
      return `The condition on ${fieldName} uses a comparison or value that does not fit it.`;
    case "SUR-008":
      return `${fieldName} is not known yet at this point of the conversation. Use something that comes earlier.`;
    case "SUR-009":
      return `A rule for what happens next ${ROUTE[reason] ?? "cannot be followed."}`;
    case "SUR-010":
      return reason === "duplicate_value"
        ? "Two answer options are the same. Each option must be different."
        : "A choice question needs between 2 and 20 options.";
    case "SUR-011":
      return "This question can never be reached: a rule before it always sends the conversation elsewhere.";
    case "SUR-012":
      return `A rule for what happens next would skip the required question “${names?.question?.(String(f.params.skipped ?? "")) ?? "that follows"}”. Make that question optional, or set its “When to ask” so it does not apply in that case.`;
    case "SUR-013":
      return "The conversation cannot finish from here. Check the rules for what happens next.";
    case "SUR-014":
      return reason === "after_always"
        ? "A rule comes after one that always applies, so it can never be used."
        : "Two rules for what happens next have the same condition.";
    case "SUR-015":
      return reason === "never_shared"
        ? `${fieldName} is checked privately and can never be said to the customer. Remove it from the wording.`
        : `${fieldName} may only be said after the customer is verified. Move it after verification or remove it.`;
    case "SUR-016":
      return `${fieldName} is personal or confidential and would be shared with the assistant from the start of the call.`;
    case "SUR-017":
      return reason === "not_comparable"
        ? `The answer cannot be compared with ${fieldName}: the two are different kinds of information.`
        : `${fieldName} is used as an answer on file, so it can never be shared with the assistant.`;
    case "SUR-018":
      return reason === "gate_missing"
        ? "A verification section needs a rule for when the customer counts as verified (section settings › More options)."
        : "The rule for verifying the customer can only use the answers of the verification section itself.";
    case "SUR-019":
      return "This survey does not verify the customer. That is allowed for this program and conversation style, and the approver will see it.";
    case "SUR-020":
      return reason === "missing"
        ? "Some wording is missing for a language this conversation style supports."
        : "Only English is available at this stage.";
    case "SUR-021":
      return (
        STYLE[reason] ??
        "The no-response steps are not valid: use 2 to 5 steps and a call length the platform allows."
      );
    case "SUR-022":
      return "The automated-assistant and recording disclosure wording is required.";
    case "SUR-023":
      return `${fieldName} is not always provided. When it is missing the condition cannot be decided and the question is skipped.`;
    case "SUR-024":
      return reason === "no_guidance"
        ? `${String(f.params.count ?? "Some")} ${f.params.count === 1 ? "question has" : "questions have"} no “things to listen for”. Reviewers will have less guidance.`
        : "A mandatory question lets the conversation continue when the customer declines to answer.";
    case "SUR-025":
      return reason === "format_not_allowed" || reason === "list_cannot_be_spoken"
        ? `${fieldName} cannot be said in this form.`
        : "The wording is too long or contains something that cannot be spoken. Re-insert the customer field from the list.";
    case "SUR-026":
      return "Only test-only content can be used at this stage.";
    case "SUR-027":
      return `The conversation can run ${String(f.params.path_count ?? "")} ${f.params.path_count === 1 ? "way" : "different ways"}, asking between ${String(f.params.shortest_path_steps ?? "")} and ${String(f.params.longest_path_steps ?? "")} questions.`;
    case "SUR-028":
      return `${fieldName} is shared more openly than the program allows. Choose a stricter setting on the Customer fields tab.`;
    case "SUR-029":
      return reason === "program_requires_verification"
        ? "This program requires customer verification. Insert a verification section before the questions."
        : "The conversation style requires customer verification. Insert a verification section before the questions.";
    case "SUR-030":
      return `The greeting, purpose or disclosure wording uses ${fieldName}, which may only be shared after the customer is verified.`;
    case "ASN-005":
      return `The survey ${String(f.params.survey_code ?? "")} does not fit this program: it needs a customer field this program does not provide in the way the survey uses it.`;
    case "PRG-011":
      return "A calculated field needs a data protection label at least as strict as the fields it reads.";
    default:
      return null;
  }
}

export function findingMessage(f: Finding, labels?: Map<string, string>, names?: Names): string {
  const own = names?.message?.(f);
  if (own) return own;
  const studio = studioMessage(f, names);
  if (studio) return studio;
  const field = fieldWords(f.pointer, labels);
  const named = field ? `“${field}”` : "This program";
  const reason = typeof f.params.reason === "string" ? f.params.reason : "";
  switch (f.code) {
    case "PRG-001":
      return field
        ? `${named} is not set up in a way the platform supports. Check its type and limits.`
        : "Part of the setup is incomplete or not supported. Check each field's type and limits.";
    case "PRG-002":
      return f.params.missing === "title"
        ? `${named} needs a label.`
        : `${named} needs a data protection label.`;
    case "PRG-003":
      return `${named} is marked as sensitive personal data, which cannot be collected yet.`;
    case "PRG-004":
      return `${named}: ${REASON[reason] ?? "its limits contradict each other."}`;
    case "PRG-005":
      return `${named} is marked as a decimal number but would also accept other text.`;
    case "PRG-006":
      return (
        {
          duplicate_name: "Two calculated fields have the same name.",
          value_not_declared: "A calculated field uses a value that is not in its list of values.",
          default_missing: "A calculated field needs a value for when no row applies.",
          reads_calculated_field: "A calculated field cannot use another calculated field.",
          unknown_fact: "A calculated field uses a customer field that does not exist.",
          invalid_operator:
            "A row of a calculated field uses a comparison that does not fit the field.",
          invalid_value: "A row of a calculated field compares with a value the field cannot have.",
        }[reason] ?? "A calculated field is incomplete. Open the Calculated fields tab."
      );
    case "PRG-007":
      return `${named} ${CHANGE[String(f.params.change)] ?? "changed in a way sending systems must follow."}`;
    case "PRG-008":
      return `${named} has a weaker data protection label than in the live version.`;
    case "PRG-009":
      return reason === "missing"
        ? "This version has no survey selection yet. Create the draft again with the survey selection carried forward."
        : "The survey selection for this version has problems that must be fixed first.";
    case "PRG-012":
      return "Only test-only programs can be set up at this stage.";
    case "ASN-001":
      return "The survey selection is incomplete or uses options that are not available yet.";
    case "ASN-004":
      return "The default survey is not one of the surveys this program may use.";
    case "ASN-008":
      return f.params.reason === "skip_when_missing"
        ? "A survey selection rule is skipped when information is missing, so a case may receive a survey chosen further down the list."
        : "No default survey is set: new cases will wait for a supervisor to assign a survey.";
    case "ASN-007":
      return "Two survey selection rules can apply to the same customer. The one higher in the list wins.";
    case "ASN-009":
      return "A survey selection rule uses information a sending system may leave out. When it is missing, the case waits for review.";
    case "ASN-013":
      return "Sending systems are allowed to name a survey themselves.";
    case "ASN-015":
      return f.params.state === "placeholder"
        ? `The survey ${String(f.params.survey_code ?? "")} has no questions yet. Cases are assigned to it, but no call can start until a version with questions is published.`
        : `The survey ${String(f.params.survey_code ?? "")} is not live yet. Cases that need it will wait for assignment until it is published.`;
    default:
      return "This needs attention before the version can be submitted.";
  }
}

export const SEVERITY_LABELS: Record<Finding["severity"], string> = {
  E: "Must fix",
  W: "Needs your acceptance",
  I: "For information",
};
