// Covers AC-F001-016/017 UI flows: audit search (audited) and integrity verification.
import { expect, test } from "./fixtures";
import { PERSONA, signIn } from "./helpers";

test("auditor searches audit events and verifies the chain", async ({ page }) => {
  await signIn(page, PERSONA.auditor, "/admin/audit");
  await expect(page.getByText("Audit searches are themselves audited.")).toBeVisible();
  await page.getByLabel("Action").fill("access.role_assignment.created");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("table", { name: "Audit events" })).toBeVisible();
  await page.goto("/admin/audit/verify");
  await page.getByRole("button", { name: "Verify chain" }).click();
  await expect(page.getByTestId("verification-result")).toContainText("VALID");
  await expect(page.getByTestId("verification-result")).toContainText("anchored: no");
});

test("platform admin cannot open audit search", async ({ page }) => {
  await signIn(page, PERSONA.admin, "/admin/audit");
  await expect(page).toHaveURL(/\/forbidden/);
});
