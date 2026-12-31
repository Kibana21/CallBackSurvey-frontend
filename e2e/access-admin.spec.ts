// Covers AC-F001-007/008 UI flows: SoD conflict message, successful grant, revoke.
import { expect, test } from "./fixtures";
import { PERSONA, signIn } from "./helpers";

test("grant: SoD conflict shown; valid grant succeeds; revoke with reason", async ({ page }) => {
  await signIn(page, PERSONA.admin, "/admin/access/assignments/new");
  await page.getByLabel("Principal reference (IdP subject or group ID)").fill("synthetic:maker");
  await page.getByLabel("Role").selectOption("SURVEY_CHECKER");
  await page.getByLabel("Markets").fill("SG");
  await page.getByLabel("Reason").fill("e2e conflict");
  await page.getByRole("button", { name: "Grant role" }).click();
  await expect(page.locator("#form-problem")).toContainText("separation-of-duties");

  await page.getByLabel("Principal reference (IdP subject or group ID)").fill("synthetic:e2e-ops");
  await page.getByLabel("Role").selectOption("OPERATIONS_OFFICER");
  await page.getByLabel("Reason").fill("e2e grant");
  await page.getByRole("button", { name: "Grant role" }).click();
  await expect(page.getByRole("heading", { name: "Role assignment" })).toBeVisible();
  await expect(page.getByText("ACTIVE", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Revoke assignment" }).click();
  await page.getByRole("button", { name: "Confirm revoke" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("reason");
  await page.getByLabel("Reason").last().fill("e2e revoke");
  await page.getByRole("button", { name: "Confirm revoke" }).click();
  await expect(page.getByText("REVOKED", { exact: true })).toBeVisible();
});

test("self-assignment is refused", async ({ page }) => {
  await signIn(page, PERSONA.admin, "/admin/access/assignments/new");
  await page
    .getByLabel("Principal reference (IdP subject or group ID)")
    .fill("synthetic:platform-admin");
  await page.getByLabel("Role").selectOption("OPERATIONS_OFFICER");
  await page.getByLabel("Reason").fill("self");
  await page.getByRole("button", { name: "Grant role" }).click();
  await expect(page.locator("#form-problem")).toContainText("yourself");
});
