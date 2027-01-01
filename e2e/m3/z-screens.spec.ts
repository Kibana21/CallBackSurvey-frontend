// Design-system G-8 for CP-03 Milestone 3 (and the Milestone 2 closure corrections): full-page
// screenshots of every new or materially changed screen, with populated, empty, validation,
// dialog, read-only and small-screen states, for visual review. Runs after the Milestone 3
// journeys so that cases, decisions and a published rule change exist. Files 200-259.
import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";
import { signIn, signOut } from "../helpers";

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
const INSURANCE = "Post-sale verification (synthetic)";
const SERVICE = "Service follow-up (synthetic)";
const RUN = Date.now().toString(36).toUpperCase();

/** Choose the option of a select whose text matches (options are chosen by their words). */
function pickOption(select: HTMLSelectElement | SVGElement | HTMLElement, pattern: string) {
  const el = select as HTMLSelectElement;
  const m = /^\/(.*)\/([a-z]*)$/.exec(pattern)!;
  const re = new RegExp(m[1]!, m[2]);
  const option = [...el.options].find((o) => re.test(o.text));
  if (!option) throw new Error(`no option matches ${pattern}`);
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")!.set!;
  setter.call(el, option.value);
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

async function shoot(page: Page, name: string, sizes: readonly { w: number; h: number }[] = SIZES) {
  for (const { w, h } of sizes) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForLoadState("networkidle");
    // A full-page capture draws the sticky header and sidebar where the page is scrolled to.
    // Capturing from the top shows the page as a person sees it when they open it.
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(page.locator("body")).not.toContainText("Next.js");
    await page.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}
const view = (page: Page, name: string) => page.screenshot({ path: `${OUT}/${name}-1440.png` });

test("screens: survey selection rules, checks and test examples (maker)", async ({ page }) => {
  await signIn(page, "Synthetic Survey Maker", "/selection");
  await expect(page.getByRole("heading", { name: "Survey selection", level: 1 })).toBeVisible();
  await shoot(page, "200-selection-programs", [...SIZES, ...ADAPTIVE]);
  await page.getByRole("link", { name: INSURANCE }).click();
  await expect(page.getByRole("table", { name: "Test examples" })).toBeVisible();
  await shoot(page, "201-selection-rules-live", [...SIZES, ...ADAPTIVE]);
  // A draft being edited: conditions open, then a rule without a test example.
  await page.goto("/selection");
  await page.getByRole("link", { name: SERVICE }).click();
  await page.getByRole("button", { name: "Create new draft from this version" }).click();
  await expect(page.getByRole("button", { name: "Add rule" })).toBeVisible();
  await page.getByRole("button", { name: "Edit conditions" }).first().click();
  await shoot(page, "202-selection-draft-conditions", [...SIZES, ADAPTIVE[0]]);
  await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Add rule" }).click();
  await page.getByLabel("Name of rule 3").fill("Billing requests");
  await page.getByLabel("Customer field or earlier answer").selectOption({ label: "Category" });
  await page.getByLabel("Value").selectOption("BILLING");
  await shoot(page, "203-selection-new-rule", [SIZES[1]]);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("button", { name: /to fix$/ })).toBeVisible();
  await page.getByRole("button", { name: /to fix$/ }).click();
  await shoot(page, "204-selection-checks-must-fix", [SIZES[1], SIZES[0]]);
  await page.getByRole("button", { name: "Submit for approval" }).click();
  await expect(page.getByRole("dialog", { name: "Submit for approval?" })).toContainText(
    "Must fix",
  );
  await view(page, "205-selection-submit-blocked");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Add example" }).click();
  const example = page.getByRole("dialog", { name: "Add a test example" });
  await example.getByLabel("Name of the example").fill("Billing request");
  await example.getByLabel("Category").selectOption("BILLING");
  await example.getByLabel("Previous satisfaction score").fill("8");
  await view(page, "206-selection-add-example");
  await example.getByRole("button", { name: "Suggest from the rules" }).click();
  await expect(example.getByText("The rules as saved give:")).toBeVisible();
  await view(page, "207-selection-add-example-result");
  // The author's own choice, different from what the rules give: said plainly before saving.
  await example
    .getByLabel("What should happen")
    .selectOption({ label: "The case waits for review" });
  await expect(example.getByText(/You have chosen something different/)).toBeVisible();
  await view(page, "207b-selection-add-example-own-expectation");
  await example.getByRole("button", { name: "Suggest from the rules" }).click();
  await expect(example.getByText(/Keep this only if it is what should happen/)).toBeVisible();
  await example.getByRole("button", { name: "Add example" }).click();
  await expect(page.getByRole("button", { name: /to fix$/ })).toHaveCount(0);
  await expect(page.getByRole("row", { name: /Billing request/ })).toContainText("Passes");
  await page.getByRole("button", { name: "More options" }).click();
  await shoot(page, "208-selection-draft-ready-more-options", [SIZES[1]]);
  await page.getByRole("button", { name: "Submit for approval" }).click();
  await expect(page.getByRole("dialog", { name: "Submit for approval?" })).toBeVisible();
  await expect(page.getByRole("dialog")).not.toContainText("Must fix");
  await view(page, "209-selection-submit-dialog");
  await page.keyboard.press("Escape");
  // Try an example: before, a selected survey, a waiting case and a customer that does not fit.
  await page.getByRole("link", { name: "Try an example" }).click();
  await expect(page.getByRole("heading", { name: "Try an example" })).toBeVisible();
  await shoot(page, "210-simulator-start", [SIZES[1]]);
  await page.getByLabel("Saved example").evaluate(pickOption, String(/two rules apply/));
  await page.getByRole("button", { name: "Show which survey" }).click();
  await expect(page.getByText(/This customer would receive/)).toBeVisible();
  await shoot(page, "211-simulator-selected", [...SIZES, ...ADAPTIVE]);
  await page
    .getByLabel("Saved example")
    .evaluate(pickOption, String(/Previous score not provided/));
  await page.getByRole("button", { name: "Show which survey" }).click();
  await expect(page.getByText("This case would wait for review.")).toBeVisible();
  await shoot(page, "212-simulator-waiting", [SIZES[1], ADAPTIVE[1]]);
  await page.getByLabel("Ticket reference").fill("");
  await page.getByRole("button", { name: "Show which survey" }).click();
  await expect(page.getByText(/does not fit the program’s customer fields/)).toBeVisible();
  await shoot(page, "213-simulator-customer-invalid", [SIZES[1]]);
  // Tidy up: the draft is discarded with the ordinary command.
  await page.getByRole("link", { name: "Back to the rules" }).click();
  await page.getByRole("button", { name: "Discard draft" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Discard draft" }).click();
  await expect(page.getByText("Live", { exact: true }).first()).toBeVisible();
  // A program that has never been live: no rules yet, submitted with the program.
  await page.goto("/setup/programs");
  await page.getByRole("button", { name: "New program" }).click();
  const create = page.getByRole("dialog");
  await create.getByRole("textbox").first().fill(`Screens program ${RUN} (synthetic)`);
  await create.getByRole("button", { name: /^Create/ }).click();
  await expect(page.getByRole("heading", { name: /Screens program/, level: 1 })).toBeVisible();
  await page.goto("/selection");
  await page.getByRole("link", { name: /Screens program/ }).click();
  await expect(page.getByText("No rules yet.")).toBeVisible();
  await shoot(page, "214-selection-empty-new-program", [SIZES[1], ADAPTIVE[1]]);
  await signOut(page);
});

test("screens: Milestone 2 corrections in Survey Studio (maker)", async ({ page }) => {
  await signIn(page, "Synthetic Survey Maker", "/studio");
  await page.getByRole("link", { name: "Show unused items" }).click();
  await expect(page.getByRole("link", { name: "Hide unused items" })).toBeVisible();
  await shoot(page, "220-studio-with-unused", [SIZES[1]]);
  await page.goto("/studio");
  await page.getByRole("link", { name: /Post-sale verification — detailed/ }).click();
  await page.getByRole("tab", { name: "Preview" }).click();
  await expect(page.getByText(/questions asked/)).toBeVisible();
  await page.getByLabel("Product type").selectOption("ILP");
  await page.getByLabel("Replacement policy").selectOption("yes");
  await page.getByLabel("Selected client").selectOption("yes");
  await page.getByLabel("Premium amount").fill("60000.00");
  await page.getByRole("button", { name: "Update preview" }).click();
  await expect(page.getByRole("region", { name: /Enhanced verification questions/ })).toBeVisible();
  await shoot(page, "221-preview-all-modules-apply", [...SIZES, ...ADAPTIVE]);
  for (const [event, file] of [
    ["CONSENT_REFUSED", "222-preview-consent-refused"],
    ["WRONG_NUMBER", "223-preview-wrong-number"],
    ["OPT_OUT", "224-preview-opt-out"],
    ["HUMAN_HANDOFF", "225-preview-handover"],
  ] as const) {
    await page.getByLabel("What the customer does").selectOption(event);
    await page.getByRole("button", { name: "Update preview" }).click();
    await expect(page.getByText("The survey is not completed.", { exact: true })).toBeVisible();
    await shoot(page, file, [SIZES[1]]);
  }
  await page.getByLabel("What the customer does").selectOption("CALLBACK_REQUEST");
  await page.getByLabel("When").evaluate(pickOption, String(/Told the value can fall/));
  await page.getByRole("button", { name: "Update preview" }).click();
  await expect(page.getByText(/asked to be called back/)).toBeVisible();
  await shoot(page, "226-preview-callback-midway", [SIZES[1], ADAPTIVE[1]]);
  // Unsaved changes: Preview and the Routing picture say so and offer to save.
  await page.getByRole("button", { name: "Create new draft from this version" }).click();
  await expect(page.getByRole("button", { name: "Add question" }).first()).toBeVisible();
  await page.getByRole("button", { name: "Add question" }).first().click();
  await page.getByLabel("Question wording").fill("Is there anything you would like to add?");
  await page.getByRole("tab", { name: "Preview" }).click();
  await expect(page.getByText("Your latest changes are not shown.")).toBeVisible();
  await shoot(page, "227-preview-unsaved-notice", [SIZES[1], ADAPTIVE[0]]);
  await page.getByRole("tab", { name: "Routing picture" }).click();
  await expect(page.getByRole("button", { name: "Save and show" })).toBeVisible();
  await shoot(page, "228-routing-unsaved-notice", [SIZES[1]]);
  await page.getByRole("button", { name: "Save and show" }).click();
  await expect(page.getByText("Your latest changes are not shown.")).toHaveCount(0);
  await page.getByRole("tab", { name: "Questions" }).click();
  await page
    .getByRole("button", { name: /^Enhanced verification questions \(synthetic\), section/ })
    .click();
  await shoot(page, "229-section-settings-library-version", [SIZES[1], SIZES[0]]);
  await page.getByRole("button", { name: "Discard draft" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Discard draft" }).click();
  // Program setup: calculated fields with content, and the customer fields they read.
  await page.goto("/setup/programs");
  await page.getByRole("link", { name: INSURANCE }).click();
  await page.getByRole("link", { name: "Calculated fields" }).click();
  await expect(page.getByText("Risk profile").first()).toBeVisible();
  await shoot(page, "230-calculated-fields-populated", [...SIZES, ...ADAPTIVE]);
  await signOut(page);
});

test("screens: review, hold and withdraw (checker)", async ({ page }) => {
  await signIn(page, "Synthetic Survey Checker", "/approvals?view=decided");
  await page
    .getByRole("row", { name: /Survey selection/ })
    .first()
    .getByRole("link")
    .first()
    .click();
  await expect(page.getByRole("heading", { name: /Rules in this version/ })).toBeVisible();
  await shoot(page, "240-review-survey-selection", [...SIZES, ADAPTIVE[1]]);
  await page.goto("/studio");
  await page.getByRole("link", { name: /Service follow-up — priority/ }).click();
  await expect(page.getByRole("button", { name: "Stop using this version" })).toBeVisible();
  await shoot(page, "241-survey-live-checker-actions", [SIZES[1]]);
  await page.getByRole("button", { name: "Retire" }).click();
  await expect(page.getByRole("dialog", { name: /Retire this survey version/ })).toBeVisible();
  await view(page, "242-retire-dialog");
  await page.getByRole("dialog").getByLabel("Reason").selectOption("NO_LONGER_USED");
  await page.getByRole("dialog").getByRole("button", { name: "Retire version" }).click();
  await expect(page.getByRole("dialog")).toContainText("cannot be retired yet");
  await view(page, "243-retire-refused-in-use");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Stop using this version" }).click();
  const stop = page.getByRole("dialog", { name: "Stop using this version" });
  await view(page, "244-stop-using-dialog-hold");
  await stop.getByText("Withdraw permanently", { exact: true }).click();
  await view(page, "245-stop-using-dialog-withdraw");
  await stop.getByRole("button", { name: "Withdraw permanently" }).click();
  await expect(stop).toContainText("Choose a reason.");
  await view(page, "246-stop-using-dialog-validation");
  await stop.getByText("Put on hold", { exact: true }).click();
  await stop.getByLabel("Reason").selectOption("INCORRECT_CONTENT");
  await stop.getByLabel("Explain for the record").fill("Question 2 wording is wrong (synthetic).");
  await stop.getByRole("button", { name: "Put on hold" }).click();
  await expect(page.getByText(/On hold since/)).toBeVisible();
  // AC-F005-052: the hold is shown beside the status it does not change.
  await expect(page.getByText("Live", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("On hold · not in use", { exact: true })).toBeVisible();
  await expect(page.getByText(/is live, currently on hold, and cannot be edited/)).toBeVisible();
  await shoot(page, "247-survey-on-hold", [...SIZES, ADAPTIVE[1]]);
  await page.getByRole("link", { name: "See the cases it affects" }).click();
  // The review page itself, not the page being left or its loading state.
  await page.waitForURL(/\/approvals\//);
  await expect(page.getByRole("heading", { name: /^Review/, level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Release hold" })).toBeVisible();
  // The decided review is worded as a record; the current status is beside the title.
  await expect(page.getByText("Live", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("On hold · not in use", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What was reviewed" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "What you are approving" })).toHaveCount(0);
  await expect(page.getByText("First version: nothing was live before it.")).toBeVisible();
  await expect(page.getByText(/This is the record of the review/)).toBeVisible();
  await shoot(page, "248-review-on-hold-checker", [SIZES[1]]);
  await signOut(page);
});

test("screens: case explanation, assignment and the held version (supervisor)", async ({
  page,
}) => {
  await signIn(page, "Synthetic Supervisor", "/cases");
  await page.getByRole("button", { name: "Re-check waiting cases" }).click();
  await expect(page.getByRole("dialog", { name: "Re-check waiting cases" })).toBeVisible();
  await view(page, "250-recheck-dialog");
  await page.keyboard.press("Escape");
  await page
    .getByRole("link", { name: /^M3-DET-/ })
    .first()
    .click();
  const why = page.getByRole("region", { name: "Why this survey" });
  await expect(why).toContainText("Selected by rule 2");
  await shoot(page, "251-case-why-assigned", [...SIZES, ...ADAPTIVE]);
  await page.getByRole("button", { name: /Show condition detail/ }).click();
  await expect(why).toContainText("This view was recorded in the audit log.");
  await shoot(page, "252-case-why-detail", [SIZES[1], ADAPTIVE[1]]);
  await page.getByRole("button", { name: "Reassign survey" }).click();
  const dialog = page.getByRole("dialog", { name: "Reassign this case" });
  await dialog.getByText("Choose a survey", { exact: true }).click();
  await view(page, "253-reassign-dialog");
  await dialog.getByRole("button", { name: "Reassign", exact: true }).click();
  await expect(dialog).toContainText("Choose a survey.");
  await view(page, "254-reassign-dialog-validation");
  await page.keyboard.press("Escape");
  await page.goto("/cases");
  await page
    .getByRole("link", { name: /^M3-BLK-/ })
    .first()
    .click();
  await expect(page.getByText(/The selected survey is on hold/).first()).toBeVisible();
  await shoot(page, "255-case-waiting-survey-on-hold", [SIZES[1], ADAPTIVE[1]]);
  await page.goto("/cases");
  await page
    .getByRole("link", { name: /^M3-HLD-/ })
    .first()
    .click();
  await expect(page.getByText(/The survey version this case uses is on hold/)).toBeVisible();
  await shoot(page, "256-case-pinned-version-on-hold", [...SIZES, ADAPTIVE[1]]);
  await page.goto("/cases");
  await page
    .getByRole("link", { name: /^M3-WAIT-/ })
    .first()
    .click();
  await page.getByRole("button", { name: /Assignment history/ }).click();
  await shoot(page, "257-case-assignment-history", [SIZES[1]]);
  await page.goto("/studio");
  await page.getByRole("link", { name: /Service follow-up — priority/ }).click();
  await page.getByRole("link", { name: "See the cases it affects" }).click();
  await expect(page.getByRole("table", { name: "Open cases that use this version" })).toBeVisible();
  await shoot(page, "258-review-affected-cases", [...SIZES, ADAPTIVE[1]]);
  await signOut(page);
  // Leave the world as the journeys expect it: the hold is released.
  await signIn(page, "Synthetic Survey Checker", "/studio");
  await page.getByRole("link", { name: /Service follow-up — priority/ }).click();
  await page.getByRole("button", { name: "Release hold" }).click();
  const release = page.getByRole("dialog", { name: "Release the hold?" });
  await view(page, "259-release-hold-dialog");
  await release.getByLabel("Why it is released").fill("Screens captured (synthetic).");
  await release.getByRole("button", { name: "Release hold" }).click();
  await expect(page.getByText("The hold is released.")).toBeVisible();
  await signOut(page);
});
