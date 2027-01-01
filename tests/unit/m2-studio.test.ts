// Covers (unit, Milestone 2 authoring helpers): AC-F004-072 (question defaults), -073 (generated
// names), -061 (g) / -077 (conditions in words, defaults), -062 / -074 (library modules in a
// survey), -024 / -056 (sample customer for the preview), -019 (routes forwards only).
import {
  customerFields,
  defaultRow,
  fromGroup,
  isAlways,
  sentence,
  suggestedField,
  toGroup,
  type FieldInfo,
} from "@/lib/conditions";
import {
  addQuestion,
  code,
  destinations,
  emptySurvey,
  insertModule,
  newQuestion,
  options,
  sampleCustomer,
  sections,
  setType,
  setWording,
  type LibraryModule,
  type Step,
} from "@/lib/studio";

const SCHEMA = {
  type: "object",
  required: ["policy"],
  properties: {
    reference: { type: "string", title: "Reference", pattern: "^[A-Z]{2}[0-9]{6}$" },
    policy: {
      type: "object",
      title: "Policy",
      required: ["product_type", "premium"],
      properties: {
        product_type: { type: "string", title: "Product type", enum: ["ILP", "TERM"] },
        replacement: { type: "boolean", title: "Replacement policy" },
        premium: {
          type: "string",
          title: "Premium amount",
          "x-value-type": "decimal",
          pattern: "^\\d{1,10}(\\.\\d{1,2})?$",
        },
        purchase_date: { type: "string", format: "date", title: "Purchase date" },
      },
    },
  },
};
const fields = customerFields(SCHEMA);
const byLabel = (label: string) => fields.find((f) => f.label === label) as FieldInfo;

const MODULE: LibraryModule = {
  code: "REPLACEMENT",
  title: "Replacement (synthetic)",
  kind: "STANDARD",
  versionNo: 2,
  liveVersionNo: 2,
  needs: ["input:/policy/replacement"],
  definition: {
    kind: "STANDARD",
    title: "Replacement (synthetic)",
    steps: [
      {
        key: "replaced",
        title: "Replaced",
        type: "YES_NO",
        prompt: { en: "Did this replace something?" },
        rubric: { indicator_tags: ["conduct_indicator"] },
      },
    ],
  },
};

describe("conditions in business words", () => {
  it("reads customer fields with their labels, groups and kinds", () => {
    expect(byLabel("Product type")).toMatchObject({
      fact: "input:/policy/product_type",
      kind: "enum",
      group: "Policy",
      optional: false,
    });
    expect(byLabel("Replacement policy")).toMatchObject({ kind: "boolean", optional: true });
  });

  it("writes the sentence for the author and treats no condition as always", () => {
    expect(isAlways(undefined)).toBe(true);
    expect(isAlways({ always: true })).toBe(true);
    const condition = { fact: "input:/policy/product_type", op: "eq", value: "ILP" };
    expect(isAlways(condition)).toBe(false);
    expect(sentence(condition, fields)).toBe("Product type is ILP");
    expect(sentence({ fact: "input:/policy/replacement", op: "is_true" }, fields)).toBe(
      "Replacement policy is Yes",
    );
  });

  it("starts a new condition from a field with a short list of values", () => {
    const first = suggestedField(fields);
    expect(first?.label).toBe("Product type");
    expect(defaultRow(first!)).toEqual({
      fact: "input:/policy/product_type",
      op: "eq",
      value: "ILP",
    });
    expect(suggestedField([])).toBeUndefined();
  });

  it("round-trips a simple 'all of' condition through the builder's rows", () => {
    const condition = {
      all: [
        { fact: "input:/policy/product_type", op: "eq", value: "ILP" },
        { fact: "input:/policy/replacement", op: "is_true" },
      ],
    };
    const group = toGroup(condition);
    expect(group?.join).toBe("all");
    expect(group?.rows).toHaveLength(2);
    expect(fromGroup(group!)).toEqual(condition);
  });
});

describe("question defaults", () => {
  it("a new question is a mandatory Yes / No question asked always, with nothing to name", () => {
    const q = newQuestion([]);
    expect(q).toMatchObject({ type: "YES_NO", required: true, clarification: { max: 1 } });
    expect(q.applicable_if).toBeUndefined();
    expect(q.routes).toBeUndefined();
    const named = setWording(q, "Did you receive your welcome pack?", []);
    expect(named.prompt).toEqual({ en: "Did you receive your welcome pack?" });
    expect(named.key).toBe("did_you_receive_your_welcome_pack");
    expect(named.title).toBe("Did you receive your welcome pack?");
  });

  it("a generated answer name never collides with one already used", () => {
    const a = setWording(newQuestion([]), "Are you happy?", []);
    const b = setWording(newQuestion([a.key]), "Are you happy?", [a.key]);
    expect(b.key).not.toBe(a.key);
  });

  it("a choice question starts with two options; other types carry none", () => {
    const choice = setType(newQuestion([]), "SINGLE_CHOICE");
    expect(options(choice)).toHaveLength(2);
    expect(options(setType(choice, "FREE_TEXT"))).toHaveLength(0);
  });

  it("codes are generated from names", () => {
    expect(code("Welcome call (synthetic)")).toBe("WELCOME_CALL_SYNTHETIC");
    expect(code("Welcome call", ["WELCOME_CALL"])).not.toBe("WELCOME_CALL");
  });
});

describe("a survey built from sections", () => {
  it("a new survey is test-only and has the four outcomes listed", () => {
    const doc = emptySurvey("Welcome call");
    expect(doc.test_only).toBe(true);
    expect(sections(doc)).toEqual([]);
    expect(
      Object.keys((doc.evaluation as { outcome_definitions: object }).outcome_definitions),
    ).toEqual(["PASS", "REVIEW", "ESCALATE", "UNVERIFIABLE"]);
  });

  it("inserting a library module pins its exact version and lists its indicators", () => {
    const doc = insertModule(emptySurvey("S"), MODULE, 0);
    expect(sections(doc)[0]?.module).toEqual({ module_code: "REPLACEMENT", version_no: 2 });
    expect((doc.evaluation as { indicator_tags: unknown[] }).indicator_tags).toEqual([
      { tag: "conduct_indicator", title: "Conduct indicator" },
    ]);
    // Inserting it again does not list the indicator twice.
    const twice = insertModule(doc, MODULE, 1);
    expect((twice.evaluation as { indicator_tags: unknown[] }).indicator_tags).toHaveLength(1);
    expect(new Set(sections(twice).map((s) => s.alias)).size).toBe(2);
  });

  it("the first question creates a Questions section; routes only go forwards", () => {
    let doc = emptySurvey("S");
    const added = addQuestion(doc, [], 1);
    doc = added.doc;
    expect(sections(doc)).toHaveLength(1);
    expect(sections(doc)[0]?.inline?.title).toBe("Questions");
    const second = addQuestion(doc, [], 1, added.section);
    const list = destinations(sections(second.doc), [], second.section, 0, true);
    const labels = list.map((d) => d.label).join(" | ");
    expect(labels).toMatch(/Hand over to a person/);
    // From the first question the only question offered is the later one, never itself.
    expect(list.filter((d) => d.value.startsWith("step:"))).toHaveLength(1);
  });
});

describe("the preview's sample customer", () => {
  it("fits the program's fields, including formats, and leaves optional groups out", () => {
    const sample = sampleCustomer(SCHEMA) as {
      reference: string;
      policy: {
        product_type: string;
        premium: string;
        purchase_date: string;
        replacement: boolean;
      };
    };
    expect(sample.reference).toMatch(/^[A-Z]{2}[0-9]{6}$/);
    expect(sample.policy.product_type).toBe("ILP");
    expect(sample.policy.premium).toMatch(/^\d{1,10}(\.\d{1,2})?$/);
    expect(sample.policy.purchase_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(sample.policy.replacement).toBe(false);
  });

  it.each([
    "^[A-Z0-9-]{4,32}$",
    "^[A-Z]{3}[0-9]{4}$",
    "^[a-z]{2,8}$",
    "^[0-9]{6}$",
    "^[A-Z0-9_]{2,16}$",
  ])("finds a value for the format %s", (pattern) => {
    const sample = sampleCustomer({
      type: "object",
      properties: { code: { type: "string", pattern } },
    }) as { code: string };
    expect(sample.code).toMatch(new RegExp(pattern));
  });
});

// Keeps the Step type in use for readers of this file.
export type { Step };
