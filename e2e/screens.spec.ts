// Design-system VAC-02/05/06/09: full-page screenshots of every implemented screen at the
// reference desktop sizes, plus the adaptive 1024 px and 390 px layouts, for visual review.
// Runs after cases.spec.ts so the worklist and case detail have synthetic data.
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { signIn, signOut } from "./helpers";

const OUT = ".local/screenshots";
const SIZES = [
  { w: 1280, h: 800 },
  { w: 1440, h: 900 },
  { w: 1920, h: 1080 },
] as const;
const ADAPTIVE = [
  { w: 1024, h: 768 },
  { w: 390, h: 844 },
] as const;

async function shoot(page: Page, name: string, sizes: readonly { w: number; h: number }[] = SIZES) {
  for (const { w, h } of sizes) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForLoadState("networkidle");
    await expect(page.locator("body")).not.toContainText("Next.js"); // no dev overlay text
    await page.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

test("screens: public, persona selector and system pages", async ({ page }) => {
  await page.goto("/signin");
  await shoot(page, "01-signin", [...SIZES, ...ADAPTIVE]);
  await page.getByRole("link", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /Synthetic sign-in/ })).toBeVisible();
  await shoot(page, "02-persona-selector", [SIZES[1], ADAPTIVE[1]]);
  await page.goto("/signed-out");
  await shoot(page, "03-signed-out", [SIZES[1]]);
  await page.goto("/no-such-page");
  await shoot(page, "04-not-found", [SIZES[1]]);
});

test("screens: supervisor overview, cases and context", async ({ page }) => {
  await signIn(page, "Synthetic Supervisor", "/");
  await shoot(page, "10-home-supervisor");
  await page.goto("/me");
  await shoot(page, "11-my-access");
  await page.goto("/cases");
  await shoot(page, "20-cases", [...SIZES, ...ADAPTIVE]);
  await page.goto("/cases?status=CANCELLED");
  await shoot(page, "21-cases-filtered", [SIZES[1]]);
  await page.goto("/cases?external_reference_id=NO-SUCH-REF");
  await shoot(page, "22-cases-empty", [SIZES[1]]);
  await page.goto("/cases");
  // Open a case that can still be cancelled (not CANCELLED), so the dialog can be captured.
  const open = page
    .getByRole("table", { name: "Callback cases" })
    .getByRole("row")
    .filter({ hasText: "PENDING_ASSIGNMENT" })
    .first()
    .getByRole("link");
  const href = (await open.getAttribute("href"))!;
  await page.goto(href);
  await shoot(page, "23-case-detail", [...SIZES, ...ADAPTIVE]);
  await page.goto(`${href}?tab=timeline`);
  await shoot(page, "24-case-timeline", [SIZES[1]]);
  await page.goto(`${href}/context`);
  await shoot(page, "25-case-context", [SIZES[1]]);
  await page.goto(href);
  const cancel = page.getByRole("button", { name: "Cancel case" });
  await expect(cancel).toBeVisible();
  await cancel.click();
  const dialog = page.getByRole("dialog", { name: "Cancel this case?" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel("Reason")).toBeVisible();
  // Viewport (not full-page) capture: the modal is positioned in the viewport.
  await page.screenshot({ path: `${OUT}/26-cancel-dialog-1440.png` });
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden(); // the case is not cancelled by the screenshot journey
  await signOut(page);
});

test("screens: operations intake", async ({ page }) => {
  await signIn(page, "Synthetic Operations Officer", "/cases/new");
  await shoot(page, "30-intake");
  await page.getByRole("button", { name: /Submit synthetic/ }).click();
  await expect(page.getByText("Some fields need attention.")).toBeVisible();
  await shoot(page, "31-intake-errors", [SIZES[1]]);
  await signOut(page);
});

test("screens: administration", async ({ page }) => {
  await signIn(page, "Synthetic Platform Admin", "/");
  await shoot(page, "40-home-admin", [SIZES[1]]);
  await page.goto("/admin/sources");
  await shoot(page, "41-sources");
  await page.getByRole("link", { name: "SYNTH_SOURCE", exact: true }).click();
  await expect(page.getByRole("heading", { name: /^Source / })).toBeVisible();
  await shoot(page, "42-source-detail");
  await page.goto("/admin/sources/new");
  await shoot(page, "43-source-new", [SIZES[1]]);
  await page.goto("/admin/access/roles");
  await shoot(page, "44-roles");
  await page.goto("/admin/access/assignments");
  await shoot(page, "45-assignments");
  await page.goto("/admin/access/assignments?status=BOGUS");
  await shoot(page, "46-assignments-invalid", [SIZES[1]]);
  await page.goto("/admin/access/assignments");
  await page.getByRole("table", { name: "Role assignments" }).getByRole("link").first().click();
  await expect(page.getByRole("heading", { name: "Role assignment" })).toBeVisible();
  await shoot(page, "47-assignment-detail", [SIZES[1]]);
  await page.goto("/admin/access/assignments/new");
  await shoot(page, "48-grant-role", [SIZES[1]]);
  await page.goto("/admin/audit");
  await expect(page).toHaveURL(/forbidden/);
  await shoot(page, "49-forbidden", [SIZES[1]]);
  // collapsed sidebar rail
  await page.goto("/admin/sources");
  await page.getByRole("button", { name: /Collapse sidebar/ }).click();
  await shoot(page, "50-sidebar-collapsed", [SIZES[1]]);
  await page.getByRole("button", { name: /Expand sidebar/ }).click();
  await page.getByRole("button", { name: /^Account menu for/ }).click();
  await shoot(page, "51-account-menu", [SIZES[1]]);
  await page.keyboard.press("Escape");
  await signOut(page);
});

test("screens: audit and no-roles", async ({ page }) => {
  await signIn(page, "Synthetic Auditor", "/admin/audit");
  await shoot(page, "60-audit");
  await page.goto("/admin/audit?occurred_from=not-a-date");
  await shoot(page, "61-audit-invalid", [SIZES[1]]);
  await page.goto("/admin/audit/verify");
  await page.getByRole("button", { name: "Verify chain" }).click();
  await expect(page.getByTestId("verification-result")).toBeVisible();
  await shoot(page, "62-audit-verify");
  await signOut(page);
  await signIn(page, "Synthetic No Roles", "/");
  await shoot(page, "70-home-no-roles", [SIZES[1]]);
});
