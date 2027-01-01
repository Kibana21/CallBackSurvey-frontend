// Covers the Milestone 1 walkthrough end to end in a real browser (CP-03C): AC-F004-004, -034,
// -047 (review and publish steps, on a program release), -048, -050, -051, -070, -080 and the
// owner-refinement criteria AC-F004-081, -082, -087, -088 (walkthrough count recorded), -089;
// AC-F005-043. Axe serious/critical = 0 and zero CSP violations on every screen visited.
// Synthetic data only. Runs before screens.spec.ts, which captures the same screens.
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "./fixtures";
import { primaryNav, signIn, signOut } from "./helpers";

const MAKER = "Synthetic Survey Maker";
const CHECKER = "Synthetic Survey Checker";
const OPS = "Synthetic Operations Officer";
const ADMIN = "Synthetic Platform Admin";
const PROGRAM = "Service follow-up (synthetic)";
const RUN = Date.now().toString(36).toUpperCase();
// Internal vocabulary that business users must never see outside "Technical details".
const INTERNAL =
  /PENDING_APPROVAL|SUPERSEDED|ASSIGNMENT_RULE_SET|STAGING|x-classification|content_hash/;

async function assertAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(serious.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`))).toEqual([]);
}

/** Required actions of the walkthrough (a click, a key activation, or one completed field). */
const actions: string[] = [];
const act = async (label: string, run: () => Promise<unknown>) => {
  actions.push(label);
  await run();
};

test.describe.serial("CP-03 Milestone 1: program setup and approvals", () => {
  test("maker adds a customer field and submits it for approval", async ({ page }) => {
    await signIn(page, MAKER, "/");
    const nav = primaryNav(page);
    await expect(nav.getByRole("link", { name: "Programs" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Approvals" })).toBeVisible();
    // Milestone 2: the maker also sees the authoring screens (navigation.md).
    await expect(nav.getByRole("link", { name: "Survey Studio" })).toBeVisible();
    await act("open Programs", () => nav.getByRole("link", { name: "Programs" }).click());
    await expect(page.getByRole("heading", { name: "Programs", level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "New program" })).toBeVisible();
    await assertAccessible(page);

    await act("open the program", () => page.getByRole("link", { name: PROGRAM }).click());
    await expect(page.getByRole("heading", { name: PROGRAM })).toBeVisible();
    await expect(page.getByText("Live", { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/Version 1 is live and cannot be edited/)).toBeVisible();
    await expect(page.getByLabel("What this program is for")).toBeDisabled();
    await assertAccessible(page);

    await act("create a draft", () =>
      page.getByRole("button", { name: "Create new draft from this version" }).click(),
    );
    await page.waitForURL(/\/setup\/programs\/[0-9a-f-]{36}\/fields$/);
    await expect(page.getByText("Draft", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Version 2", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /Display name/ })).toBeVisible();
    await assertAccessible(page);

    await act("Add field", () => page.getByRole("button", { name: "Add field" }).click());
    await expect(page.getByLabel("Label shown to authors")).toBeFocused();
    await act("type the label", () =>
      page.getByLabel("Label shown to authors").fill("Preferred contact window"),
    );
    await act("choose the type", () => page.getByLabel("Type").selectOption("CHOICE"));
    await act("type the choices", () =>
      page.getByLabel("Choices").fill("MORNING\nAFTERNOON\nEVENING"),
    );
    await act("choose the data protection label", () =>
      page.getByLabel("Data protection label").selectOption("INTERNAL"),
    );
    await expect(page.getByLabel("Optional")).toBeChecked();
    // Submitting is not offered while there are unsaved changes.
    await expect(page.getByRole("button", { name: "Submit for approval" })).toBeDisabled();
    await act("Save draft", () => page.getByRole("button", { name: "Save draft" }).click());
    await expect(page.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();
    await expect(page.getByRole("button", { name: /Preferred contact window/ })).toBeVisible();
    await assertAccessible(page);
    expect(await page.locator("main").innerText()).not.toMatch(INTERNAL);

    await act("Submit for approval", () =>
      page.getByRole("button", { name: "Submit for approval" }).click(),
    );
    const dialog = page.getByRole("dialog", { name: "Submit for approval?" });
    await expect(dialog.getByText(/Items that need your acceptance/)).toBeVisible();
    await assertAccessible(page);
    const boxes = dialog.getByRole("checkbox");
    const count = await boxes.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) await act("accept an item", () => boxes.nth(i).check());
    await act("type what changed", () =>
      dialog.getByLabel("What changed?").fill("Add the preferred contact window"),
    );
    await act("confirm", () => dialog.getByRole("button", { name: "Submit for approval" }).click());
    await expect(page.getByRole("status").filter({ hasText: "Sent for approval." })).toBeVisible();
    await expect(page.getByText("Waiting for approval", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Add field" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Cancel submission" })).toBeVisible();

    // The author sees their submission in Approvals but cannot approve it.
    await nav.getByRole("link", { name: "Approvals" }).click();
    await page.getByRole("link", { name: /^Review/ }).click();
    await expect(
      page.getByText("You edited this version, so you cannot approve it."),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Approve" })).toHaveCount(0);
    await assertAccessible(page);
    await signOut(page);
  });

  test("checker reviews, approves and publishes", async ({ page }) => {
    await signIn(page, CHECKER, "/");
    await act("open Approvals", () =>
      primaryNav(page).getByRole("link", { name: "Approvals" }).click(),
    );
    await expect(page.getByRole("heading", { name: "Approvals", level: 1 })).toBeVisible();
    const row = page.getByRole("row").filter({ hasText: PROGRAM });
    await expect(row).toContainText("Program release");
    await expect(row).toContainText("Waiting for approval");
    await assertAccessible(page);
    await act("Review", () => row.getByRole("link", { name: /^Review/ }).click());
    await expect(page.getByRole("heading", { name: `Review · ${PROGRAM}` })).toBeVisible();
    await expect(page.getByText(/not a production or compliance approval/)).toBeVisible();
    await expect(page.getByText("1 added · 0 changed · 0 removed")).toBeVisible();
    await expect(page.getByText(/Customer fields › Preferred contact window/)).toBeVisible();
    await expect(
      page.getByText("Add the preferred contact window", { exact: false }),
    ).toBeVisible();
    // Identifiers stay inside the closed "Technical details" group.
    const technical = page.getByRole("button", { name: /Technical details/ });
    await expect(technical).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByText("Content fingerprint:")).toBeHidden();
    expect(await page.locator("main").innerText()).not.toMatch(INTERNAL);
    await assertAccessible(page);

    await act("Approve", () => page.getByRole("button", { name: "Approve" }).click());
    const approve = page.getByRole("dialog", { name: "Approve this version?" });
    await assertAccessible(page);
    await act("tick I reviewed", () => approve.getByRole("checkbox").check());
    await act("Approve version", () =>
      approve.getByRole("button", { name: "Approve version" }).click(),
    );
    await expect(page.getByRole("status").filter({ hasText: "Approved." })).toBeVisible();
    await expect(page.getByText("Approved – not yet live", { exact: true }).first()).toBeVisible();

    await act("Publish", () => page.getByRole("button", { name: "Publish" }).click());
    const publish = page.getByRole("dialog", { name: "Make this version live?" });
    await act("Make this version live", () =>
      publish.getByRole("button", { name: "Make this version live" }).click(),
    );
    await expect(
      page.getByRole("status").filter({ hasText: "This version is now live." }),
    ).toBeVisible();
    await expect(page.getByText("Live", { exact: true }).first()).toBeVisible();

    // History: version 2 live, version 1 replaced, and what changed between them.
    await page.getByRole("link", { name: "Open read-only" }).click();
    await page.getByRole("link", { name: "History" }).click();
    const history = page.getByRole("table", { name: "Version history" });
    await expect(history.getByRole("row").nth(1)).toContainText("Live");
    await expect(history.getByRole("row").nth(2)).toContainText("Replaced");
    await history.getByRole("row").nth(1).getByRole("link", { name: "Changes" }).click();
    await expect(page.getByText("What changed · version 1 → version 2")).toBeVisible();
    await expect(page.getByText(/Customer fields › Preferred contact window/)).toBeVisible();
    await assertAccessible(page);
    // A checker reads program setup but cannot edit it.
    await expect(page.getByRole("button", { name: /Create new draft/ })).toHaveCount(0);
    await signOut(page);

    mkdirSync(".local", { recursive: true });
    writeFileSync(
      ".local/m1-walkthrough-actions.json",
      JSON.stringify({ required_actions: actions.length, actions }, null, 2),
    );
  });

  test("a request using the new field is accepted; business status labels are shown", async ({
    page,
  }) => {
    await signIn(page, OPS, "/cases/new");
    const select = page.locator("select#program");
    const value = await select
      .locator("option", { hasText: "SERVICE_FOLLOW_UP" })
      .getAttribute("value");
    await select.selectOption(value!);
    await page.getByLabel(/External reference/).fill(`E2E-M1-${RUN}`);
    await page.getByLabel(/Display name/).fill("Synthetic Follow-up");
    await page.getByLabel(/Ticket reference/).fill("SR-54321");
    await page.getByLabel(/Category/).selectOption("BILLING");
    await page.getByLabel(/Closed at/).fill("2026-12-30T16:30");
    await page.getByRole("combobox", { name: /^Topic \(required\)/ }).selectOption("SATISFACTION");
    await page.getByLabel(/Campaign code/).fill("SYN_M1");
    // The field published a moment ago is part of the generated form, with no code change.
    await page.getByLabel(/Preferred contact window/).selectOption("EVENING");
    await page.getByRole("button", { name: /Submit synthetic/ }).click();
    await page.waitForURL(/\/cases\/[0-9a-f-]{36}$/);
    await expect(
      page.getByText("Waiting for survey assignment — this case cannot start."),
    ).toBeVisible();
    await expect(page.getByText("EVENING")).toBeVisible(); // INTERNAL field, shown in clear
    const text = await page.locator("main").innerText();
    expect(text).not.toMatch(/PENDING_ASSIGNMENT|NO_DEFAULT_SURVEY|NO_ACTIVE_SURVEY_VERSION/);
    await page.goto("/cases");
    const list = await page.getByRole("table", { name: "Callback cases" }).innerText();
    expect(list).toContain("Waiting for survey assignment");
    expect(list).not.toMatch(/PENDING_ASSIGNMENT|\bREADY\b/);
    // Operations can read program setup and approvals, and cannot change either.
    await page.goto("/setup/programs");
    await expect(page.getByRole("button", { name: "New program" })).toHaveCount(0);
    await page.getByRole("link", { name: PROGRAM }).click();
    await expect(page.getByRole("button", { name: /Create new draft/ })).toHaveCount(0);
    await signOut(page);
  });

  test("navigation and direct URLs are gated by responsibility", async ({ page }) => {
    await signIn(page, ADMIN, "/");
    await expect(primaryNav(page).getByRole("link", { name: "Approvals" })).toHaveCount(0);
    await expect(primaryNav(page).getByRole("link", { name: "Programs" })).toHaveCount(0);
    await expect(primaryNav(page).getByRole("link", { name: "Survey Studio" })).toHaveCount(0);
    await expect(primaryNav(page).getByRole("link", { name: "Module library" })).toHaveCount(0);
    // Milestone 2: the authoring screens exist and are gated the same way.
    for (const path of ["/setup/programs", "/approvals", "/studio", "/library"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/forbidden/);
    }
    await page.goto("/survey-selection"); // Milestone 3: not delivered, so it does not exist
    await expect(page.getByRole("heading", { name: /not found/i })).toBeVisible();
    await page.goto("/"); // the not-found page has no account menu
    await signOut(page);
  });

  test("a small screen presents the editor as read-only content (F-7)", async ({ page }) => {
    await signIn(page, MAKER, "/setup/programs");
    await page.getByRole("link", { name: PROGRAM }).click();
    await page.getByRole("button", { name: "Create new draft from this version" }).click();
    await page.waitForURL(/\/fields$/);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByText(/shown read-only on a small screen/)).toBeVisible();
    await page.getByRole("button", { name: /Campaign code/ }).click();
    await expect(page.getByLabel("Label shown to authors")).toBeDisabled();
    for (const name of ["Add field", "Save draft", "Remove field", "Submit for approval"])
      await expect(page.getByRole("button", { name })).toHaveCount(0);
    const enabled = await page
      .locator("main")
      .locator("input:not([disabled]), select:not([disabled]), textarea:not([disabled])")
      .count();
    expect(enabled).toBe(0);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await assertAccessible(page);
    await page.goto("/approvals");
    await expect(page.getByRole("heading", { name: "Approvals", level: 1 })).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
    // Leave the draft in place: screens.spec.ts captures the editor states from it.
    await signOut(page);
  });

  test("an approved version with no review record can be found and published", async ({ page }) => {
    const PSV = "Post-sale verification (synthetic)";
    // The author is told up front why another version cannot be submitted yet.
    await signIn(page, MAKER, "/setup/programs");
    await page.getByRole("link", { name: PSV }).click();
    await page.getByRole("button", { name: "Create new draft from this version" }).click();
    await page.waitForURL(/\/fields$/);
    await expect(page.getByText("Version 2 is approved and waiting to go live.")).toBeVisible();
    await page.getByRole("button", { name: "Submit for approval" }).click();
    const dialog = page.getByRole("dialog", { name: "Submit for approval?" });
    await expect(dialog.getByRole("checkbox").first()).toBeVisible();
    for (const box of await dialog.getByRole("checkbox").all()) await box.check();
    await dialog.getByLabel("What changed?").fill("No change");
    await dialog.getByRole("button", { name: "Submit for approval" }).click();
    await expect(dialog.getByRole("alert")).toContainText(
      "An approver must decide on it or publish",
    );
    await page.keyboard.press("Escape");
    await signOut(page);

    await signIn(page, CHECKER, "/approvals");
    // An approver opening the author's draft is told why nothing can be edited there.
    await page.goto("/setup/programs");
    await page.getByRole("link", { name: PSV }).click();
    await expect(page.getByText("You can view this draft but not change it.")).toBeVisible();
    await expect(page.getByText(/Approvals once the author has submitted it/)).toBeVisible();
    await expect(page.getByText(/Needs your acceptance/)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Submit for approval" })).toHaveCount(0);
    await page.goto("/approvals");
    const row = page.getByRole("row").filter({ hasText: PSV });
    await expect(row).toContainText("Approved – not yet live");
    await assertAccessible(page);
    await row.getByRole("link", { name: /^Publish/ }).click();
    await expect(
      page.getByText(/Version 2 is approved – not yet live and cannot be edited/),
    ).toBeVisible();
    await page.getByRole("button", { name: "Publish" }).click();
    await page
      .getByRole("dialog", { name: "Make this version live?" })
      .getByRole("button", { name: "Make this version live" })
      .click();
    await expect(
      page.getByRole("status").filter({ hasText: "This version is now live." }),
    ).toBeVisible();
    await page.goto("/approvals");
    await expect(page.getByRole("row").filter({ hasText: PSV })).toHaveCount(0);
    await signOut(page);

    // With version 2 live, the author's draft can now be submitted.
    await signIn(page, MAKER, "/setup/programs");
    await page.getByRole("link", { name: PSV }).click();
    await expect(page.getByText("Version 2 is approved and waiting to go live.")).toHaveCount(0);
    await page.getByRole("button", { name: "Submit for approval" }).click();
    await expect(dialog.getByRole("checkbox").first()).toBeVisible();
    for (const box of await dialog.getByRole("checkbox").all()) await box.check();
    await dialog.getByLabel("What changed?").fill("Resubmitted after version 2 went live");
    await dialog.getByRole("button", { name: "Submit for approval" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Sent for approval." })).toBeVisible();
    await signOut(page);
  });
});
