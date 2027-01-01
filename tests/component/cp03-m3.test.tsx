// Covers (component level, Milestone 3 screens): AC-F005-027 / AC-F005-037 (the explanation of
// a decision in words; condition detail only where it is given; no customer value in a stored
// explanation), AC-F005-028 (status as text, not colour alone), AC-F005-023 (the protected
// detail and the reassign action are offered only to people permitted to use them) and the
// rate-limit message (a countdown of the wait the service gave; nothing retried automatically).
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { vi } from "vitest";
import { RetryLater } from "@/components/ui/retry-later";
import { RuleTrace, ruleStatus, type TraceRule } from "@/components/ui/rule-trace";
import { WhyThisSurvey, type Decision, type WhyProps } from "@/components/why-this-survey";
import type { FieldInfo } from "@/lib/conditions";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));

const FIELDS: FieldInfo[] = [
  {
    fact: "derived:follow_up_priority",
    label: "Follow-up priority",
    group: "Calculated fields",
    kind: "enum",
    options: [{ value: "PRIORITY", label: "Priority" }],
    optional: false,
    classification: "CONFIDENTIAL",
  },
];
const rule = (over: Partial<TraceRule>): TraceRule => ({
  rule_id: "priority",
  name: "Priority follow-up",
  priority: 10,
  result: "MATCHED",
  survey_code: "SFU_PRIORITY",
  winner: true,
  missing_fields: [],
  ...over,
});
const decision = (over: Partial<Decision>): Decision => ({
  decision_id: "d-1",
  sequence: 1,
  trigger: "INTAKE",
  evaluated_at: "2027-01-01T09:00:00Z",
  rule_set_version_no: 2,
  assignment_id: "a-1",
  actor_ref: "system:intake",
  reason_code: null,
  outcome: {
    kind: "ASSIGNED",
    basis: "RULE_MATCH",
    survey_code: "SFU_PRIORITY",
    survey_title: "Service follow-up — priority (synthetic)",
    survey_version_no: 1,
    pending_reason: null,
    step: "RULES",
  },
  rules: [
    rule({}),
    rule({ rule_id: "topic", name: "Satisfaction topic", result: "NOT_EVALUATED", winner: false }),
  ],
  ...over,
});
const props = (over: Partial<WhyProps>): WhyProps => ({
  caseId: "c-1",
  rowVersion: 0,
  status: "READY",
  programTitle: "Service follow-up (synthetic)",
  assignmentId: "a-1",
  decisions: [decision({})],
  hasAttempt: false,
  selectable: [{ survey_code: "SFU_STANDARD", title: "Standard (synthetic)", selectable: true }],
  fields: FIELDS,
  names: {},
  myPrincipalId: "me",
  canReassign: false,
  canSeeDetail: false,
  ...over,
});

describe("rule trace (ui/rule-trace)", () => {
  it("states every outcome in words", () => {
    expect(ruleStatus(rule({})).label).toBe("Applies · used");
    expect(ruleStatus(rule({ winner: false })).label).toBe("Also applies · not used");
    expect(ruleStatus(rule({ result: "UNKNOWN_BLOCKED" })).label).toBe(
      "Cannot decide · waits for review",
    );
    expect(ruleStatus(rule({ result: "UNKNOWN_SKIPPED", winner: false })).label).toBe(
      "Skipped · information missing",
    );
    expect(ruleStatus(rule({ result: "DISABLED", winner: false })).label).toBe("Switched off");
    expect(ruleStatus(rule({ result: "NOT_EVALUATED", winner: false })).label).toBe("Not checked");
    expect(ruleStatus(rule({ result: "NOT_MATCHED", winner: false })).label).toBe("Does not apply");
  });

  it("shows conditions with the synthetic value only when one is given", () => {
    const { rerender } = render(
      <RuleTrace
        fields={FIELDS}
        rules={[
          rule({
            conditions: [
              {
                pointer: "",
                fact: "derived:follow_up_priority",
                op: "eq",
                value: "PRIORITY",
                result: "TRUE",
                actual_value: "PRIORITY",
              },
            ],
          }),
        ]}
        otherwise="Otherwise → the case waits for review"
        otherwiseUsed={false}
      />,
    );
    const list = screen.getByRole("list", { name: "Rules, in the order checked" });
    expect(within(list).getByText("Follow-up priority is Priority")).toBeInTheDocument();
    expect(within(list).getByText("calculated Priority")).toBeInTheDocument();
    expect(within(list).getByText("Not needed")).toBeInTheDocument();
    // A stored explanation has no value: the result is stated, nothing else.
    rerender(
      <RuleTrace
        fields={FIELDS}
        rules={[
          rule({
            result: "UNKNOWN_BLOCKED",
            conditions: [
              {
                pointer: "",
                fact: "derived:follow_up_priority",
                op: "eq",
                value: "PRIORITY",
                result: "UNKNOWN",
              },
            ],
          }),
        ]}
      />,
    );
    expect(screen.getByText("could not be worked out")).toBeInTheDocument();
    expect(screen.queryByText(/you entered/)).toBeNull();
  });
});

describe("Why this survey", () => {
  it("explains an automatic assignment without offering what the viewer may not use", () => {
    render(<WhyThisSurvey {...props({})} />);
    const panel = screen.getByRole("region", { name: "Why this survey" });
    expect(within(panel).getByText("Service follow-up — priority (synthetic)")).toBeInTheDocument();
    expect(within(panel).getByText("Selected by rule 1, Priority follow-up.")).toBeInTheDocument();
    expect(within(panel).getByText("Decided when the case arrived")).toBeInTheDocument();
    expect(within(panel).getByText("Survey selection version 2")).toBeInTheDocument();
    expect(
      within(panel).getByText(/Condition-by-condition detail is protected/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Show condition detail/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Reassign survey/ })).toBeNull();
    expect(panel.textContent).not.toMatch(/RULE_MATCH|NOT_EVALUATED|SFU_PRIORITY|derived:/);
  });

  it("says why a case is waiting and names the missing information, not a value", () => {
    const waiting = decision({
      assignment_id: null,
      outcome: {
        kind: "PENDING",
        basis: null,
        survey_code: null,
        survey_version_no: null,
        pending_reason: "RULE_INPUT_UNKNOWN",
        step: "RULES",
      },
      rules: [
        rule({ result: "UNKNOWN_BLOCKED", missing_fields: ["derived:follow_up_priority"] }),
        rule({
          rule_id: "topic",
          name: "Satisfaction topic",
          result: "NOT_EVALUATED",
          winner: false,
        }),
      ],
    });
    render(
      <WhyThisSurvey
        {...props({
          status: "PENDING_ASSIGNMENT",
          assignmentId: null,
          decisions: [waiting],
          canReassign: true,
          canSeeDetail: true,
        })}
      />,
    );
    expect(screen.getByText("No survey is assigned yet")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Rule 1, Priority follow-up, could not be decided because this information was not provided: Follow-up priority.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Assign survey" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Show condition detail/ })).toBeInTheDocument();
  });

  it("does not offer reassignment once a call attempt exists", () => {
    render(<WhyThisSurvey {...props({ canReassign: true, hasAttempt: true })} />);
    expect(screen.queryByRole("button", { name: /Reassign survey/ })).toBeNull();
    expect(
      screen.getByText(/A call attempt exists, so the survey can no longer be changed/),
    ).toBeInTheDocument();
  });
});

describe("the wait screen (ui/retry-later)", () => {
  it("counts down the wait and only then offers to try again", () => {
    vi.useFakeTimers();
    const retry = vi.fn();
    render(<RetryLater seconds={2} retry={retry} />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "You are working faster than the service allows",
    );
    const button = screen.getByRole("button", { name: "Try again" });
    expect(button).toBeDisabled();
    expect(screen.getByText("You can try again in 2 seconds.")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByText("You can try again in 1 second.")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByText("You can try again now.")).toBeInTheDocument();
    expect(retry).not.toHaveBeenCalled(); // nothing is retried for the person
    fireEvent.click(button);
    expect(retry).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});
