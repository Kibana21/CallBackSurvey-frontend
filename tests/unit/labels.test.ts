// Covers AC-F004-082 (owner refinement F-2: business status labels, one-to-one with design
// §11.2), AC-F004-080 (distinct version status text), AC-F004-078 (plain-language findings) /
// TC-F004-082, TC-F004-080, TC-F004-078.
import { describe, expect, it } from "vitest";
import { findingMessage, fieldWords, type Finding } from "@/lib/findings";
import {
  ASSIGNMENT_BASIS_LABELS,
  CASE_STATUS_LABELS,
  caseStatusLabel,
  PENDING_REASON_LABELS,
  personLabel,
  VERSION_STATUS,
} from "@/lib/labels";

// Technical vocabulary that must not reach business users (design §11.4).
const DENIED =
  /\b(json|pointer|schema|hash|state machine|expression|applicable_if|backend_only)\b|[A-Z]{3,}_[A-Z_]+|[a-z]+\.[a-z_]+\b(?<!e\.g\.)/i;

describe("business labels", () => {
  it("maps every case status to the approved label", () => {
    expect(CASE_STATUS_LABELS).toEqual({
      PENDING_ASSIGNMENT: "Waiting for survey assignment",
      READY: "Ready for callback",
      SCHEDULED: "Scheduled",
      IN_PROGRESS: "Call in progress",
      PENDING_EVALUATION: "Waiting for evaluation",
      PENDING_REVIEW: "Waiting for review",
      IN_REVIEW: "In review",
      CLOSED: "Closed",
      CANCELLED: "Cancelled",
    });
    expect(caseStatusLabel("SOMETHING_NEW")).toBe("Unknown status");
  });

  it("maps version states to the author statuses, with distinct text", () => {
    expect(
      Object.fromEntries(Object.entries(VERSION_STATUS).map(([k, v]) => [k, v.label])),
    ).toEqual({
      DRAFT: "Draft",
      STAGING: "Waiting for approval",
      PENDING_APPROVAL: "Waiting for approval",
      APPROVED: "Approved – not yet live",
      ACTIVE: "Live",
      SUPERSEDED: "Replaced",
      REJECTED: "Returned",
      WITHDRAWN: "Withdrawn",
      ARCHIVED: "Archived",
    });
    const resting = ["DRAFT", "ACTIVE", "SUPERSEDED", "WITHDRAWN", "REJECTED"] as const;
    expect(new Set(resting.map((s) => VERSION_STATUS[s].label)).size).toBe(resting.length);
  });

  it("has a plain label for every pending reason and assignment basis in the contract", () => {
    expect(Object.keys(PENDING_REASON_LABELS).sort()).toEqual(
      [
        "EVALUATION_ERROR",
        "NO_ACTIVE_RULE_SET",
        "NO_ACTIVE_SURVEY_VERSION",
        "NO_DEFAULT_SURVEY",
        "NO_RULE_MATCHED",
        "RULE_INPUT_UNKNOWN",
        "SURVEY_INCOMPATIBLE_WITH_CASE_PROGRAM",
        "SURVEY_VERSION_ON_HOLD",
      ].sort(),
    );
    expect(Object.keys(ASSIGNMENT_BASIS_LABELS).sort()).toEqual(
      ["DEFAULT_SURVEY", "MANUAL_SELECTION", "REQUESTED_SURVEY", "RULE_MATCH"].sort(),
    );
    const all = [
      ...Object.values(CASE_STATUS_LABELS),
      ...Object.values(PENDING_REASON_LABELS),
      ...Object.values(ASSIGNMENT_BASIS_LABELS),
      ...Object.values(VERSION_STATUS).map((v) => v.label),
    ];
    for (const label of all) expect(label, label).not.toMatch(DENIED);
  });

  it("names people without exposing identifiers", () => {
    const me = "11111111-1111-4111-8111-111111111111";
    expect(personLabel(`principal:${me}`, me)).toBe("You");
    expect(personLabel("principal:22222222-2222-4222-8222-22222222abcd", me)).toBe(
      "Colleague abcd",
    );
    expect(personLabel("system:seed", me)).toBe("System setup");
  });
});

describe("plain-language findings", () => {
  const finding = (code: string, pointer: string, params: Finding["params"] = {}): Finding => ({
    code,
    severity: "E",
    document: "input_schema",
    pointer,
    params,
    acknowledged: false,
  });
  const labels = new Map([
    ["service_request", "Service request"],
    ["service_request/channel", "Channel"],
  ]);

  it("names the field by its label and uses no technical terms", () => {
    const pointer = "/properties/service_request/properties/channel/x-classification";
    expect(fieldWords(pointer, labels)).toBe("Service request › Channel");
    const cases = [
      finding("PRG-001", "/properties/x"),
      finding("PRG-002", "/properties/x", { missing: "title" }),
      finding("PRG-002", "/properties/x", { missing: "x-classification" }),
      finding("PRG-003", pointer),
      finding("PRG-004", "/properties/x/minimum", { reason: "min_above_max" }),
      finding("PRG-005", "/properties/x/x-value-type"),
      finding("PRG-006", "/derived_facts"),
      finding("PRG-007", "/properties/x", { change: "field_removed" }),
      finding("PRG-008", pointer),
      finding("PRG-009", "", { reason: "missing" }),
      finding("PRG-012", ""),
      finding("ASN-001", ""),
      finding("ASN-004", "/default_survey_code"),
      finding("ASN-008", "/default_survey_code"),
      finding("SUR-999", ""),
    ];
    for (const f of cases) {
      const text = findingMessage(f, labels);
      expect(text.length, f.code).toBeGreaterThan(10);
      expect(text, f.code).not.toMatch(DENIED);
      expect(text, f.code).not.toContain("/properties/");
    }
    expect(findingMessage(finding("PRG-008", pointer), labels)).toContain(
      "“Service request › Channel”",
    );
  });
});
