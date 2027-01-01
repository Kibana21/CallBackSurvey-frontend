// Covers (unit, Milestone 3 and Milestone 2 closure helpers): AC-F005-026 (rules as sentences;
// the stored document from the order on screen; no identifiers typed), AC-F005-027 (an example's
// expected result comes from the service's own evaluation), AC-F005-031 (an older rule document
// keeps its meaning when opened), the owner's correction on changing a pinned library version
// (indicators added, nothing removed, what must be corrected is named) and on rate limiting
// (the wait given by the service is read from the error, nothing else is treated as one).
import type { FieldInfo } from "@/lib/conditions";
import { leafSentence, sentence } from "@/lib/conditions";
import type { Finding } from "@/lib/findings";
import { rateLimitWait } from "@/lib/rate-limit";
import {
  expectedWords,
  selectionMessage,
  slug,
  toEditable,
  toStored,
  type RuleDocument,
} from "@/lib/selection";
import { changeModuleVersion, type Doc, type LibraryModule } from "@/lib/studio";

const FIELDS: FieldInfo[] = [
  {
    fact: "input:/policy/product_type",
    label: "Product type",
    group: "Policy",
    kind: "enum",
    options: [{ value: "ILP", label: "ILP" }],
    optional: false,
    classification: "CONFIDENTIAL",
  },
  {
    fact: "derived:risk_tier",
    label: "Risk profile",
    group: "Calculated fields",
    kind: "enum",
    options: [{ value: "HIGH", label: "High" }],
    optional: false,
    classification: "CONFIDENTIAL",
  },
  {
    fact: "input:/policy/riders",
    label: "Riders",
    group: "Policy",
    kind: "object_array",
    options: [],
    optional: false,
    classification: null,
  },
];
const SURVEYS = [
  { code: "A_SURVEY", title: "Survey A (synthetic)", live: true },
  { code: "B_SURVEY", title: "Survey B (synthetic)", live: false },
];
const DOC: RuleDocument = {
  allowed_survey_codes: ["A_SURVEY"],
  explicit_request: "DISABLED",
  rules: [
    {
      rule_id: "second",
      name: "High risk",
      priority: 90,
      enabled: true,
      when: { fact: "derived:risk_tier", op: "eq", value: "HIGH" },
      then: { survey_code: "B_SURVEY" },
      on_unknown: "BLOCK",
    },
    {
      rule_id: "first",
      name: "Investment-linked",
      priority: 10,
      enabled: true,
      when: { fact: "input:/policy/product_type", op: "eq", value: "ILP" },
      then: { survey_code: "A_SURVEY" },
      on_unknown: "SKIP",
    },
  ],
  default: { action: "PENDING" },
};
const finding = (code: string, pointer: string, params: Finding["params"] = {}): Finding => ({
  code,
  severity: "E",
  document: "rule_document",
  pointer,
  params,
  acknowledged: false,
});

describe("survey selection in business language", () => {
  it("opens an older rule document with the meaning it always had", () => {
    const old = toEditable({ allowed_survey_codes: ["A_SURVEY"], default_survey_code: "A_SURVEY" });
    expect(old).toEqual({
      allowed_survey_codes: ["A_SURVEY"],
      explicit_request: "ALLOW_LISTED",
      rules: [],
      default: { action: "ASSIGN", survey_code: "A_SURVEY" },
    });
    expect(toEditable({ allowed_survey_codes: [], default_survey_code: null }).default).toEqual({
      action: "PENDING",
    });
    expect(toEditable(null).rules).toEqual([]);
  });

  it("shows rules in the order they are checked and stores that order", () => {
    const shown = toEditable(DOC);
    expect(shown.rules.map((r) => r.rule_id)).toEqual(["first", "second"]);
    const stored = toStored({ ...shown, rules: [...shown.rules].reverse() });
    expect(stored.rules.map((r) => [r.rule_id, r.priority])).toEqual([
      ["second", 10],
      ["first", 20],
    ]);
    // Every survey a rule selects can be selected; nothing the author listed is dropped.
    expect(stored.allowed_survey_codes).toEqual(["A_SURVEY", "B_SURVEY"]);
    expect(stored.explicit_request).toBe("DISABLED");
  });

  it("names rules and examples in words, never by identifier", () => {
    const doc = toEditable(DOC);
    expect(sentence(doc.rules[0]!.when, FIELDS)).toBe("Product type is ILP");
    expect(sentence(doc.rules[1]!.when, FIELDS)).toBe("Risk profile is High");
    expect(
      leafSentence(
        {
          fact: "input:/policy/riders",
          op: "any_item",
          where: { fact: "item:sum_assured", op: "gte", value: "500000" },
        },
        FIELDS,
      ),
    ).toBe("at least one of Riders has sum assured of at least 500000");
    const assigned = { outcome: "ASSIGNED", pending_reason: null } as const;
    expect(
      expectedWords({ ...assigned, survey_code: "B_SURVEY", rule_id: "second" }, doc, SURVEYS),
    ).toBe("Survey B (synthetic) · rule 2");
    expect(
      expectedWords({ ...assigned, survey_code: "A_SURVEY", rule_id: null }, doc, SURVEYS),
    ).toBe("Survey A (synthetic) · otherwise");
    expect(
      expectedWords(
        {
          outcome: "PENDING",
          survey_code: null,
          pending_reason: "RULE_INPUT_UNKNOWN",
          rule_id: null,
        },
        doc,
        SURVEYS,
      ),
    ).toBe("Waits for review · Information needed to choose a survey is missing");
    expect(slug("Whole-life plans!", new Set(["whole-life-plans"]), "rule")).toBe(
      "whole-life-plans-2",
    );
  });

  it("explains every check without internal vocabulary", () => {
    const doc = toEditable(DOC);
    const say = (f: Finding) => selectionMessage(f, doc, FIELDS, SURVEYS);
    const messages = [
      say(finding("ASN-002", "/rules/1/priority", { reason: "duplicate_priority" })),
      say(finding("ASN-003", "/rules/0/when", { reason: "unknown_fact", fact: "answer:x.y" })),
      say(finding("ASN-004", "/rules/1/then/survey_code")),
      say(
        finding("ASN-005", "/allowed_survey_codes/1", {
          survey_code: "B_SURVEY",
          fact: "input:/policy/product_type",
        }),
      ),
      say(finding("ASN-006", "/rules/1", { rule_id: "second", after: "first" })),
      say(finding("ASN-007", "/rules/1", { first: "first", second: "second", exact: true })),
      say(finding("ASN-008", "/default", { reason: "default_waits" })),
      say(finding("ASN-009", "/rules/0/when", { fact: "input:/policy/product_type" })),
      say(finding("ASN-010", "/0/expected", { reason: "result_differs" })),
      say(finding("ASN-013", "/explicit_request")),
      say(finding("ASN-014", "", { missing: "rule", rule_id: "second" })),
      say(finding("ASN-014", "", { missing: "overlap", first: "first", second: "second" })),
      say(
        finding("ASN-015", "/allowed_survey_codes/1", {
          survey_code: "B_SURVEY",
          state: "not_live",
        }),
      ),
    ];
    expect(messages[4]).toBe(
      "Rule 2 (“High risk”) can never apply, because rule 1 above it always applies first. Move it up, change it or remove it.",
    );
    expect(messages[5]).toContain("Rule 1 and rule 2 can both apply");
    expect(messages[10]).toBe("Add a test example in which rule 2 applies.");
    expect(messages[12]).toContain("“Survey B (synthetic)” is not live yet");
    for (const m of messages) {
      expect(m).not.toMatch(/rule_id|priority|on_unknown|input:|derived:|ASN-|JSON|_SURVEY/);
      expect(m.length).toBeGreaterThan(20);
    }
  });
});

describe("changing the library version a draft uses", () => {
  const libraryModule = (versionNo: number, steps: Doc[]): LibraryModule => ({
    code: "CHECKS",
    title: "Checks (synthetic)",
    kind: "STANDARD",
    versionNo,
    liveVersionNo: 2,
    definition: { kind: "STANDARD", title: "Checks (synthetic)", steps } as never,
    needs: [],
  });
  const q = (key: string, title: string, tags: string[] = []): Doc => ({
    key,
    title,
    type: "YES_NO",
    prompt: { en: `${title}?` },
    ...(tags.length ? { rubric: { indicator_tags: tags } } : {}),
  });
  const library = [
    libraryModule(1, [
      q("explained", "Costs explained", ["old_tag"]),
      q("received", "Documents received"),
    ]),
    libraryModule(2, [q("received", "Documents received", ["new_tag"])]),
  ];
  const doc: Doc = {
    sections: [
      { alias: "checks", module: { module_code: "CHECKS", version_no: 1 } },
      {
        alias: "own",
        inline: {
          kind: "STANDARD",
          title: "Follow-up",
          steps: [
            {
              key: "why",
              title: "Why not explained",
              type: "FREE_TEXT",
              prompt: { en: "Why?" },
              applicable_if: { fact: "answer:checks.explained", op: "is_false" },
            },
          ],
        },
      },
    ],
    evaluation: { indicator_tags: [{ tag: "old_tag", title: "Old indicator" }] },
  };

  it("adds what the new version needs, removes nothing and says what to correct", () => {
    const result = changeModuleVersion(doc, 0, 2, library);
    const sections = result.doc.sections as { module?: { version_no: number } }[];
    expect(sections[0]!.module!.version_no).toBe(2);
    const tags = (result.doc.evaluation as { indicator_tags: { tag: string }[] }).indicator_tags;
    expect(tags.map((t) => t.tag)).toEqual(["old_tag", "new_tag"]); // kept, and added
    expect(result.added).toEqual(["New tag"]);
    expect(result.noLongerUsed).toEqual(["Old indicator"]);
    expect(result.toCorrect).toHaveLength(1);
    expect(result.toCorrect[0]).toContain("“Why not explained” in “Follow-up”");
    expect(result.toCorrect[0]).toContain("“Costs explained”, which version 2 no longer asks");
    // The author's own question is left exactly as written.
    expect((result.doc.sections as Doc[])[1]).toEqual((doc.sections as Doc[])[1]);
    // The draft passed in is not modified.
    expect((doc.sections as { module?: { version_no: number } }[])[0]!.module!.version_no).toBe(1);
  });

  it("reports nothing to correct when the new version keeps what the survey relies on", () => {
    const back = changeModuleVersion(changeModuleVersion(doc, 0, 2, library).doc, 0, 1, library);
    expect(back.toCorrect).toEqual([]);
    expect(back.added).toEqual([]);
  });
});

describe("the wait given by the service", () => {
  it("is read only from a refused page load", () => {
    expect(rateLimitWait({ digest: "RATE_LIMITED:17" })).toBe(17);
    expect(rateLimitWait({ digest: "RATE_LIMITED:999" })).toBe(60);
    expect(rateLimitWait({ digest: "RATE_LIMITED:0" })).toBe(1);
    expect(rateLimitWait({ digest: "1234567" })).toBeNull();
    expect(rateLimitWait(new Error("RATE_LIMITED"))).toBeNull();
    expect(rateLimitWait(null)).toBeNull();
  });
});
