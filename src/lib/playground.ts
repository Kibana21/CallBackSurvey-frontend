// Conversation Playground (CP-04 Milestone 3): types from the contract and the words the
// screens use. Everything about a conversation is decided by the service; nothing here routes,
// validates or completes anything (AGENTS.md §1).
import type { Tone } from "@/components/ui/status";
import type { components } from "@/lib/api/schema";

type S = components["schemas"];
export type Turn = S["ConversationTurn"];
export type Summary = S["ConversationTestSummary"];
export type TestCustomers = S["SurveyTestCustomers"];
export type TestPage = S["ConversationTestPage"];
export type Trace = S["ConversationTestTrace"];
export type DeliveryMode = S["ConversationDeliveryMode"];
export type SurveyInfo = Turn["survey"];

/** One step of the business-readable conversation flow, as the service describes it. */
export type FlowBranch = {
  when: string;
  goes_to: string;
  /** The branch ends the conversation (an alternative ending). */
  ends?: boolean;
  /** Where the branch leads, by opaque reference. Never displayed. */
  goes_to_ref?: string;
  goes_to_section_ref?: string;
};
export type FlowQuestion = {
  kind: "QUESTION" | "STATEMENT";
  /** Opaque and version-scoped: marks the path of a test. Never displayed. */
  ref?: string;
  title: string;
  mandatory?: boolean;
  answer?: string;
  when: string;
  checked_privately?: boolean;
  branches?: FlowBranch[];
  if_declined?: string;
};
export type FlowStep = {
  kind: "SAID" | "CHECK" | "SECTION";
  ref?: string;
  title: string;
  note?: string;
  otherwise?: string;
  when?: string;
  questions?: number;
  mandatory_questions?: number;
  steps?: FlowQuestion[];
};
export type Flow = Omit<S["ConversationFlow"], "steps"> & { steps: FlowStep[] };

/**
 * How a test conversation ended, for a status pill. A completed conversation is never called
 * "passed": whether the answers are satisfactory is decided later, by evaluation and review.
 */
export function endingStatus(ending: { label: string; completed: boolean } | null | undefined): {
  label: string;
  tone: Tone;
} {
  if (!ending) return { label: "In progress", tone: "progress" };
  if (ending.completed)
    return {
      label: ending.label.replace(/^Completed/, "Completed — test conversation"),
      tone: "success",
    };
  return {
    label: `Not completed — ${ending.label.replace(/^Not completed: /, "")}`,
    tone: "attention",
  };
}

/**
 * The same ending for the list of a person's recent tests: in progress, completed, or ended for
 * another reason (named). `completed` comes from the service; nothing is read from the label.
 */
export function recentStatus(
  ended: boolean,
  completed: boolean | null,
  label: string | null,
): { label: string; tone: Tone } {
  if (!ended) return { label: "In progress", tone: "progress" };
  if (completed) return { label: "Completed", tone: "success" };
  return { label: `Ended — ${label ?? "not completed"}`, tone: "attention" };
}

export type PartStatus = S["ConversationPartStatus"];
export type PartProgress = S["ConversationPartProgress"];
export const PROGRESS_WORDS: Record<PartStatus, string> = {
  DONE: "Done",
  CURRENT: "In progress",
  UPCOMING: "Still to come",
  NOT_NEEDED: "Not needed for this customer",
  COULD_NOT_BE_DECIDED: "Could not be determined",
  NOT_REACHED: "Not reached",
  ENDED_HERE: "The conversation ended here",
};

const DAY = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/**
 * A stored customer value as a person reads it. Presentation only: the service says what kind
 * of value it is and the value itself is never changed, rounded or replaced. Anything that
 * cannot be presented as its kind is shown exactly as stored.
 */
export function presentValue(kind: string, value: string): string {
  if (kind === "DATE" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const at = new Date(`${value}T00:00:00Z`);
    return Number.isNaN(at.getTime()) ? value : DAY.format(at);
  }
  if (kind === "DATE_TIME") {
    // The time is shown as it was written, with its own offset named, so nothing shifts.
    const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/i.exec(
      value,
    );
    if (!m) return value;
    const at = new Date(`${m[1]}T00:00:00Z`);
    if (Number.isNaN(at.getTime())) return value;
    return `${DAY.format(at)}, ${m[2]} (${m[3]!.toUpperCase() === "Z" ? "UTC" : `UTC${m[3]}`})`;
  }
  if (kind === "NUMBER" && /^-?\d+(\.\d+)?$/.test(value)) {
    // Digits are grouped for reading; every decimal place that was stored is kept.
    const [whole, fraction] = value.replace("-", "").split(".") as [string, string | undefined];
    const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return `${value.startsWith("-") ? "−" : ""}${grouped}${fraction ? `.${fraction}` : ""}`;
  }
  if (kind === "LIST" && value === "") return "None (an empty list)";
  return value;
}

/** Why a version cannot be used for calls to customers, when it cannot. */
export function operationalNotice(use: SurveyInfo["operational_use"]): string | null {
  if (use === "ON_HOLD")
    return "This survey version is on hold. It cannot be used for calls to customers. It can still be tested here, and testing it does not release the hold.";
  if (use === "WITHDRAWN")
    return "This survey version has been withdrawn. It cannot be used for calls to customers. It can still be tested here, and testing it changes nothing about the withdrawal.";
  return null;
}

/**
 * Whether a version may be used for calls, said beside its status and never instead of it: a
 * published version can also be on hold. A published synthetic survey is "test only"; nothing
 * here says it is approved for calls to real customers.
 */
export function availabilityStatus(
  use: SurveyInfo["operational_use"],
): { label: string; tone: Tone } | null {
  if (use === "ON_HOLD")
    return { label: "On hold · not for calls to customers", tone: "attention" };
  if (use === "WITHDRAWN")
    return { label: "Withdrawn · not for calls to customers", tone: "danger" };
  return null;
}

export const MODE_LABELS: Record<DeliveryMode, string> = {
  STEP_BY_STEP: "Step by step (platform default)",
  FULL_WORKFLOW: "Full workflow",
  HYBRID: "Hybrid",
};

/** What to tell a tester when something did not work, and what they can do next. */
export const TEST_PROBLEMS: Record<string, string> = {
  SURVEY_NOT_TESTABLE:
    "This survey cannot be tested yet. A draft must have no items marked “Must fix”, and its customer fields must fit the program. Open it in Survey Studio to see what to fix.",
  VALIDATION_FAILED:
    "Some customer details are missing or do not fit this program. Check the details and try again.",
  TEST_ENDED: "This conversation has already ended. Its summary is ready.",
  STALE_TURN:
    "This question had already been answered, perhaps in another tab, so that reply was not used. The conversation below is where it is now.",
  NOT_FOUND: "This test could not be found. It may belong to someone else.",
  PERMISSION_DENIED: "You do not have permission to do this.",
  IDEMPOTENCY_CONFLICT: "This test was already started. Open it from your recent tests.",
  CONTEXT_BUDGET_EXCEEDED:
    "The chosen way of running the conversation needs more room than the limit you set. Nothing was shortened. Raise the limit, allow step by step, or choose step by step.",
  RATE_LIMITED:
    "Replies are arriving faster than the service accepts. This reply was not recorded. Wait a few seconds, then try again.",
  AUTH_REQUIRED: "Your session has ended. Sign in again to continue; the test is kept.",
  CSRF_REJECTED: "The request could not be verified. Reload the page and try again.",
};
export function testProblem(code: string | undefined): string {
  return (
    (code && TEST_PROBLEMS[code]) ||
    "Something went wrong on our side and we cannot tell whether the reply was recorded. Try again: the same reply is never recorded twice."
  );
}

/**
 * The connection dropped while a reply was on its way. The page cannot know whether it arrived,
 * so it never says that nothing was recorded. Sending the same reply again is safe: the service
 * records a reply to a question once.
 */
export const CONNECTION_LOST =
  "The connection dropped, so we could not confirm whether your reply arrived. Your reply is kept. Try again: it is never recorded twice.";

/**
 * The group a survey version is listed under when choosing what to test, in the words the
 * Playground uses for a version's status. "Published" and never "Live": publishing a synthetic
 * survey does not clear it for calls to customers.
 */
export function surveyGroup(state: string): string {
  if (state === "ACTIVE") return "Published";
  if (state === "PENDING_APPROVAL" || state === "APPROVED") return "Awaiting approval";
  if (state === "WITHDRAWN") return "Withdrawn";
  if (state === "SUPERSEDED") return "Replaced by a newer version";
  return "Draft";
}
export const SURVEY_GROUP_ORDER = [
  "Published",
  "Awaiting approval",
  "Draft",
  "Replaced by a newer version",
  "Withdrawn",
];

/** The same, for a version opened by its address that is no longer in the list of surveys. */
export function listedGroup(survey: SurveyInfo): string {
  return survey.operational_use === "WITHDRAWN" ? "Withdrawn" : survey.status_label;
}
