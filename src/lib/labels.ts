// Business language for the interface (configuration-authoring.md §11.2; owner refinements F-1,
// F-2). API, event and database values are unchanged: this mapping lives in the frontend only.
import type { Tone } from "@/components/ui/status";

export type VersionState =
  | "DRAFT"
  | "STAGING"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "ACTIVE"
  | "SUPERSEDED"
  | "REJECTED"
  | "WITHDRAWN"
  | "ARCHIVED";

/** Lifecycle status vocabulary (design-system §4.1). Internal state codes are never displayed. */
export const VERSION_STATUS: Record<VersionState, { label: string; tone: Tone }> = {
  DRAFT: { label: "Draft", tone: "neutral" },
  STAGING: { label: "Waiting for approval", tone: "attention" },
  PENDING_APPROVAL: { label: "Waiting for approval", tone: "attention" },
  APPROVED: { label: "Approved – not yet live", tone: "progress" },
  ACTIVE: { label: "Live", tone: "success" },
  SUPERSEDED: { label: "Replaced", tone: "neutral" },
  REJECTED: { label: "Returned", tone: "danger" },
  WITHDRAWN: { label: "Withdrawn", tone: "danger" },
  ARCHIVED: { label: "Archived", tone: "neutral" },
};

// Questions the screens ask about a version. They live here so that no screen handles a
// lifecycle code itself (design-system §4.1: states are shown only through this vocabulary).
/** Live or replaced: a version that has been in use. */
export const isPublished = (state: string) => state === "ACTIVE" || state === "SUPERSEDED";
export const isReplaced = (state: string) => state === "SUPERSEDED";
/** A published survey version, including one that was later withdrawn. */
export const wasPublished = (state: string) => isPublished(state) || state === "WITHDRAWN";
/** A version a checker may retire: approved, live or replaced. */
export const canBeRetired = (state: string) => state === "APPROVED" || isPublished(state);
export type Availability = "AVAILABLE" | "ON_HOLD" | "WITHDRAWN";
export const isWithdrawn = (availability: string | null | undefined) =>
  availability === "WITHDRAWN";
export const isOnHold = (availability: string | null | undefined) => availability === "ON_HOLD";

export function versionStatus(state: string): { label: string; tone: Tone } {
  return VERSION_STATUS[state as VersionState] ?? { label: "Unknown", tone: "neutral" };
}

export const CASE_STATUS_LABELS: Record<string, string> = {
  PENDING_ASSIGNMENT: "Waiting for survey assignment",
  READY: "Ready for callback",
  SCHEDULED: "Scheduled",
  IN_PROGRESS: "Call in progress",
  PENDING_EVALUATION: "Waiting for evaluation",
  PENDING_REVIEW: "Waiting for review",
  IN_REVIEW: "In review",
  CLOSED: "Closed",
  CANCELLED: "Cancelled",
};

export function caseStatusLabel(status: string | null | undefined): string {
  return (status && CASE_STATUS_LABELS[status]) || "Unknown status";
}

export const PENDING_REASON_LABELS: Record<string, string> = {
  NO_DEFAULT_SURVEY: "No survey is set for this program yet",
  NO_ACTIVE_SURVEY_VERSION: "The selected survey is not live yet",
  NO_RULE_MATCHED: "No survey selection rule applied",
  RULE_INPUT_UNKNOWN: "Information needed to choose a survey is missing",
  NO_ACTIVE_RULE_SET: "Survey selection is not set up for this program version",
  SURVEY_VERSION_ON_HOLD: "The selected survey is on hold",
  SURVEY_INCOMPATIBLE_WITH_CASE_PROGRAM: "The selected survey does not fit this case",
  EVALUATION_ERROR: "Survey selection could not be completed",
};

export function pendingReasonLabel(reason: string | null | undefined): string {
  return (reason && PENDING_REASON_LABELS[reason]) || "Waiting for a survey";
}

export const ASSIGNMENT_BASIS_LABELS: Record<string, string> = {
  DEFAULT_SURVEY: "Default survey for the program",
  REQUESTED_SURVEY: "Survey requested by the sending system",
  RULE_MATCH: "Chosen by a survey selection rule",
  MANUAL_SELECTION: "Chosen by a supervisor",
};

export function assignmentBasisLabel(basis: string | null | undefined): string {
  return (basis && ASSIGNMENT_BASIS_LABELS[basis]) || "Not recorded";
}

export const ARTEFACT_LABELS: Record<string, string> = {
  PROGRAM: "Program setup",
  ASSIGNMENT_RULE_SET: "Survey selection",
  SURVEY: "Survey",
  QUESTION_MODULE: "Library module",
  CONVERSATION_PROFILE: "Conversation style",
};

export const LIFECYCLE_COMMAND_LABELS: Record<string, string> = {
  CREATE: "Draft created",
  FREEZE: "Checked and locked for review",
  SUBMIT: "Sent for approval",
  APPROVE: "Approved",
  REJECT: "Returned to the author",
  CANCEL_SUBMISSION: "Submission cancelled by the author",
  PUBLISH: "Made live",
  SUPERSEDE: "Replaced by a newer version",
  DISCARD: "Draft discarded",
  RETIRE: "Retired",
  HOLD_PLACED: "Put on hold",
  HOLD_RELEASED: "Hold released",
  WITHDRAW: "Withdrawn",
};

// Structured reasons (configuration-authoring.md §13). Codes are sent; people see the words.
export const RETIRE_REASONS = [
  ["REPLACED", "Replaced by something else"],
  ["NO_LONGER_USED", "No longer used"],
  ["SYNTHETIC_TEST_CLEANUP", "Synthetic test clean-up"],
] as const;
export const HOLD_REASONS = [
  ["INCORRECT_CONTENT", "Incorrect content"],
  ["DEFECT_FOUND", "A defect was found"],
  ["COMPLIANCE_WITHDRAWAL", "Compliance decision"],
  ["SYNTHETIC_TEST", "Synthetic test"],
] as const;
export const ASSIGNMENT_CHANGE_REASONS = [
  ["RULES_PUBLISHED", "New survey selection rules are live"],
  ["SURVEY_PUBLISHED", "The survey is now live"],
  ["INCORRECT_ASSIGNMENT", "The case received the wrong survey"],
  ["SURVEY_VERSION_WITHDRAWN", "The survey version was put on hold or withdrawn"],
  ["OPERATIONAL_DECISION", "Operational decision"],
  ["SYNTHETIC_TEST_SETUP", "Synthetic test set-up"],
] as const;
export const reasonLabel = (
  reasons: readonly (readonly [string, string])[],
  code: string | null | undefined,
): string => reasons.find(([c]) => c === code)?.[1] ?? "Not recorded";

export const CLASSIFICATION_LABELS: Record<string, string> = {
  INTERNAL: "Internal",
  CONFIDENTIAL: "Confidential",
  PII: "Personal",
  SENSITIVE_PII: "Sensitive personal",
};

export const SHARING_LABELS: Record<string, string> = {
  IMMEDIATE: "From the start of the call",
  POST_VERIFICATION: "Only after the customer is verified",
  BACKEND_ONLY: "Never (checked privately)",
};

/**
 * How a person is shown on business screens: "You" for the signed-in user, the colleague's
 * display name when the sign-in service has supplied one, otherwise a neutral reference. The
 * stable reference itself stays in the audit trail and under "Technical details".
 */
export function personLabel(
  actorRef: string | null | undefined,
  myPrincipalId: string,
  names: Record<string, string> = {},
): string {
  if (!actorRef) return "—";
  if (actorRef === `principal:${myPrincipalId}`) return "You";
  if (actorRef.startsWith("system:")) return "System setup";
  return names[actorRef] ?? `Colleague ${actorRef.slice(-4)}`;
}

export function utcMinute(ts: string | null | undefined): string {
  if (!ts) return "—";
  return `${new Date(ts).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}
