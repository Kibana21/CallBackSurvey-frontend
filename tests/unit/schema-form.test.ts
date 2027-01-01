// Covers AC-F003-014 (unit): document building, client guidance, server-error mapping.
import { serverErrors, toDocument, validateDocument, type ObjectNode } from "@/lib/schema-form";

const S: ObjectNode = {
  type: "object",
  title: "T",
  properties: {
    amount: {
      type: "string",
      title: "Amount",
      pattern: "^\\d{1,10}(\\.\\d{1,2})?$",
      maxLength: 13,
      "x-classification": "CONFIDENTIAL",
    },
    term: {
      type: "integer",
      title: "Term",
      minimum: 1,
      maximum: 99,
      "x-classification": "CONFIDENTIAL",
    },
    note: { type: "string", title: "Note", maxLength: 5, "x-classification": "INTERNAL" },
    tags: {
      type: "array",
      title: "Tags",
      maxItems: 2,
      uniqueItems: true,
      items: { type: "string", title: "Tag", enum: ["A", "B"], "x-classification": "INTERNAL" },
    },
  },
  required: ["amount", "term"],
};

describe("schema-form helpers", () => {
  it("omits empty optional values and keeps decimals as strings", () => {
    const doc = toDocument(S, { amount: "800.10", term: 20, note: "", tags: [] }, true);
    expect(doc).toEqual({ amount: "800.10", term: 20 });
  });
  it("flags required, pattern, bounds and uniqueness", () => {
    const errs = validateDocument(S, { amount: "8.000", term: 120, tags: ["A", "A", "B"] });
    expect(errs).toMatchObject({
      "/amount": expect.any(String),
      "/term": expect.any(String),
      "/tags": expect.any(String),
    });
    expect(validateDocument(S, {})).toMatchObject({ "/amount": "Required.", "/term": "Required." });
  });
  it("maps backend pointers to form pointers", () => {
    expect(serverErrors([{ pointer: "/variables/a/b", code: "max_length" }])).toEqual({
      "/a/b": "Rejected by the service (max length).",
    });
  });
});
