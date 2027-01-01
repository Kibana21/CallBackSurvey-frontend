// Covers the owner's Milestone 1 corrections (1 Jan 2027): AC-F004-092 (author-controlled field
// order, model level) and AC-F004-094 (display names with a safe fallback).
import { describe, expect, it } from "vitest";
import { personLabel } from "@/lib/labels";
import { fieldOrder, moveField, positionOf, rows, type Node } from "@/lib/program-fields";

const leaf = (title: string): Node => ({ type: "string", title, "x-classification": "INTERNAL" });
const SCHEMA: Node = {
  type: "object",
  properties: {
    customer: {
      type: "object",
      title: "Customer",
      properties: { name: leaf("Name"), language: leaf("Language") },
      required: ["name"],
      additionalProperties: false,
    },
    items: {
      type: "array",
      title: "Items",
      maxItems: 3,
      items: {
        type: "object",
        title: "Items",
        properties: { code: leaf("Code"), amount: leaf("Amount") },
        required: [],
        additionalProperties: false,
      },
    },
    campaign: leaf("Campaign"),
  },
  required: ["customer", "campaign"],
  additionalProperties: false,
};
const keys = (s: Node) => Object.keys(s.properties as object);

describe("customer field order (AC-F004-092)", () => {
  it("moves a field among its siblings only, keeping names, settings and required marks", () => {
    const up = moveField(SCHEMA, ["campaign"], -1);
    expect(keys(up)).toEqual(["customer", "campaign", "items"]);
    expect(up.required).toEqual(["customer", "campaign"]);
    expect((up.properties as Record<string, Node>).campaign).toEqual(leaf("Campaign"));
    const inner = moveField(SCHEMA, ["customer", "language"], -1);
    expect(rows(inner).map((r) => r.path.join("/"))).toEqual([
      "customer",
      "customer/language",
      "customer/name",
      "items",
      "items/code",
      "items/amount",
      "campaign",
    ]);
    expect(keys(inner)).toEqual(keys(SCHEMA)); // other groups untouched
  });

  it("does nothing at either end and reports the position for the controls", () => {
    expect(moveField(SCHEMA, ["customer"], -1)).toEqual(SCHEMA);
    expect(moveField(SCHEMA, ["campaign"], 1)).toEqual(SCHEMA);
    expect(positionOf(SCHEMA, ["customer"])).toEqual({ index: 1, count: 3 });
    expect(positionOf(SCHEMA, ["items", "amount"])).toEqual({ index: 2, count: 2 });
  });

  it("writes the explicit order list the program stores, including repeating groups", () => {
    const moved = moveField(moveField(SCHEMA, ["campaign"], -1), ["items", "amount"], -1);
    expect(fieldOrder(moved)).toEqual({
      "": ["customer", "campaign", "items"],
      "/customer": ["name", "language"],
      "/items/*": ["amount", "code"],
    });
  });
});

describe("people on business screens (AC-F004-094)", () => {
  const me = "11111111-1111-4111-8111-111111111111";
  const other = "principal:22222222-2222-4222-8222-22222222abcd";

  it("shows a colleague's display name when the sign-in service supplied one", () => {
    expect(personLabel(other, me, { [other]: "Synthetic Survey Checker" })).toBe(
      "Synthetic Survey Checker",
    );
  });

  it("falls back safely and never shows the stable reference", () => {
    expect(personLabel(other, me, {})).toBe("Colleague abcd");
    expect(personLabel(other, me)).not.toContain("principal:");
    expect(personLabel(`principal:${me}`, me, { [`principal:${me}`]: "My Name" })).toBe("You");
    expect(personLabel("system:seed", me, {})).toBe("System setup");
    expect(personLabel(null, me, {})).toBe("—");
  });
});
