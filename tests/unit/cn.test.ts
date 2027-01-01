// Design-system VAC-01: the class merger keeps colour classes alongside typography tokens.
import { describe, expect, it } from "vitest";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";

describe("cn() with design-system tokens", () => {
  it("keeps colour next to a size token", () => {
    expect(cn("text-white", "text-body")).toBe("text-white text-body");
    expect(buttonVariants({ size: "lg" })).toContain("text-white");
  });
  it("still resolves real conflicts within a group", () => {
    expect(cn("text-body", "text-caption")).toBe("text-caption");
    expect(cn("text-ink", "text-white")).toBe("text-white");
    expect(cn("rounded-card", "rounded-panel")).toBe("rounded-panel");
  });
});
