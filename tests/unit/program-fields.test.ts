// Covers AC-F004-048 (model level: the structured editor writes the expected field definition),
// AC-F004-085 (sharing-limit keys and defaults) / TC-F004-048, TC-F004-085.
import { describe, expect, it } from "vitest";
import {
  addField,
  decimalDigits,
  defaultSharing,
  getNode,
  kindOf,
  labelMap,
  pruneLimits,
  rekey,
  removeField,
  rows,
  setAttribute,
  setDecimal,
  setKind,
  setRequired,
  sharingKey,
  slug,
  type Node,
} from "@/lib/program-fields";

const EMPTY: Node = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  title: "Customer fields",
  type: "object",
  properties: {},
  required: [],
  additionalProperties: false,
};

describe("customer-field model", () => {
  it("builds a group, a choice, a decimal and a repeating group into the expected definition", () => {
    let s = EMPTY;
    const group = addField(s, [], "Visit", "GROUP");
    s = setRequired(group.schema, group.path, true);
    const choice = addField(s, group.path, "Visit type", "CHOICE");
    s = setAttribute(choice.schema, choice.path, "enum", ["HOME", "BRANCH"]);
    s = setAttribute(s, choice.path, "x-classification", "INTERNAL");
    s = setRequired(s, choice.path, true);
    const amount = addField(s, group.path, "Fee", "DECIMAL");
    s = setDecimal(amount.schema, amount.path, 6, 2);
    const repeat = addField(s, [], "Guests", "REPEATING_GROUP");
    s = setAttribute(repeat.schema, repeat.path, "maxItems", 3);
    const name = addField(s, repeat.path, "Guest name", "TEXT");
    s = setAttribute(name.schema, name.path, "x-classification", "PII");
    expect(s.properties).toEqual({
      visit: {
        type: "object",
        title: "Visit",
        properties: {
          visit_type: {
            type: "string",
            title: "Visit type",
            "x-classification": "INTERNAL",
            enum: ["HOME", "BRANCH"],
          },
          fee: {
            type: "string",
            title: "Fee",
            "x-classification": "CONFIDENTIAL",
            pattern: "^[0-9]{1,6}(\\.[0-9]{1,2})?$",
            maxLength: 9,
            "x-value-type": "decimal",
          },
        },
        required: ["visit_type"],
        additionalProperties: false,
      },
      guests: {
        type: "array",
        title: "Guests",
        maxItems: 3,
        items: {
          type: "object",
          title: "Guests",
          properties: {
            guest_name: {
              type: "string",
              title: "Guest name",
              "x-classification": "PII",
              maxLength: 100,
            },
          },
          required: [],
          additionalProperties: false,
        },
      },
    });
    expect(s.required).toEqual(["visit"]);
    expect(EMPTY.properties).toEqual({}); // edits never mutate the source
    expect(rows(s).map((r) => [r.path.join("/"), r.kind, r.required, r.depth])).toEqual([
      ["visit", "GROUP", true, 0],
      ["visit/visit_type", "CHOICE", true, 1],
      ["visit/fee", "DECIMAL", false, 1],
      ["guests", "REPEATING_GROUP", false, 0],
      ["guests/guest_name", "TEXT", false, 1],
    ]);
    expect(decimalDigits(getNode(s, ["visit", "fee"])!)).toEqual({ whole: 6, places: 2 });
    expect(labelMap(s).get("visit/visit_type")).toBe("Visit type");
  });

  it("changes type keeping the label and protection, and removes a field with its required mark", () => {
    const a = addField(EMPTY, [], "Callback window", "TEXT");
    let s = setAttribute(a.schema, a.path, "x-classification", "INTERNAL");
    s = setRequired(s, a.path, true);
    s = setKind(s, a.path, "DATE");
    expect(getNode(s, a.path)).toEqual({
      type: "string",
      title: "Callback window",
      "x-classification": "INTERNAL",
      format: "date",
    });
    expect(kindOf(getNode(setKind(s, a.path, "YES_NO"), a.path)!)).toBe("YES_NO");
    const gone = removeField(s, a.path);
    expect(gone.properties).toEqual({});
    expect(gone.required).toEqual([]);
  });

  it("renames a new field to match its label, keeping order and the required mark", () => {
    const a = addField(EMPTY, [], "New field", "TEXT");
    const b = addField(setRequired(a.schema, a.path, true), [], "Other", "TEXT");
    const moved = rekey(b.schema, a.path, "Preferred contact window");
    expect(moved.path).toEqual(["preferred_contact_window"]);
    expect(Object.keys(moved.schema.properties as object)).toEqual([
      "preferred_contact_window",
      "other",
    ]);
    expect(moved.schema.required).toEqual(["preferred_contact_window"]);
    expect(rekey(moved.schema, moved.path, "Other").path).toEqual(["other_2"]); // never collides
  });

  it("generates unique keys from labels", () => {
    expect(slug("Preferred contact window", [])).toBe("preferred_contact_window");
    expect(slug("2nd Phone!", ["phone"])).toBe("nd_phone");
    expect(slug("Phone", ["phone", "phone_2"])).toBe("phone_3");
    expect(slug("###", [])).toBe("field");
  });

  it("offers sharing limits for single fields only and prunes stale limits", () => {
    const g = addField(EMPTY, [], "Customer", "GROUP");
    const f = addField(g.schema, g.path, "Name", "TEXT");
    const l = addField(f.schema, [], "Topics", "LIST");
    expect(sharingKey(l.schema, f.path)).toBe("input:/customer/name");
    expect(sharingKey(l.schema, l.path)).toBeNull();
    expect(
      pruneLimits(l.schema, { "input:/customer/name": "BACKEND_ONLY", "input:/gone": "IMMEDIATE" }),
    ).toEqual({ "input:/customer/name": "BACKEND_ONLY" });
    expect(defaultSharing("INTERNAL")).toBe("IMMEDIATE");
    expect(defaultSharing("PII")).toBe("POST_VERIFICATION");
    expect(defaultSharing("SENSITIVE_PII")).toBe("BACKEND_ONLY");
  });
});
