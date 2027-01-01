// Covers AC-F003-013 / TC-F003-013 (static): no program-specific codes or business field names
// in application code — rendering and forms are driven by the versioned schema (ADR-017).
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const SRC = path.resolve(__dirname, "../../src");
const FORBIDDEN = [
  "POST_SALE_VERIFICATION",
  "SERVICE_FOLLOW_UP",
  "policy_reference",
  "premium",
  "is_replacement",
  "selected_client",
  "sales_channel",
  "ticket_reference",
  "campaign_code",
];

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(p) && !p.endsWith("schema.d.ts") ? [p] : [];
  });
}

describe("no program-specific frontend code", () => {
  it("contains none of the synthetic programs' codes or field names", () => {
    const hits = files(SRC).flatMap((f) => {
      const text = readFileSync(f, "utf8");
      return FORBIDDEN.filter((w) => text.includes(w)).map((w) => `${path.relative(SRC, f)}: ${w}`);
    });
    expect(hits).toEqual([]);
  });
});
