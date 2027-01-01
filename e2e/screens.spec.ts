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
    // A full-page capture draws the sticky header and sidebar where the page is scrolled to.
    // Capturing from the top shows the page as a person sees it when they open it.
    await page.evaluate(() => window.scrollTo(0, 0));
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
    .filter({ hasText: "Waiting for survey assignment" })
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

// CP-03 Milestone 1 screens (G-8). program-setup.spec.ts has already published version 2 of the
// synthetic service follow-up program and left a draft (version 3) in place.
test("screens: program setup (maker)", async ({ page }) => {
  await signIn(page, "Synthetic Survey Maker", "/setup/programs");
  await shoot(page, "80-programs", [...SIZES, ...ADAPTIVE]);
  await page.getByRole("button", { name: "New program" }).click();
  await expect(page.getByRole("dialog", { name: "New program" })).toBeVisible();
  await page.screenshot({ path: `${OUT}/81-new-program-dialog-1440.png` });
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Service follow-up (synthetic)" }).click();
  await expect(page.getByText("Draft", { exact: true }).first()).toBeVisible();
  await shoot(page, "82-program-overview-draft", [...SIZES, ...ADAPTIVE]);
  await page.getByRole("link", { name: "Customer fields" }).click();
  await page.getByRole("button", { name: /Ticket reference/ }).click();
  await shoot(page, "83-customer-fields-draft", [...SIZES, ...ADAPTIVE]);
  // A draft with a problem: the plain-language check that links to the field.
  await page.getByRole("button", { name: "Add field" }).click();
  await page.getByLabel("Label shown to authors").fill("");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();
  await expect(page.getByRole("button", { name: /Must fix/ }).first()).toBeVisible();
  await shoot(page, "84-customer-fields-checks", [SIZES[1]]);
  await page.getByRole("button", { name: "Submit for approval" }).click();
  await expect(page.getByRole("dialog", { name: "Submit for approval?" })).toContainText(
    "Must fix",
  );
  await page.screenshot({ path: `${OUT}/85-submit-dialog-blocked-1440.png` });
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: /New field|needs a label/ })
    .first()
    .click();
  await page.getByLabel("Label shown to authors").fill("Follow-up notes code");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("button", { name: /Must fix/ })).toHaveCount(0);
  await page.getByRole("link", { name: "History" }).click();
  await shoot(page, "86-program-history");
  await page
    .getByRole("table", { name: "Version history" })
    .getByRole("row")
    .filter({ hasText: "Live" })
    .getByRole("link", { name: "Changes" })
    .click();
  await expect(page.getByRole("heading", { name: /What changed ·/ })).toBeVisible();
  await shoot(page, "87-program-history-changes", [...SIZES, ...ADAPTIVE]);
  await page
    .getByRole("table", { name: "Version history" })
    .getByRole("row")
    .filter({ hasText: "Replaced" })
    .getByRole("link", { name: "Open" })
    .click();
  await expect(page.getByText(/is replaced and cannot be edited/)).toBeVisible();
  await shoot(page, "88-program-readonly-replaced", [SIZES[1]]);
  // Submit the draft so that the approver's screens have something waiting.
  await page.getByRole("link", { name: "Open the draft" }).click();
  await page.getByRole("button", { name: "Submit for approval" }).click();
  const dialog = page.getByRole("dialog", { name: "Submit for approval?" });
  await expect(dialog.getByRole("checkbox").first()).toBeVisible();
  await page.screenshot({ path: `${OUT}/89-submit-dialog-1440.png` });
  for (const box of await dialog.getByRole("checkbox").all()) await box.check();
  await dialog.getByLabel("What changed?").fill("Add a follow-up notes code");
  await dialog.getByRole("button", { name: "Submit for approval" }).click();
  await expect(page.getByText("Waiting for approval", { exact: true }).first()).toBeVisible();
  await shoot(page, "90-program-waiting", [SIZES[1]]);
  await page.goto("/approvals");
  await page
    .getByRole("row")
    .filter({ hasText: "Service follow-up" })
    .getByRole("link", { name: /^Review/ })
    .click();
  await shoot(page, "91-review-own-submission", [SIZES[1]]);
  await signOut(page);
});

test("screens: approvals (checker)", async ({ page }) => {
  await signIn(page, "Synthetic Survey Checker", "/approvals");
  await shoot(page, "92-approvals-inbox", [...SIZES, ...ADAPTIVE]);
  await page.goto("/approvals?view=decided");
  await shoot(page, "93-approvals-decided", [SIZES[1]]);
  await page.goto("/approvals");
  await page
    .getByRole("row")
    .filter({ hasText: "Service follow-up" })
    .getByRole("link", { name: /^Review/ })
    .click();
  await shoot(page, "94-review", [...SIZES, ...ADAPTIVE]);
  await page.getByRole("button", { name: /Technical details/ }).click();
  await shoot(page, "95-review-technical-details", [SIZES[1]]);
  await page.getByRole("button", { name: "Return to author" }).click();
  const returning = page.getByRole("dialog", { name: "Return to the author?" });
  await returning.getByRole("button", { name: "Return version" }).click();
  await expect(returning.getByRole("alert")).toContainText("Enter a reason");
  await page.screenshot({ path: `${OUT}/96-return-dialog-1440.png` });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Approve" }).click();
  await page.getByRole("dialog", { name: "Approve this version?" }).getByRole("checkbox").check();
  await page.screenshot({ path: `${OUT}/97-approve-dialog-1440.png` });
  await page.getByRole("button", { name: "Approve version" }).click();
  await expect(page.getByText("Approved – not yet live", { exact: true }).first()).toBeVisible();
  await shoot(page, "98-review-approved", [SIZES[1]]);
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("dialog", { name: "Make this version live?" })).toBeVisible();
  await page.screenshot({ path: `${OUT}/99-publish-dialog-1440.png` });
  await page.keyboard.press("Escape");
  await page.goto("/approvals");
  await shoot(page, "100-approvals-ready-to-go-live", [SIZES[1]]);
  await page.goto("/setup/programs/00000000-0000-4000-8000-000000000000");
  await shoot(page, "101-program-not-found", [SIZES[1]]);
  await signOut(page);
  await signIn(page, "Synthetic Auditor", "/approvals?view=decided");
  await shoot(page, "102-approvals-auditor-readonly", [SIZES[1]]);
});

// CP-03 Milestone 2 screens (G-8): Survey Studio, Module library, conversation styles and
// calculated fields, with their empty, validation, dialog and small-screen read-only states.
const PSV_SURVEY = /Post-sale verification — general/;
const SCREENS_SURVEY = "Screens survey (synthetic)";

test("screens: survey studio, live survey (maker)", async ({ page }) => {
  await signIn(page, "Synthetic Survey Maker", "/studio");
  await expect(page.getByRole("heading", { name: "Survey Studio", level: 1 })).toBeVisible();
  await shoot(page, "110-studio-surveys", [...SIZES, ...ADAPTIVE]);
  await page.getByRole("button", { name: "New survey" }).click();
  await expect(page.getByRole("dialog", { name: "New survey" })).toBeVisible();
  await page.screenshot({ path: `${OUT}/111-new-survey-dialog-1440.png` });
  await page.keyboard.press("Escape");
  await page.goto("/studio?tab=styles");
  await expect(page.getByRole("link", { name: /Standard callback/ })).toBeVisible();
  await shoot(page, "112-studio-styles");
  await page.goto("/studio");
  await page.getByRole("link", { name: PSV_SURVEY }).click();
  await expect(page.getByRole("heading", { name: PSV_SURVEY, level: 1 })).toBeVisible();
  await shoot(page, "113-survey-questions-live", [...SIZES, ...ADAPTIVE]);
  await page.getByRole("button", { name: /^Product understanding \(synthetic\), section/ }).click();
  await shoot(page, "114-survey-section-readonly", [SIZES[1], ADAPTIVE[1]]);
  for (const [tab, name, sizes] of [
    ["Conversation", "115-survey-conversation", SIZES],
    ["Customer fields", "116-survey-customer-fields", SIZES],
    ["Evaluation", "117-survey-evaluation", SIZES],
    ["Routing picture", "118-survey-routing-picture", [...SIZES, ...ADAPTIVE]],
    ["Preview", "119-survey-preview", [...SIZES, ...ADAPTIVE]],
    ["History", "120-survey-history", SIZES],
  ] as const) {
    await page.getByRole("tab", { name: tab }).click();
    await expect(page.getByRole("tabpanel", { name: tab })).toBeVisible();
    if (tab === "Preview") await expect(page.getByText(/questions asked/)).toBeVisible();
    if (tab === "Routing picture")
      await expect(page.getByText(/ways through the conversation/)).toBeVisible();
    await shoot(page, name, sizes);
  }
  // The preview for a customer who cannot be verified ends early.
  await page.getByRole("tab", { name: "Preview" }).click();
  await page
    .getByLabel("Customer verification")
    .selectOption({ label: "The customer cannot be verified" });
  await page.getByRole("button", { name: "Update preview" }).click();
  await expect(page.getByText(/could not be verified/).first()).toBeVisible();
  await shoot(page, "121-survey-preview-unverified", [SIZES[1]]);
  await signOut(page);
});

test("screens: survey studio, draft editing (maker)", async ({ page }) => {
  await signIn(page, "Synthetic Survey Maker", "/studio");
  await page.getByRole("button", { name: "New survey" }).click();
  const create = page.getByRole("dialog", { name: "New survey" });
  await create.getByLabel("Survey name").fill(SCREENS_SURVEY);
  await create
    .getByLabel("Conversation style")
    .selectOption({ label: "Standard callback (synthetic)" });
  await create.getByRole("button", { name: "Create survey" }).click();
  await expect(page.getByRole("heading", { name: SCREENS_SURVEY, level: 1 })).toBeVisible();
  await shoot(page, "130-survey-draft-new", [...SIZES, ...ADAPTIVE]);
  await page.getByRole("button", { name: "Add question" }).first().click();
  await page.getByLabel("Question wording").fill("Did you receive your welcome pack?");
  await shoot(page, "131-question-editor-simple", [...SIZES, ...ADAPTIVE]);
  await page.getByRole("button", { name: "Add question" }).first().click();
  await page.getByLabel("Question wording").fill("How did you receive it?");
  await page
    .getByRole("group", { name: "Answer type" })
    .getByText("Single choice", { exact: true })
    .click();
  await page.getByLabel("Option 1").fill("By post");
  await page.getByLabel("When to ask").selectOption("when");
  await shoot(page, "132-question-editor-choice-condition", [SIZES[1]]);
  await page.getByRole("button", { name: "Change what happens next" }).click();
  await page.getByRole("button", { name: "Add a rule for an answer" }).click();
  await shoot(page, "133-question-editor-more-options", [SIZES[1], ADAPTIVE[0]]);
  // A draft with a problem: option 2 has no label. The checks say so in plain words.
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();
  await page.getByRole("button", { name: /to fix$/ }).click();
  await shoot(page, "134-survey-checks-must-fix", [SIZES[1]]);
  await page.getByRole("button", { name: "Submit for approval" }).click();
  await expect(page.getByRole("dialog", { name: "Submit for approval?" })).toContainText(
    "Must fix",
  );
  await page.screenshot({ path: `${OUT}/135-survey-submit-blocked-1440.png` });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /How did you receive it\?/ }).click();
  await page.getByLabel("Option 2").fill("By email");
  await page.getByRole("button", { name: "Insert from library" }).click();
  await expect(page.getByRole("list", { name: "Library modules" })).toBeVisible();
  await shoot(page, "136-insert-from-library", [SIZES[1]]);
  await page.getByRole("button", { name: "Insert Closing question (synthetic)" }).click();
  await page.getByRole("button", { name: /^Closing question \(synthetic\), section/ }).click();
  await shoot(page, "137-section-settings", [SIZES[1]]);
  await page.getByRole("button", { name: "Submit for approval" }).click();
  const submit = page.getByRole("dialog", { name: "Submit for approval?" });
  await expect(submit.getByLabel("What changed?")).toBeVisible();
  await expect(submit).not.toContainText("Must fix");
  await page.screenshot({ path: `${OUT}/138-survey-submit-dialog-1440.png` });
  for (const box of await submit.getByRole("checkbox").all()) await box.check();
  await submit.getByLabel("What changed?").fill("Screens survey");
  await submit.getByRole("button", { name: "Submit for approval" }).click();
  await expect(page.getByText("Waiting for approval", { exact: true }).first()).toBeVisible();
  await shoot(page, "139-survey-waiting", [SIZES[1], ADAPTIVE[1]]);
  await signOut(page);
});

test("screens: module library, conversation style, calculated fields (maker)", async ({ page }) => {
  await signIn(page, "Synthetic Survey Maker", "/library");
  await expect(page.getByRole("heading", { name: "Module library", level: 1 })).toBeVisible();
  await shoot(page, "150-library", [...SIZES, ...ADAPTIVE]);
  await page.getByRole("link", { name: /Replacement declaration/ }).click();
  await expect(
    page.getByRole("heading", { name: /Replacement declaration/, level: 1 }),
  ).toBeVisible();
  await shoot(page, "151-module-live", [...SIZES, ...ADAPTIVE]);
  await page.goto("/library");
  await page.getByRole("button", { name: "New module" }).click();
  const dialog = page.getByRole("dialog", { name: "New library module" });
  await expect(dialog).toBeVisible();
  await page.screenshot({ path: `${OUT}/152-new-module-dialog-1440.png` });
  await dialog.getByRole("textbox").first().fill("Screens module (synthetic)");
  await dialog.getByRole("button", { name: /^Create/ }).click();
  await expect(
    page.getByRole("heading", { name: "Screens module (synthetic)", level: 1 }),
  ).toBeVisible();
  await shoot(page, "153-module-draft-empty", [SIZES[1]]);
  await page.goto("/studio?tab=styles");
  await page.getByRole("link", { name: /Standard callback/ }).click();
  await expect(page.getByRole("heading", { name: /Standard callback/, level: 1 })).toBeVisible();
  await shoot(page, "154-style-live", [...SIZES, ...ADAPTIVE]);
  await page.goto("/setup/programs");
  await page.getByRole("link", { name: "Service follow-up (synthetic)" }).click();
  await page.getByRole("link", { name: "Calculated fields" }).click();
  await expect(
    page
      .getByRole("list", { name: "Calculated fields" })
      .or(page.getByText(/calculated field/i).first())
      .first(),
  ).toBeVisible();
  await shoot(page, "155-calculated-fields", [...SIZES, ...ADAPTIVE]);
  await signOut(page);
});

test("screens: survey review (checker)", async ({ page }) => {
  await signIn(page, "Synthetic Survey Checker", "/approvals");
  await shoot(page, "160-approvals-with-survey", [SIZES[1]]);
  await page
    .getByRole("row")
    .filter({ hasText: SCREENS_SURVEY })
    .getByRole("link", { name: /^Review/ })
    .click();
  await expect(page.getByRole("heading", { name: "What you are approving" })).toBeVisible();
  await shoot(page, "161-survey-review", [...SIZES, ...ADAPTIVE]);
  await page.getByRole("link", { name: "Open read-only" }).click();
  await expect(page.getByRole("heading", { name: SCREENS_SURVEY, level: 1 })).toBeVisible();
  await shoot(page, "162-survey-open-read-only", [SIZES[1]]);
  await signOut(page);
});
