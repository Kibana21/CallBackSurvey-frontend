// CP-03 Milestone 3 closure and Milestone 4 journeys in a real browser (owner instruction of
// 1 Jan 2027). Runs after e2e/m3/selection.spec.ts, on the world it leaves behind.
//
// Covers AC-F005-014 (an expected result is the author's own; an intentional mismatch is shown
// with its explanation and blocks Submit; changing rules leaves saved expectations untouched),
// AC-F005-038 (e) (where sending systems may name a
// survey, a test example with a survey outside the list is required and can be written),
// AC-F005-027 (the simulator with repeating groups entered in the schema-driven form) and the
// owner's decision 3.5 (what the rules select, whether it can be used now, what happens).
// Axe serious/critical = 0 and zero CSP violations on every screen visited. Synthetic data only.
import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "../fixtures";
import { signIn, signOut } from "../helpers";

const MAKER = "Synthetic Survey Maker";
const CHECKER = "Synthetic Survey Checker";
const OPS = "Synthetic Operations Officer";
const INSURANCE = "Post-sale verification (synthetic)";
const OUT = ".local/screenshots";
const GENERAL = "Post-sale verification — general (synthetic)";
const DETAILED = "Post-sale verification — detailed (synthetic)";
const INTERNAL =
  /RULE_MATCH|RULE_INPUT_UNKNOWN|UNKNOWN_BLOCKED|NOT_EVALUATED|on_unknown|rule_document|allowed_survey_codes|JSON|PENDING_ASSIGNMENT|REQUEST_REJECTED|derived:|input:\//;

async function assertAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(serious.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`))).toEqual([]);
}
const noInternalWords = async (page: Page) =>
  expect(await page.locator("main").innerText()).not.toMatch(INTERNAL);

async function shoot(page: Page, name: string, widths: number[] = [1280, 1440, 1920]) {
  for (const w of widths) {
    await page.setViewportSize({ width: w, height: w === 390 ? 844 : 900 });
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}
const view = (page: Page, name: string) => page.screenshot({ path: `${OUT}/${name}-1440.png` });

async function openInsuranceRules(page: Page) {
  await page.goto("/selection");
  await page.getByRole("link", { name: INSURANCE }).click();
  await expect(
    page.getByRole("heading", { name: `Survey selection · ${INSURANCE}` }),
  ).toBeVisible();
}
const examples = (page: Page) => page.getByRole("table", { name: "Test examples" });
const byLabel = (select: Locator, label: RegExp) =>
  select.evaluate((el, source) => {
    const s = el as HTMLSelectElement;
    const option = [...s.options].find((o) => new RegExp(source).test(o.text));
    if (!option) throw new Error(`no option matches ${source}`);
    return option.value;
  }, label.source);
const pick = async (select: Locator, label: RegExp) =>
  select.selectOption(await byLabel(select, label));

test.describe.serial("CP-03 Milestone 3 closure: survey selection", () => {
  test("an expected result is the author's own: a mismatch is explained and blocks Submit", async ({
    page,
  }) => {
    await signIn(page, MAKER, "/selection");
    await openInsuranceRules(page);
    await page.getByRole("button", { name: "Create new draft from this version" }).click();
    await expect(page.getByRole("button", { name: "Add rule" })).toBeVisible();

    // A synthetic customer with a High risk profile, and an expectation that is wrong on purpose.
    await page.getByRole("button", { name: "Add example" }).click();
    const dialog = page.getByRole("dialog", { name: "Add a test example" });
    await dialog.getByLabel("Name of the example").fill("High risk, general expected on purpose");
    await dialog.getByLabel("Selected client").selectOption("yes");
    await dialog.getByLabel("Premium amount").fill("60000.00");
    // The rules may be asked for a suggestion; it is shown, and only fills the choice in.
    await dialog.getByRole("button", { name: "Suggest from the rules" }).click();
    await expect(dialog.getByText("The rules as saved give:")).toBeVisible();
    await expect(dialog).toContainText(`${DETAILED} · rule 2`);
    await expect(dialog.getByText(/Keep this only if it is what should happen/)).toBeVisible();
    // The author states something else.
    await pick(dialog.getByLabel("What should happen"), /general \(synthetic\)/);
    await expect(dialog.getByText(/You have chosen something different/)).toBeVisible();
    await assertAccessible(page);
    await view(page, "261-selection-example-own-expectation");
    await dialog.getByRole("button", { name: "Add example" }).click();

    const mine = examples(page).getByRole("row", {
      name: /High risk, general expected on purpose/,
    });
    await expect(mine).toContainText("Fails");
    await expect(mine).toContainText(
      `You expect ${GENERAL}. The rules select ${DETAILED} · rule 2.`,
    );
    await expect(page.getByRole("button", { name: "1 thing to fix" })).toBeVisible();
    await noInternalWords(page);
    await assertAccessible(page);
    await shoot(page, "262-selection-example-fails-explained", [1280, 1440, 1920, 1024]);
    // A failing example blocks Submit.
    await page.getByRole("button", { name: "Submit for approval" }).click();
    const submit = page.getByRole("dialog", { name: "Submit for approval?" });
    await expect(submit).toContainText("Must fix");
    await expect(submit).toContainText("A test example does not give the result you expect");
    await view(page, "263-selection-submit-blocked-by-example");
    await page.keyboard.press("Escape");

    // The rules change: rule 2 is switched off. No saved expectation is rewritten.
    const highRisk = page.getByRole("region", { name: "Rule 2" });
    await highRisk.getByRole("checkbox").uncheck();
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByText("Draft saved.")).toBeVisible();
    const fixture = examples(page).getByRole("row", { name: /High risk profile, face to face/ });
    await expect(fixture.getByRole("combobox")).toHaveValue("PSV_DETAILED"); // as it was saved
    await expect(fixture).toContainText("by rule 2");
    await expect(fixture).toContainText("Fails");
    await expect(fixture).toContainText(`You expect ${DETAILED} · rule 2. The rules select`);
    await expect(mine.getByRole("combobox")).toHaveValue("PSV_GENERAL"); // untouched as well
    await shoot(page, "264-selection-rules-changed-expectations-kept", [1440]);
    // The rule is switched on again and the author corrects their own expectation by hand.
    await highRisk.getByRole("checkbox").check();
    await pick(mine.getByRole("combobox"), /detailed \(synthetic\)/);
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByText("Draft saved.")).toBeVisible();
    await expect(mine).toContainText("Passes");
    await expect(fixture).toContainText("Passes");
    await expect(page.getByRole("button", { name: /to fix$/ })).toHaveCount(0);
    // Confirmed and possible overlaps are told apart.
    const checks = page.locator('section[aria-labelledby="sel-checks"]');
    await expect(checks).toContainText("May both apply:");
    await expect(checks).toContainText("no test example is required");
    // Submit; the approver sees every example with what it should give and what the rules gave.
    await page.getByRole("button", { name: "Submit for approval" }).click();
    const send = page.getByRole("dialog", { name: "Submit for approval?" });
    await expect(send.getByText(/need your acceptance/).first()).toBeVisible();
    for (const box of await send.getByRole("checkbox").all()) await box.check();
    await send.getByLabel("What changed?").fill("Adds a test example for a High risk customer.");
    await send.getByRole("button", { name: "Submit for approval" }).click();
    await expect(page.getByText(/Sent for approval/)).toBeVisible();
    await signOut(page);

    await signIn(page, CHECKER, "/approvals");
    await page
      .getByRole("row", { name: /Survey selection/ })
      .getByRole("link", { name: "Review" })
      .click();
    const evidence = page.getByRole("table", {
      name: /Test examples run when this version was submitted/,
    });
    const shown = evidence.getByRole("row", { name: /High risk, general expected on purpose/ });
    await expect(shown).toContainText("Passes");
    await expect(shown.getByRole("cell").nth(1)).toHaveText(DETAILED); // as its author set it
    await expect(shown.getByRole("cell").nth(2)).toContainText(`${DETAILED} · rule 2`);
    await noInternalWords(page);
    await assertAccessible(page);
    await shoot(page, "266-review-examples-expected-and-actual", [1280, 1440, 1920]);
    await page.getByRole("button", { name: "Approve" }).click();
    const approve = page.getByRole("dialog", { name: "Approve this version?" });
    await approve.getByRole("checkbox").check();
    await approve.getByRole("button", { name: "Approve version" }).click();
    await expect(page.getByText(/Approved\. It is not live yet/)).toBeVisible();
    await page.getByRole("button", { name: "Publish" }).click();
    await page.getByRole("button", { name: "Make this version live" }).click();
    await expect(page.getByText("This version is now live.")).toBeVisible();
    await signOut(page);
  });

  test("AC-F005-038 (e): where sending systems may name a survey, a refused-request example is required", async ({
    page,
  }) => {
    await signIn(page, MAKER, "/selection");
    await openInsuranceRules(page);
    await page.getByRole("button", { name: "Create new draft from this version" }).click();
    await expect(page.getByRole("button", { name: "Add rule" })).toBeVisible(); // the draft is open
    await page.getByRole("button", { name: "More options" }).click();
    // Pick-lists: only surveys that fit this program; the other program's surveys are not offered.
    const listed = page.getByRole("group", { name: "Also allow a supervisor to choose" });
    await expect(listed.getByText(/Post-sale verification — general/)).toBeVisible();
    await expect(listed.getByText(/Service follow-up/)).toHaveCount(0);
    const firstRule = page.getByRole("region", { name: "Rule 1" });
    const offered = await firstRule
      .getByLabel("Survey to select")
      .evaluate((el) => [...(el as HTMLSelectElement).options].map((o) => o.text));
    expect(offered.filter((o) => /Service follow-up/.test(o))).toEqual([]);
    expect(offered.filter((o) => /Post-sale verification/.test(o)).length).toBeGreaterThanOrEqual(
      4,
    );
    await shoot(page, "267-selection-pick-lists-fit-the-program", [1440]);

    await page.getByRole("checkbox", { name: /Allow external systems to choose a survey/ }).check();
    await page.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByRole("button", { name: "1 thing to fix" })).toBeVisible();
    await page.getByRole("button", { name: "1 thing to fix" }).click();
    await expect(
      page
        .getByText(
          "Add a test example in which a sending system names a survey that is not permitted.",
        )
        .first(),
    ).toBeVisible();
    await page.getByRole("button", { name: "Submit for approval" }).click();
    await expect(page.getByRole("dialog", { name: "Submit for approval?" })).toContainText(
      "Must fix",
    );
    await page.keyboard.press("Escape");

    // The example the check asks for can be written in the same dialog.
    await page.getByRole("button", { name: "Add example" }).click();
    const dialog = page.getByRole("dialog", { name: "Add a test example" });
    await dialog.getByLabel("Name of the example").fill("A survey outside the list is named");
    await pick(
      dialog.getByLabel("Survey named by the sending system"),
      /Service follow-up — standard.*not in this program/,
    );
    await dialog.getByLabel("What should happen").selectOption({ label: "The request is refused" });
    await view(page, "268-selection-example-refused-request");
    await dialog.getByRole("button", { name: "Add example" }).click();
    const row = examples(page).getByRole("row", { name: /A survey outside the list is named/ });
    await expect(row).toContainText("Passes");
    await expect(page.getByRole("button", { name: /to fix$/ })).toHaveCount(0);
    // What remains is an item the approver must accept, in words.
    await expect(page.getByRole("button", { name: /to review$/ })).toBeVisible();
    await expect(page.locator('section[aria-labelledby="sel-checks"]')).toContainText(
      "Sending systems are allowed to name a survey themselves",
    );
    await noInternalWords(page);
    await assertAccessible(page);
    // Left as it was: the draft is discarded with the ordinary command.
    await page.getByRole("button", { name: "Discard draft" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Discard draft" }).click();
    await expect(page.getByText("Live", { exact: true }).first()).toBeVisible();
    await signOut(page);
  });

  test("the simulator: repeating groups are entered, changed and removed", async ({ page }) => {
    await signIn(page, OPS, "/selection");
    await page.getByRole("link", { name: INSURANCE }).click();
    await page.getByRole("link", { name: "Try an example" }).click();
    const trace = page.getByRole("list", { name: "Rules, in the order checked" });
    const riders = page.getByRole("group", { name: /^Riders \(/ });
    const largeRider = () => trace.getByRole("listitem").filter({ hasText: "Large rider cover" });
    const run = () => page.getByRole("button", { name: "Show which survey" }).click();
    await expect(riders).toContainText("0 of at most 10");
    // An empty list: the rule about riders does not apply.
    await run();
    await expect(page.getByText(/because no rule applies/)).toBeVisible();
    await expect(largeRider()).toContainText("Does not apply");
    // Add a rider with a large amount: that rule applies and decides.
    await riders.getByRole("button", { name: "Add rider" }).click();
    await riders.getByLabel(/^Rider code/).fill("CI_RIDER");
    await riders.getByLabel(/^Sum assured/).fill("600000.00");
    await expect(riders).toContainText("1 of at most 10");
    await run();
    await expect(page.getByText(/This customer would receive: .*enhanced/)).toBeVisible();
    await expect(largeRider()).toContainText("Applies · used");
    await assertAccessible(page);
    await shoot(page, "269-simulator-repeating-group", [1280, 1440, 1920, 1024, 390]);
    // Change the amount: the rule no longer applies.
    await riders.getByLabel(/^Sum assured/).fill("1000.00");
    await run();
    await expect(largeRider()).toContainText("Does not apply");
    // A second rider whose amount was not provided: the rule cannot decide and is skipped.
    await riders.getByRole("button", { name: "Add rider" }).click();
    await riders
      .getByLabel(/^Rider code/)
      .nth(1)
      .fill("HOSP_RIDER");
    await run();
    await expect(largeRider()).toContainText("Skipped · information missing");
    await expect(page.getByText(/because no rule applies/)).toBeVisible();
    // Remove the first rider, then the other: back to an empty list.
    await riders.getByRole("button", { name: "Remove Rider 1" }).click();
    await expect(riders.getByLabel(/^Rider code/)).toHaveValue("HOSP_RIDER");
    await riders.getByRole("button", { name: "Remove Rider 1" }).click();
    await expect(riders).toContainText("0 of at most 10");
    await run();
    await expect(largeRider()).toContainText("Does not apply");
    // A rider that does not fit the field's format is refused by the service, not guessed.
    await riders.getByRole("button", { name: "Add rider" }).click();
    await riders.getByLabel(/^Rider code/).fill("not a code");
    await run();
    await expect(page.getByText(/does not fit the program’s customer fields/)).toBeVisible();
    await noInternalWords(page);
    await signOut(page);
  });

  test("a survey on hold: what the rules select, whether it can be used, what happens", async ({
    page,
  }) => {
    await signIn(page, CHECKER, "/studio");
    await page.getByRole("link", { name: /Post-sale verification — remote sale/ }).click();
    await page.getByRole("button", { name: "Stop using this version" }).click();
    const stop = page.getByRole("dialog", { name: "Stop using this version" });
    await stop.getByLabel("Reason").selectOption("SYNTHETIC_TEST");
    await stop.getByLabel("Explain for the record").fill("Synthetic hold for the closure journey.");
    await stop.getByRole("button", { name: "Put on hold" }).click();
    await expect(page.getByText(/On hold since/)).toBeVisible();
    await signOut(page);

    await signIn(page, OPS, "/selection");
    await page.getByRole("link", { name: INSURANCE }).click();
    // The rules are still right: the example passes, and says its survey cannot be used now.
    const example = examples(page)
      .getByRole("row", { name: /^Remote investment-linked sale\b/ })
      .first();
    await expect(example).toContainText("Passes");
    await expect(example).toContainText(
      "The selected survey is on hold: a new case would wait for assignment.",
    );
    await shoot(page, "270-selection-example-passes-survey-on-hold", [1440]);
    await page.getByRole("link", { name: "Try an example" }).click();
    await pick(page.getByLabel("Saved example"), /^Remote investment-linked sale$/);
    await page.getByRole("button", { name: "Show which survey" }).click();
    const result = page.getByRole("region", { name: /Result/ });
    await expect(result).toContainText("This case would wait for assignment.");
    await expect(result).toContainText(/The rules select:.*remote sale.*\(rule 1 applies\)/);
    await expect(result).toContainText(/Can it be used now: no\. The selected survey is on hold/);
    await expect(result).toContainText(/What happens: the case waits/);
    await expect(result).toContainText("This saved example should give:");
    await noInternalWords(page);
    await assertAccessible(page);
    await shoot(page, "271-simulator-survey-on-hold", [1280, 1440, 1920, 390]);
    await signOut(page);

    await signIn(page, CHECKER, "/studio");
    await page.getByRole("link", { name: /Post-sale verification — remote sale/ }).click();
    await page.getByRole("button", { name: "Release hold" }).click();
    const release = page.getByRole("dialog", { name: "Release the hold?" });
    await release.getByLabel("Why it is released").fill("Synthetic journey finished.");
    await release.getByRole("button", { name: "Release hold" }).click();
    await expect(page.getByText("The hold is released.")).toBeVisible();
    await signOut(page);
  });
});
