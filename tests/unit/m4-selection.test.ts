// Covers (unit, owner decisions at the close of Milestone 3): AC-F005-014 (an expected result is
// the author's own statement; a difference is explained in words), the separation of what the
// rules select from whether that survey can be used now (decision 3.5), and the survey
// pick-lists (decision 3.7: only surveys that fit the program; a survey that is not live yet is
// offered only once the program lists it, with its status; an unsuitable selection that already
// exists stays visible).
import { expectedFrom } from "@/components/selection/selection-workspace";
import { customerFields } from "@/lib/conditions";
import {
  REFUSED,
  WAITS,
  availabilityWords,
  differenceWords,
  expectedChoice,
  expectedFromChoice,
  expectedWords,
  listableSurveys,
  offeredSurveys,
  surveyStatusNote,
  type RuleDocument,
  type ScenarioResult,
  type SurveyChoice,
} from "@/lib/selection";

const DOC: RuleDocument = {
  allowed_survey_codes: ["GENERAL", "DETAILED", "FUTURE"],
  explicit_request: "DISABLED",
  rules: [
    {
      rule_id: "high",
      name: "High risk profile",
      priority: 10,
      enabled: true,
      when: { fact: "derived:risk_tier", op: "eq", value: "HIGH" },
      then: { survey_code: "DETAILED" },
      on_unknown: "BLOCK",
    },
  ],
  default: { action: "ASSIGN", survey_code: "GENERAL" },
};
const SURVEYS: SurveyChoice[] = [
  { code: "GENERAL", title: "General survey", live: true, status: "AVAILABLE", fits: true },
  { code: "DETAILED", title: "Detailed survey", live: true, status: "ON_HOLD", fits: true },
  { code: "FUTURE", title: "Future survey", live: false, status: "NOT_LIVE", fits: true },
  { code: "DRAFTED", title: "Drafted survey", live: false, status: "NOT_LIVE", fits: true },
  {
    code: "OTHER",
    title: "Other program’s survey",
    live: true,
    status: "INCOMPATIBLE",
    fits: false,
  },
  { code: "SPARE", title: "Spare survey", live: true, status: "AVAILABLE", fits: true },
  { code: "EMPTY", title: "Placeholder", live: true, status: "PLACEHOLDER", fits: true },
];
const result = (over: Partial<ScenarioResult>): ScenarioResult => ({
  scenario_id: "s",
  name: "Example",
  passed: false,
  expected: { outcome: "ASSIGNED", survey_code: "GENERAL", pending_reason: null },
  actual: { outcome: "ASSIGNED", survey_code: "DETAILED", pending_reason: null, rule_id: "high" },
  matched_rule_id: "high",
  logical: { outcome: "ASSIGNED", survey_code: "DETAILED", pending_reason: null, rule_id: "high" },
  survey_status: "AVAILABLE",
  ...over,
});

describe("what a test example should give", () => {
  it("is chosen by the author and carries nothing from a result", () => {
    expect(expectedFromChoice("DETAILED")).toEqual({
      outcome: "ASSIGNED",
      survey_code: "DETAILED",
      pending_reason: null,
    });
    expect(expectedFromChoice(WAITS)).toEqual({
      outcome: "PENDING",
      survey_code: null,
      pending_reason: null,
    });
    expect(expectedFromChoice(REFUSED)?.outcome).toBe("REQUEST_REJECTED");
    expect(expectedFromChoice("")).toBeNull();
    // No rule is named unless the author confirmed a suggestion that names one.
    expect("rule_id" in (expectedFromChoice("DETAILED") ?? {})).toBe(false);
    for (const choice of ["DETAILED", WAITS, REFUSED])
      expect(expectedChoice(expectedFromChoice(choice))).toBe(choice);
    expect(expectedChoice(null)).toBe("");
  });

  it("is read in words, with the rule only where one was stated", () => {
    expect(expectedWords(expectedFromChoice("DETAILED")!, DOC, SURVEYS)).toBe("Detailed survey");
    expect(
      expectedWords(
        { outcome: "ASSIGNED", survey_code: "DETAILED", pending_reason: null, rule_id: "high" },
        DOC,
        SURVEYS,
      ),
    ).toBe("Detailed survey · rule 1");
    expect(expectedWords(expectedFromChoice(WAITS)!, DOC, SURVEYS)).toBe("Waits for review");
  });

  it("explains a difference: what is expected against what the rules give", () => {
    const words = differenceWords(result({}), DOC, SURVEYS);
    expect(words).toBe("You expect General survey. The rules select Detailed survey · rule 1.");
    const waits = differenceWords(
      result({
        expected: { outcome: "ASSIGNED", survey_code: "DETAILED", pending_reason: null },
        actual: {
          outcome: "PENDING",
          survey_code: null,
          pending_reason: "RULE_INPUT_UNKNOWN",
          rule_id: null,
        },
        logical: {
          outcome: "PENDING",
          survey_code: null,
          pending_reason: "RULE_INPUT_UNKNOWN",
          rule_id: null,
        },
        survey_status: null,
      }),
      DOC,
      SURVEYS,
    );
    expect(waits).toMatch(/^You expect Detailed survey\. The rules leave the case waiting \(/);
    expect(words + waits).not.toMatch(/ASSIGNED|PENDING|rule_id|RULE_INPUT/);
  });

  it("keeps what the rules select apart from whether that survey can be used now", () => {
    // The rules select a survey that is not live: a suggestion is that survey, not "waits".
    const suggestion = expectedFrom({
      outcome: {
        kind: "PENDING",
        step: "TARGET_CHECK",
        survey_code: "FUTURE",
        pending_reason: "NO_ACTIVE_SURVEY_VERSION",
      },
      rules: [{ rule_id: "high", winner: true, result: "MATCHED" }],
    });
    expect(suggestion).toEqual({
      outcome: "ASSIGNED",
      survey_code: "FUTURE",
      pending_reason: null,
      rule_id: "high",
    });
    // A passing example still says when its survey cannot be given to a case.
    expect(availabilityWords(result({ passed: true, survey_status: "ON_HOLD" }))).toBe(
      "The selected survey is on hold: a new case would wait for assignment.",
    );
    expect(availabilityWords(result({ survey_status: "NOT_LIVE" }))).toMatch(/not live yet/);
    expect(availabilityWords(result({ survey_status: "AVAILABLE" }))).toBe("");
    expect(availabilityWords(result({ survey_status: null }))).toBe("");
  });
});

describe("survey pick-lists", () => {
  const codes = (list: SurveyChoice[]) => list.map((s) => s.code);

  it("offer what fits the program and can be used, and what the program already lists", () => {
    const offered = codes(offeredSurveys(SURVEYS, DOC.allowed_survey_codes));
    // Usable and fitting (also when on hold: shown with its status); listed but not live yet.
    expect(offered).toEqual(["GENERAL", "DETAILED", "FUTURE", "SPARE"]);
    // A survey nobody listed that is not live yet is not offered to a rule...
    expect(offered).not.toContain("DRAFTED");
    // ...and one that does not fit the program never is.
    expect(offered).not.toContain("OTHER");
  });

  it("keep an unsuitable selection that already exists visible instead of removing it", () => {
    const offered = offeredSurveys(SURVEYS, DOC.allowed_survey_codes, "OTHER");
    expect(codes(offered)).toContain("OTHER");
    expect(surveyStatusNote(offered.find((s) => s.code === "OTHER"))).toBe(
      "does not fit this program",
    );
  });

  it("let a program list a survey that is not live yet, clearly marked", () => {
    const listable = listableSurveys(SURVEYS, DOC.allowed_survey_codes);
    expect(codes(listable)).toEqual(["GENERAL", "DETAILED", "FUTURE", "DRAFTED", "SPARE"]);
    // A placeholder without questions is offered nowhere unless the program already lists it.
    expect(codes(listable)).not.toContain("EMPTY");
    expect(codes(offeredSurveys(SURVEYS, DOC.allowed_survey_codes))).not.toContain("EMPTY");
    expect(codes(listableSurveys(SURVEYS, ["EMPTY"]))).toContain("EMPTY");
    expect(surveyStatusNote(SURVEYS[6])).toBe("no questions yet");
    expect(surveyStatusNote(SURVEYS[3])).toBe("not live yet");
    expect(surveyStatusNote(SURVEYS[1])).toBe("on hold");
    expect(surveyStatusNote(SURVEYS[0])).toBe("");
    // Before the service has said anything about status, only "live or not" is known.
    expect(surveyStatusNote({ code: "X", title: "X", live: false })).toBe("not live yet");
  });
});

describe("repeating groups of a program", () => {
  it("carry their own definition so the shared entry form can edit them", () => {
    const schema = {
      type: "object",
      properties: {
        policy: {
          type: "object",
          title: "Policy",
          properties: {
            entries: {
              type: "array",
              title: "Entries",
              maxItems: 3,
              items: {
                type: "object",
                title: "Entry",
                properties: {
                  code: { type: "string", title: "Code", "x-classification": "INTERNAL" },
                  amount: {
                    type: "string",
                    title: "Amount",
                    "x-value-type": "decimal",
                    "x-classification": "INTERNAL",
                  },
                },
                required: ["code"],
              },
            },
          },
        },
      },
    };
    const field = customerFields(schema).find((f) => f.fact === "input:/policy/entries");
    expect(field?.kind).toBe("object_array");
    expect(field?.optional).toBe(true);
    expect(field?.definition).toBe(schema.properties.policy.properties.entries);
    // Single fields carry none.
    expect(customerFields(schema).some((f) => f.kind !== "object_array" && f.definition)).toBe(
      false,
    );
  });
});
