// Covers AC-F003-016 / TC-F003-016 (and AC-F002-016, AC-F003-003/004/006/007/011/013/014/015
// end-to-end): schema-generated manual intake for two different programs, worklist, masked
// detail, audited context view, timeline, keyboard-only cancellation, source administration,
// navigation gating and axe (serious/critical = 0) on every CP-02 screen. Synthetic data only.
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { primaryNav, signIn, signOut } from "./helpers";

const OPS = "Synthetic Operations Officer";
const SUPERVISOR = "Synthetic Supervisor";
const ADMIN = "Synthetic Platform Admin";
const REVIEWER = "Synthetic Compliance Reviewer";
const RUN = Date.now().toString(36).toUpperCase();

async function assertAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(serious.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
}

async function chooseProgram(page: Page, code: string) {
  const select = page.locator("select#program");
  const value = await select.locator("option", { hasText: code }).getAttribute("value");
  await select.selectOption(value!);
}

test.describe.serial("CP-02 callback cases", () => {
  let insuranceCase = "";
  let followUpCase = "";

  test("operations officer submits two different programs through the generated form", async ({
    page,
  }) => {
    await signIn(page, OPS, "/cases");
    await expect(primaryNav(page).getByRole("link", { name: "Callback cases" })).toBeVisible();
    await expect(
      primaryNav(page).getByRole("link", { name: "New synthetic intake" }),
    ).toBeVisible();
    await expect(primaryNav(page).getByRole("link", { name: "Source systems" })).toBeVisible();
    await assertAccessible(page);

    await primaryNav(page).getByRole("link", { name: "New synthetic intake" }).click();
    await expect(
      page.getByRole("heading", { name: "New synthetic callback request" }),
    ).toBeVisible();
    await chooseProgram(page, "POST_SALE_VERIFICATION");
    await expect(page.getByRole("group", { name: "Premium" })).toBeVisible();
    await assertAccessible(page);
    // client-side guidance before any request is sent
    await page.getByRole("button", { name: /Submit synthetic/ }).click();
    await expect(page.getByText("Some fields need attention.")).toBeVisible();

    await page.getByLabel(/External reference/).fill(`E2E-INS-${RUN}`);
    await page.getByLabel(/Phone number/).fill("+6580000001");
    await page.getByLabel(/Customer name/).fill("Synthetic E2E Customer");
    await page.getByLabel(/Policy or application reference/).fill("SYN-E2E-0001");
    await page.getByLabel(/Product type/).selectOption("ILP");
    await page.getByLabel(/Sales channel/).selectOption("NFTF");
    await page.getByLabel(/Premium amount/).fill("800.10");
    await page.getByLabel(/Currency/).selectOption("SGD");
    await page.getByLabel(/Payment frequency/).selectOption("MONTHLY");
    await page.getByLabel(/Purchase date/).fill("2026-12-01");
    await page.getByLabel("Replacement policy").check();
    await page.getByRole("button", { name: /Submit synthetic/ }).click();
    await page.waitForURL(/\/cases\/[0-9a-f-]{36}$/);
    insuranceCase = page.url().split("/").pop()!;
    await expect(page.getByRole("heading", { name: `Case E2E-INS-${RUN}` })).toBeVisible();
    await expect(page.getByText("Ready for callback", { exact: true })).toBeVisible();
    // masked: no protected value is visible to an operations officer
    await expect(page.getByText("Synthetic E2E Customer")).toHaveCount(0);
    await expect(page.getByText("800.10")).toHaveCount(0);
    await expect(page.getByText("Protected").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Show full context" })).toHaveCount(0);
    await assertAccessible(page);

    await page.goto("/cases/new");
    await chooseProgram(page, "SERVICE_FOLLOW_UP");
    await expect(page.getByRole("group", { name: "Service request" })).toBeVisible();
    await page.getByLabel(/External reference/).fill(`E2E-SFU-${RUN}`);
    await page.getByLabel(/Display name/).fill("Synthetic Follow-up");
    await page.getByLabel(/Ticket reference/).fill("SR-12345");
    await page.getByLabel(/Category/).selectOption("DELIVERY");
    await page.getByLabel(/Closed at/).fill("2026-12-30T16:30");
    // minItems 1: the generated form starts with one topic row
    await expect(page.getByRole("group", { name: /Topics \(1 of at most 3\)/ })).toBeVisible();
    await page.getByRole("combobox", { name: /^Topic \(required\)/ }).selectOption("SATISFACTION");
    await page.getByLabel(/Campaign code/).fill("SYN_E2E");
    await page.getByRole("button", { name: /Submit synthetic/ }).click();
    await page.waitForURL(/\/cases\/[0-9a-f-]{36}$/);
    followUpCase = page.url().split("/").pop()!;
    await expect(
      page.getByText("Waiting for survey assignment — this case cannot start."),
    ).toBeVisible();
    await expect(page.getByText("SYN_E2E")).toBeVisible(); // the only INTERNAL field, in clear

    await page.goto("/cases");
    await expect(page.getByRole("link", { name: `E2E-INS-${RUN}` })).toBeVisible();
    await page.getByLabel("Status").selectOption("PENDING_ASSIGNMENT");
    await page.getByRole("button", { name: "Apply filters" }).click();
    await expect(page.getByRole("link", { name: `E2E-SFU-${RUN}` })).toBeVisible();
    await expect(page.getByRole("link", { name: `E2E-INS-${RUN}` })).toHaveCount(0);
    await signOut(page);
  });

  test("supervisor views audited context, timeline and cancels with the keyboard", async ({
    page,
  }) => {
    await signIn(page, SUPERVISOR, `/cases/${insuranceCase}`);
    await page.getByRole("link", { name: "Show full context" }).click();
    await expect(page.getByText("Synthetic E2E Customer")).toBeVisible();
    await expect(page.getByText("800.10")).toBeVisible(); // decimal string verbatim
    await expect(page.getByText(/recorded in the audit log/)).toBeVisible();
    await assertAccessible(page);

    await page.goto(`/cases/${insuranceCase}?tab=timeline`);
    await expect(page.getByRole("list", { name: "Case timeline" })).toContainText(
      "CALLBACK_REQUEST_ACCEPTED",
    );
    await expect(page.getByRole("list", { name: "Case timeline" })).toContainText("CASE_ASSIGNED");
    await assertAccessible(page);

    await page.goto(`/cases/${insuranceCase}`);
    const open = page.getByRole("button", { name: "Cancel case" });
    await open.focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Cancel this case?" });
    await expect(dialog).toBeVisible();
    await assertAccessible(page);
    await page.keyboard.press("Tab"); // reason select
    await page.getByLabel("Reason").selectOption("DATA_CORRECTION_RESUBMITTED");
    await page.getByRole("button", { name: "Confirm cancellation" }).focus();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("status").filter({ hasText: "The case was cancelled." }),
    ).toBeVisible();
    await expect(page.getByText(/COMPLETED · DATA_CORRECTION_RESUBMITTED/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Cancel case" })).toHaveCount(0);
    await page.goto(`/cases/${insuranceCase}?tab=timeline`);
    await expect(page.getByRole("list", { name: "Case timeline" })).toContainText(
      "Ready for callback → Cancelled",
    );
    await signOut(page);
  });

  test("platform administrator manages the source registry", async ({ page }) => {
    await signIn(page, ADMIN, "/admin/sources");
    await expect(page.getByRole("link", { name: "SYNTH_SOURCE", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Callback cases" })).toHaveCount(0);
    await assertAccessible(page);
    await page.getByRole("link", { name: "Register source" }).click();
    await page.getByLabel("Source code").fill(`SYNTH_E2E_${RUN}`);
    await page.getByLabel(/Manual/).check();
    await page.getByLabel(/Program grants/).fill("SERVICE_FOLLOW_UP/SG");
    await assertAccessible(page);
    await page.getByRole("button", { name: "Register source" }).click();
    await page.waitForURL(/\/admin\/sources\/[0-9a-f-]{36}$/);
    await expect(page.getByRole("heading", { name: `Source SYNTH_E2E_${RUN}` })).toBeVisible();
    await expect(page.getByText("Active", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Disable source" }).click();
    await expect(page.getByText("Disabled", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Enable source" })).toBeVisible();
    await signOut(page);
  });

  test("reviewer cannot use manual intake or read context; unknown case is not found", async ({
    page,
  }) => {
    await signIn(page, REVIEWER, "/cases");
    await expect(page.getByRole("link", { name: "New synthetic intake" })).toHaveCount(0);
    await page.goto("/cases/new");
    await expect(page).toHaveURL(/\/forbidden/);
    await page.goto(`/cases/${followUpCase}/context`);
    await expect(page.getByRole("heading", { name: /not found/i })).toBeVisible();
    await page.goto("/cases/00000000-0000-4000-8000-000000000000");
    await expect(page.getByRole("heading", { name: /not found/i })).toBeVisible();
    await signOut(page);
  });
});
