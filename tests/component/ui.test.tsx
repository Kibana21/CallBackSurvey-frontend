// Covers AC-F001-021/023 (permission-based navigation, form validation, problem messages).
import { render, screen } from "@testing-library/react";
import { vi } from "vitest";
import { AppShell } from "@/components/app-shell";
import { CsrfProvider } from "@/components/csrf";
import { validateGrant } from "@/components/grant-form";
import { problemMessage } from "@/lib/problems";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/",
}));

const me = (perms: string[]) => ({
  display_name: "Synthetic Auditor",
  auth_mode: "SYNTHETIC" as const,
  effective_permissions: perms.map((permission) => ({ permission })),
});

function shell(perms: string[]) {
  return render(
    <CsrfProvider token="t">
      <AppShell me={me(perms)} synthetic>
        <p>content</p>
      </AppShell>
    </CsrfProvider>,
  );
}

describe("permission-based navigation", () => {
  it("auditor sees audit links but not role assignments admin actions", () => {
    shell(["audit.read", "audit.verify", "access.read"]);
    expect(screen.getByRole("link", { name: "Audit search" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Audit integrity" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Role assignments" })).toBeInTheDocument();
  });
  it("platform admin does not see audit search", () => {
    shell(["access.read", "access.admin", "audit.verify"]);
    expect(screen.queryByRole("link", { name: "Audit search" })).toBeNull();
  });
  it("no-roles user sees an explicit empty state and the synthetic banner", () => {
    shell([]);
    expect(screen.getByText(/No administration areas/)).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(/Synthetic environment/);
  });
});

describe("grant form validation", () => {
  const ok = {
    principal_ref: "synthetic:x",
    role_code: "AUDITOR",
    markets: "SG",
    programs: "",
    sources: "",
    reason: "needed",
    expires_at: "",
  };
  it("accepts a valid grant", () => expect(validateGrant(ok)).toEqual({}));
  it.each([
    [{ principal_ref: "" }, "principal_ref"],
    [{ role_code: "ROOT" }, "role_code"],
    [{ markets: "sg" }, "markets"],
    [{ programs: "bad code" }, "programs"],
    [{ reason: "" }, "reason"],
    [{ reason: "x".repeat(501) }, "reason"],
    [{ expires_at: "2000-01-01T00:00" }, "expires_at"],
  ])("rejects %j", (change, field) => {
    expect(validateGrant({ ...ok, ...change })).toHaveProperty(field);
  });
});

it("maps problem codes to safe messages", () => {
  expect(problemMessage("SOD_CONFLICT")).toMatch(/separation-of-duties/);
  expect(problemMessage("UNKNOWN")).toBe(problemMessage("INTERNAL_ERROR"));
});
