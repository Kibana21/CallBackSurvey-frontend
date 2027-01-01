// CP-03 Milestone 3 owner journeys in a real browser (CP-03H): AC-F005-026, -027, -041 (J8
// configure and simulate survey selection; J9 why a case received its survey), -033..-036 (hold,
// affected cases, release) and the owner's demonstration steps 1-8. Required-action counts are
// recorded against the mockup targets in journeys.md. Axe serious/critical = 0 and zero CSP
// violations on every screen visited (fixture). Synthetic data only.
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "../fixtures";
import { primaryNav, signIn, signOut } from "../helpers";

const MAKER = "Synthetic Survey Maker";
const CHECKER = "Synthetic Survey Checker";
const OPS = "Synthetic Operations Officer";
const SUPERVISOR = "Synthetic Supervisor";
const RUN = Date.now().toString(36).toUpperCase();
const INSURANCE = "Post-sale verification (synthetic)";
const SERVICE = "Service follow-up (synthetic)";
// Internal vocabulary a business user must never need (outside "Technical details").
const INTERNAL =
  /RULE_MATCH|RULE_INPUT_UNKNOWN|UNKNOWN_BLOCKED|NOT_EVALUATED|on_unknown|rule_document|allowed_survey_codes|JSON|PENDING_ASSIGNMENT|derived:|input:\//;
// Mockup targets (06-ui-ux/mockups/cp-03/journeys.md, Journeys 8 and 9). A run that needs more
// actions than the target fails, except where a recorded difference is stated in the evidence.
const TARGET = {
  J8_rule: 6,
  J8_example: 3, // mockup: name, customer, expected result (opening and confirming not counted)
  J8_simulate: 2,
  J9_understand: 1,
  J9_detail: 1,
  J9_recheck: 3,
  J9_reassign: 5,
};
const counts: Record<string, string[]> = {};
const act = async (journey: string, label: string, run: () => Promise<unknown>) => {
  (counts[journey] ??= []).push(label);
  await run();
};
const finish = (journey: keyof typeof TARGET) => {
  writeFileSync(
    ".local/m3-journeys.json",
    JSON.stringify(
      Object.fromEntries(
        Object.entries(counts).map(([k, v]) => [k, { required_actions: v.length, actions: v }]),
      ),
      null,
      2,
    ),
  );
  expect(counts[journey]!.length, `${journey} required actions`).toBeLessThanOrEqual(
    TARGET[journey],
  );
};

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

async function assertAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(serious.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`))).toEqual([]);
}
async function noInternalWords(page: Page) {
  expect(await page.locator("main").innerText()).not.toMatch(INTERNAL);
}
async function chooseProgram(page: Page, code: string) {
  const select = page.locator("select#program");
  const value = await select.locator("option", { hasText: code }).getAttribute("value");
  await select.selectOption(value!);
}
async function submitFollowUp(page: Page, ref: string, score: string | null, topic: string) {
  await page.goto("/cases/new");
  await chooseProgram(page, "SERVICE_FOLLOW_UP");
  await page.getByLabel(/External reference/).fill(ref);
  await page.getByLabel(/Display name/).fill("Synthetic Follow-up");
  await page.getByLabel(/Ticket reference/).fill("SR-12345");
  await page.getByLabel(/Category/).selectOption("DELIVERY");
  await page.getByLabel(/Closed at/).fill("2026-12-30T16:30");
  await page.getByRole("combobox", { name: /^Topic \(required\)/ }).selectOption(topic);
  if (score !== null) await page.getByLabel(/Previous satisfaction score/).fill(score);
  await page.getByLabel(/Campaign code/).fill("SYN_E2E");
  await page.getByRole("button", { name: /Submit synthetic/ }).click();
  await page.waitForURL(/\/cases\/[0-9a-f-]{36}$/);
  return page.url().split("/").pop()!;
}
async function submitInsurance(
  page: Page,
  ref: string,
  o: { product: string; channel: string; amount: string; replacement: boolean; selected: boolean },
) {
  await page.goto("/cases/new");
  await chooseProgram(page, "POST_SALE_VERIFICATION");
  await page.getByLabel(/External reference/).fill(ref);
  await page.getByLabel(/Customer name/).fill("Synthetic E2E Customer");
  await page.getByLabel(/Policy or application reference/).fill("SYN-E2E-0001");
  await page.getByLabel(/Product type/).selectOption(o.product);
  await page.getByLabel(/Sales channel/).selectOption(o.channel);
  await page.getByLabel(/Premium amount/).fill(o.amount);
  await page.getByLabel(/Currency/).selectOption("SGD");
  await page.getByLabel(/Payment frequency/).selectOption("MONTHLY");
  await page.getByLabel(/Purchase date/).fill("2026-12-01");
  if (o.replacement) await page.getByLabel("Replacement policy").check();
  if (o.selected) await page.getByLabel("Selected client").check();
  await page.getByRole("button", { name: /Submit synthetic/ }).click();
  await page.waitForURL(/\/cases\/[0-9a-f-]{36}$/);
  return page.url().split("/").pop()!;
}
const why = (page: Page) => page.getByRole("region", { name: "Why this survey" });

test.describe.serial("CP-03 Milestone 3: survey selection and case assignment", () => {
  let waitingCase = "";
  let priorityCase = "";
  let heldCase = "";

  test.beforeAll(() => {
    // The survey selection fixtures (calculated fields, rules, test examples, conditional
    // modules and the survey variants) are loaded through the lifecycle services, after the
    // earlier journeys have run on the world they were written for.
    const backend = path.resolve(
      process.env.CALLBACKSURVEY_BACKEND_PATH ?? "../CallBackSurvey-backend",
    );
    execSync("env -u VIRTUAL_ENV uv run callbacksurvey test-db load-selection", {
      cwd: backend,
      env: { ...process.env, APP_ENV: "test" },
      stdio: "pipe",
    });
  });

  test("J8: add a rule and its test example, submit, approve and publish", async ({ page }) => {
    await signIn(page, MAKER, "/");
    await primaryNav(page).getByRole("link", { name: "Survey selection" }).click();
    await expect(page.getByRole("heading", { name: "Survey selection", level: 1 })).toBeVisible();
    await assertAccessible(page);
    await page.getByRole("link", { name: INSURANCE }).click();
    await expect(
      page.getByRole("heading", { name: `Survey selection · ${INSURANCE}` }),
    ).toBeVisible();
    // The live rules read as sentences, checked from the top, with their test examples.
    const rules = page.getByRole("list", { name: "Rules, in the order they are checked" });
    await expect(rules.getByRole("listitem")).toHaveCount(4);
    await expect(rules).toContainText(
      "If Product type is ILP and Sales channel is NFTF → select Post-sale verification — remote sale (synthetic).",
    );
    await expect(rules).toContainText("If Risk profile is High → select");
    await expect(page.getByRole("table", { name: "Test examples" })).toContainText("Passes");
    await noInternalWords(page);
    await assertAccessible(page);

    await page.getByRole("button", { name: "Create new draft from this version" }).click();
    await expect(page.getByText("Draft", { exact: true }).first()).toBeVisible();
    const before = await rules.getByRole("listitem").count();
    // J8, one rule with one condition: six actions.
    await act("J8_rule", "Add rule", () => page.getByRole("button", { name: "Add rule" }).click());
    await act("J8_rule", "type its name", () =>
      page.getByLabel(`Name of rule ${before + 1}`).fill("Whole-life plans"),
    );
    await act("J8_rule", "pick the customer field", () =>
      page.getByLabel("Customer field or earlier answer").selectOption({ label: "Product type" }),
    );
    await act("J8_rule", "pick the comparison", () =>
      page.getByLabel("Comparison").selectOption({ index: 0 }),
    );
    await act("J8_rule", "pick the value", () =>
      page.getByLabel("Value").selectOption("WHOLE_LIFE"),
    );
    const card = page.getByRole("region", { name: `Rule ${before + 1}` });
    await act("J8_rule", "pick the survey", () =>
      card.getByLabel("Survey to select").evaluate(pickOption, String(/detailed/)),
    );
    finish("J8_rule");
    await expect(card).toContainText("If Product type is WHOLE_LIFE → select");
    await expect(card.getByLabel("If information is missing")).toHaveValue("BLOCK"); // default
    await noInternalWords(page);
    await assertAccessible(page);

    // The rule needs a test example: name it, set the customer and say what should happen.
    // The mockup counts those three; opening the dialog and confirming it are recorded too.
    await page.getByRole("button", { name: "Add example" }).click();
    const dialog = page.getByRole("dialog", { name: "Add a test example" });
    await act("J8_example", "name it", () =>
      dialog.getByLabel("Name of the example").fill("Whole-life plan"),
    );
    await act("J8_example", "set the customer", () =>
      dialog.getByLabel("Product type").selectOption("WHOLE_LIFE"),
    );
    // The expected result is the author's own choice; nothing is filled in for them.
    await expect(dialog.getByLabel("What should happen")).toHaveValue("");
    await expect(dialog.getByRole("button", { name: "Add example" })).toBeDisabled();
    await act("J8_example", "choose what should happen", () =>
      dialog.getByLabel("What should happen").evaluate(pickOption, String(/detailed/)),
    );
    finish("J8_example");
    counts.J8_example_dialog = ["Add example (open the dialog)", "Add example (confirm)"];
    await dialog.getByRole("button", { name: "Add example" }).click();
    const examples = page.getByRole("table", { name: "Test examples" });
    await expect(examples.getByRole("row", { name: /Whole-life plan/ })).toContainText("Passes");
    await expect(page.getByRole("button", { name: /to fix$/ })).toHaveCount(0);

    // Submit: the items needing acceptance are listed in words.
    await page.getByRole("button", { name: "Submit for approval" }).click();
    const submit = page.getByRole("dialog", { name: "Submit for approval?" });
    await expect(submit).toBeVisible();
    await expect(submit.getByText(/All checks passed|need your acceptance/).first()).toBeVisible();
    await expect(submit).not.toContainText("Must fix");
    for (const box of await submit.getByRole("checkbox").all()) await box.check();
    await submit.getByLabel("What changed?").fill("Adds a rule for whole-life plans (synthetic).");
    await submit.getByRole("button", { name: "Submit for approval" }).click();
    await expect(page.getByText(/Sent for approval/)).toBeVisible();
    await signOut(page);

    await signIn(page, CHECKER, "/approvals");
    await page
      .getByRole("row", { name: /Survey selection/ })
      .getByRole("link", { name: "Review" })
      .click();
    await expect(page.getByRole("heading", { name: /Rules in this version/ })).toBeVisible();
    await expect(page.getByText("Whole-life plans: if Product type is WHOLE_LIFE")).toBeVisible();
    // The approver sees, for every example, what it should give and what the rules gave.
    const evidence = page.getByRole("table", {
      name: /Test examples run when this version was submitted/,
    });
    await expect(evidence.getByRole("columnheader", { name: "Should give" })).toBeVisible();
    await expect(evidence.getByRole("columnheader", { name: "Gave" })).toBeVisible();
    const shown = evidence.getByRole("row", { name: /Whole-life plan/ });
    await expect(shown).toContainText("Passes");
    await expect(shown.getByRole("cell").nth(1)).toContainText("detailed (synthetic)");
    await expect(shown.getByRole("cell").nth(2)).toContainText(
      `detailed (synthetic) · rule ${before + 1}`,
    );
    await noInternalWords(page);
    await assertAccessible(page);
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

  test("J8: try examples in the simulator (match, default, missing information)", async ({
    page,
  }) => {
    await signIn(page, OPS, "/selection");
    await page.getByRole("link", { name: INSURANCE }).click();
    await page.getByRole("link", { name: "Try an example" }).click();
    await expect(page.getByRole("heading", { name: "Try an example" })).toBeVisible();
    await expect(page.getByText("Synthetic data only.")).toBeVisible();
    await assertAccessible(page);
    // A saved example: one pick, one button.
    await act("J8_simulate", "pick a saved example", () =>
      page
        .getByLabel("Saved example")
        .evaluate(pickOption, String(/Remote investment-linked sale with a high risk profile/)),
    );
    await act("J8_simulate", "Show which survey", () =>
      page.getByRole("button", { name: "Show which survey" }).click(),
    );
    finish("J8_simulate");
    await expect(page.getByText(/This customer would receive: .*remote sale/)).toBeVisible();
    await expect(page.getByText("because rule 1 applies.")).toBeVisible();
    await expect(page.getByText("Risk profile = High")).toBeVisible();
    const trace = page.getByRole("list", { name: "Rules, in the order checked" });
    await expect(
      trace.getByRole("listitem").filter({ hasText: "Investment-linked" }),
    ).toContainText("Applies · used");
    await expect(
      trace.getByRole("listitem").filter({ hasText: "High risk profile" }),
    ).toContainText("Also applies · not used");
    await expect(trace).toContainText("you entered ILP");
    // Which sections of the selected survey this customer would be asked.
    await expect(page.getByText("Remote sale follow-up · Applies to this customer")).toBeVisible();
    await expect(
      page.getByText("Replacement declaration (synthetic) · Does not apply to this customer"),
    ).toBeVisible();
    await noInternalWords(page);
    await assertAccessible(page);
    // The default.
    await page.getByLabel("Saved example").selectOption({ label: "Ordinary sale" });
    await page.getByRole("button", { name: "Show which survey" }).click();
    await expect(page.getByText(/because no rule applies/)).toBeVisible();
    await expect(trace).toContainText("Used");
    // The new rule, entered by hand.
    await page.getByLabel("Product type").selectOption("WHOLE_LIFE");
    await page.getByRole("button", { name: "Show which survey" }).click();
    await expect(page.getByText("because rule 5 applies.")).toBeVisible();
    // Missing information in the other program: why the case would wait.
    await page.goto("/selection");
    await page.getByRole("link", { name: SERVICE }).click();
    await page.getByRole("link", { name: "Try an example" }).click();
    await page
      .getByLabel("Saved example")
      .evaluate(pickOption, String(/Previous score not provided/));
    await page.getByRole("button", { name: "Show which survey" }).click();
    await expect(page.getByText("This case would wait for review.")).toBeVisible();
    await expect(
      page.getByText(/Rule 1 cannot be decided because Follow-up priority was not provided/),
    ).toBeVisible();
    await expect(page.getByText("Follow-up priority = could not be worked out")).toBeVisible();
    await noInternalWords(page);
    await assertAccessible(page);
    // The simulator made no case.
    await page.goto("/cases?external_reference_id=Synthetic");
    await expect(page.getByRole("link", { name: /Whole-life/ })).toHaveCount(0);
    await signOut(page);
  });

  test("different synthetic customers receive different surveys at intake", async ({ page }) => {
    await signIn(page, OPS, "/cases/new");
    const cases: [string, Parameters<typeof submitInsurance>[2], RegExp][] = [
      [
        "GEN",
        { product: "PAR", channel: "F2F", amount: "800.00", replacement: false, selected: false },
        /general \(synthetic\)/,
      ],
      [
        "ILP",
        { product: "ILP", channel: "NFTF", amount: "800.00", replacement: false, selected: false },
        /remote sale \(synthetic\)/,
      ],
      [
        "ENH",
        { product: "PAR", channel: "F2F", amount: "800.00", replacement: true, selected: false },
        /enhanced \(synthetic\)/,
      ],
      [
        "DET",
        { product: "PAR", channel: "F2F", amount: "60000.00", replacement: false, selected: true },
        /detailed \(synthetic\)/,
      ],
    ];
    for (const [tag, customer, survey] of cases) {
      await submitInsurance(page, `M3-${tag}-${RUN}`, customer);
      await expect(page.getByText("Ready for callback", { exact: true })).toBeVisible();
      await expect(why(page).getByText(survey)).toBeVisible();
      await expect(why(page)).toContainText("this case keeps this version even if a newer one");
      await expect(why(page)).toContainText("Decided when the case arrived");
    }
    // The operations officer reads the summary; the protected detail is not offered.
    await expect(why(page)).toContainText("Selected by rule 2, High risk profile.");
    await expect(why(page)).toContainText("Condition-by-condition detail is protected.");
    await expect(page.getByRole("button", { name: /Show condition detail/ })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Reassign survey/ })).toHaveCount(0);
    await expect(page.getByText("60000.00")).toHaveCount(0);
    await noInternalWords(page);
    await assertAccessible(page);
    // The non-insurance program: its own fields, calculated field, rules and surveys.
    priorityCase = await submitFollowUp(page, `M3-PRI-${RUN}`, "3", "NEXT_STEPS");
    await expect(why(page).getByText(/Service follow-up — priority/)).toBeVisible();
    heldCase = await submitFollowUp(page, `M3-HLD-${RUN}`, "2", "SATISFACTION");
    await expect(why(page)).toContainText("Selected by rule 1, Priority follow-up.");
    waitingCase = await submitFollowUp(page, `M3-WAIT-${RUN}`, null, "SATISFACTION");
    await expect(
      page.getByText("Waiting for survey assignment — this case cannot start."),
    ).toBeVisible();
    await expect(why(page)).toContainText("No survey is assigned yet");
    await expect(why(page)).toContainText(
      "could not be decided because this information was not provided: Follow-up priority.",
    );
    await signOut(page);
  });

  test("J9: a supervisor understands, resolves a waiting case and reassigns", async ({ page }) => {
    await signIn(page, SUPERVISOR, "/cases");
    // J9: one action to understand why.
    await act("J9_understand", "open the case", () =>
      page.getByRole("link", { name: `M3-WAIT-${RUN}` }).click(),
    );
    finish("J9_understand");
    await expect(why(page)).toContainText("Rule 1, Priority follow-up, could not be decided");
    await expect(why(page)).toContainText("Survey selection version");
    await noInternalWords(page);
    await assertAccessible(page);
    // The protected detail: one more action, and the view is recorded.
    await act("J9_detail", "Show condition detail", () =>
      page.getByRole("button", { name: /Show condition detail/ }).click(),
    );
    finish("J9_detail");
    await expect(why(page)).toContainText("Follow-up priority = could not be worked out");
    await expect(why(page)).toContainText("This view was recorded in the audit log.");
    await expect(why(page)).toContainText("could not be worked out");
    await noInternalWords(page);
    // Re-check: three actions. It still selects nothing; that is a result, not an error.
    await act("J9_recheck", "Assign survey", () =>
      page.getByRole("button", { name: "Assign survey" }).click(),
    );
    const assign = page.getByRole("dialog", { name: "Assign a survey to this case" });
    await expect(assign.getByRole("radio", { name: "Re-check the rules" })).toBeChecked();
    await act("J9_recheck", "pick the reason", () =>
      assign.getByLabel("Why you are doing this").selectOption("RULES_PUBLISHED"),
    );
    await act("J9_recheck", "Re-check now", () =>
      assign.getByRole("button", { name: "Re-check now" }).click(),
    );
    finish("J9_recheck");
    await expect(page.getByText(/still select no survey/)).toBeVisible();
    await expect(page.getByText(/The case keeps waiting; the re-check was recorded/)).toBeVisible();
    await expect(page.getByText("Something went wrong")).toHaveCount(0);
    // Choose a survey: five actions.
    await act("J9_reassign", "Assign survey", () =>
      page.getByRole("button", { name: "Assign survey" }).click(),
    );
    await act("J9_reassign", "choose how", () =>
      assign.getByText("Choose a survey", { exact: true }).click(),
    );
    await act("J9_reassign", "pick the survey", () =>
      assign.getByLabel("Survey", { exact: true }).evaluate(pickOption, String(/standard/)),
    );
    await act("J9_reassign", "pick the reason", () =>
      assign.getByLabel("Why you are doing this").selectOption("OPERATIONAL_DECISION"),
    );
    await act("J9_reassign", "Assign", () =>
      assign.getByRole("button", { name: "Assign", exact: true }).click(),
    );
    finish("J9_reassign");
    await expect(page.getByText(/The case now uses Service follow-up — standard/)).toBeVisible();
    await expect(page.getByText("Ready for callback", { exact: true })).toBeVisible();
    await expect(why(page)).toContainText("Chosen by a supervisor");
    await page.getByRole("button", { name: /Assignment history/ }).click();
    await expect(why(page)).toContainText("Still waiting · decided when the case arrived");
    await expect(why(page)).toContainText("Still waiting · re-checked by a supervisor");
    // The protected detail of the earlier decision is not carried over to the new one.
    await expect(why(page)).not.toContainText("This view was recorded in the audit log.");
    await assertAccessible(page);
    // Reassignment before any call attempt; the earlier assignment stays in the history.
    await page.goto(`/cases/${priorityCase}`);
    await page.getByRole("button", { name: "Reassign survey" }).click();
    const reassign = page.getByRole("dialog", { name: "Reassign this case" });
    await reassign.getByText("Choose a survey", { exact: true }).click();
    await reassign.getByLabel("Survey", { exact: true }).evaluate(pickOption, String(/standard/));
    await reassign.getByLabel("Why you are doing this").selectOption("INCORRECT_ASSIGNMENT");
    await reassign.getByRole("button", { name: "Reassign", exact: true }).click();
    await expect(page.getByText(/The case now uses Service follow-up — standard/)).toBeVisible();
    await page.getByRole("button", { name: /Assignment history/ }).click();
    await expect(why(page)).toContainText("The case received the wrong survey");
    await page.goto(`/cases/${priorityCase}?tab=timeline`);
    await expect(page.getByRole("list", { name: "Case timeline" })).toContainText("CASE_ASSIGNED");
    // Bulk re-check is a deliberate supervisor action.
    await page.goto("/cases");
    await page.getByRole("button", { name: "Re-check waiting cases" }).click();
    const recheck = page.getByRole("dialog", { name: "Re-check waiting cases" });
    await recheck.getByLabel("Program").selectOption({ label: SERVICE });
    await recheck.getByLabel("Reason").selectOption("RULES_PUBLISHED");
    await recheck.getByRole("button", { name: "Re-check now" }).click();
    await expect(page.getByText(/re-checked|No case of this program is waiting/)).toBeVisible();
    await signOut(page);
    expect(waitingCase).not.toBe("");
  });

  test("a survey version is put on hold, affects its cases and is released", async ({ page }) => {
    await signIn(page, CHECKER, "/studio");
    await page.getByRole("link", { name: /Service follow-up — priority/ }).click();
    await page.getByRole("button", { name: "Stop using this version" }).click();
    const stop = page.getByRole("dialog", { name: "Stop using this version" });
    await expect(stop.getByRole("radio", { name: "Put on hold" })).toBeChecked();
    await stop.getByLabel("Reason").selectOption("DEFECT_FOUND");
    await stop.getByLabel("Explain for the record").fill("Synthetic hold for the walkthrough.");
    await assertAccessible(page);
    await stop.getByRole("button", { name: "Put on hold" }).click();
    await expect(page.getByText(/On hold since/)).toBeVisible();
    await expect(page.getByText(/no call can start with this version/i).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Release hold" })).toBeVisible();
    await noInternalWords(page);
    await signOut(page);

    // A new priority request now waits, and says why.
    await signIn(page, OPS, "/cases/new");
    await submitFollowUp(page, `M3-BLK-${RUN}`, "1", "NEXT_STEPS");
    await expect(
      page.getByText("Waiting for survey assignment — this case cannot start."),
    ).toBeVisible();
    await expect(page.getByText(/The selected survey is on hold/).first()).toBeVisible();
    await signOut(page);

    // The supervisor sees the case that uses the held version, and the list of affected cases.
    await signIn(page, SUPERVISOR, `/cases/${heldCase}`);
    await expect(
      page.getByText(
        "The survey version this case uses is on hold. No call can start for this case.",
      ),
    ).toBeVisible();
    await expect(page.getByText(/A supervisor can reassign it to another survey/)).toBeVisible();
    await assertAccessible(page);
    await page.goto("/studio");
    await page.getByRole("link", { name: /Service follow-up — priority/ }).click();
    await page.getByRole("link", { name: "See the cases it affects" }).click();
    const affected = page.getByRole("table", { name: "Open cases that use this version" });
    await expect(affected).toContainText("Reassign to another survey, or wait for release");
    await expect(affected.getByRole("link", { name: "Open case" }).first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Stop using this version" })).toHaveCount(0);
    await noInternalWords(page);
    await assertAccessible(page);
    await signOut(page);

    await signIn(page, CHECKER, "/studio");
    await page.getByRole("link", { name: /Service follow-up — priority/ }).click();
    await page.getByRole("button", { name: "Release hold" }).click();
    const release = page.getByRole("dialog", { name: "Release the hold?" });
    await release.getByLabel("Why it is released").fill("Checked: nothing wrong (synthetic).");
    await release.getByRole("button", { name: "Release hold" }).click();
    await expect(page.getByText("The hold is released.")).toBeVisible();
    await expect(page.getByText(/On hold since/)).toHaveCount(0);
    await signOut(page);
  });

  test("one survey, several modules: one opening, one verification, one closing", async ({
    page,
  }) => {
    await signIn(page, MAKER, "/studio");
    await page.getByRole("link", { name: /Post-sale verification — detailed/ }).click();
    await page.getByRole("tab", { name: "Preview" }).click();
    const conversation = page.getByRole("region", { name: "The conversation, start to finish" });
    await expect(conversation.getByRole("region", { name: "Closing", exact: true })).toBeVisible();
    // General questions only: an ordinary sale.
    await page.getByLabel("Product type").selectOption("PAR");
    await page.getByRole("button", { name: "Update preview" }).click();
    await expect(conversation).toContainText(
      "Investment-linked plan questions (synthetic) does not apply to this customer.",
    );
    await expect(
      conversation.getByRole("region", { name: /Investment-linked plan questions/ }),
    ).toHaveCount(0);
    await expect(conversation).toContainText(
      "Enhanced verification questions (synthetic) does not apply to this customer.",
    );
    // All three conditional modules at once.
    await page.getByLabel("Product type").selectOption("ILP");
    await page.getByLabel("Replacement policy").selectOption("yes");
    await page.getByLabel("Selected client").selectOption("yes");
    await page.getByLabel("Premium amount").fill("60000.00");
    await page.getByRole("button", { name: "Update preview" }).click();
    for (const name of [
      /Investment-linked plan questions/,
      /Replacement declaration/,
      /Enhanced verification questions/,
    ])
      await expect(conversation.getByRole("region", { name })).toHaveCount(1);
    await expect(
      conversation.getByRole("region", { name: "Greeting and introduction", exact: true }),
    ).toHaveCount(1);
    await expect(conversation.getByRole("region", { name: "Closing", exact: true })).toHaveCount(1);
    await expect(
      conversation.getByRole("region", { name: /Customer identity verification/ }),
    ).toHaveCount(1);
    await expect(conversation.getByText(/Thank you.*Goodbye\./)).toHaveCount(1);
    await expect(conversation).toContainText("The survey is completed.");
    // The opening says nothing about the purchase before verification.
    const opening = await conversation
      .getByRole("region", { name: "Greeting and introduction", exact: true })
      .innerText();
    expect(opening.toLowerCase()).not.toContain("purchase");
    await assertAccessible(page);
    // An early ending is never shown as a completed survey.
    await page.getByLabel("What the customer does").selectOption("CALLBACK_REQUEST");
    await page.getByRole("button", { name: "Update preview" }).click();
    await expect(
      conversation.getByText("The survey is not completed.", { exact: true }),
    ).toBeVisible();
    await expect(conversation).toContainText("the customer asked to be called back");
    await expect(conversation).toContainText("the customer is not pressed to continue");
    await expect(conversation.getByRole("region", { name: "Closing", exact: true })).toHaveCount(0);
    await assertAccessible(page);
    await signOut(page);
  });

  test("small screen: survey selection is read-only and explanations stay usable", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, MAKER, "/selection");
    await page.getByRole("link", { name: INSURANCE }).click();
    await expect(page.getByRole("button", { name: "Add rule" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Save draft" })).toHaveCount(0);
    await expect(page.getByRole("table", { name: "Test examples" })).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    // What, if anything, is wider than the screen (named, so a failure says where to look).
    const wide = await page.evaluate(() => {
      const limit = document.documentElement.clientWidth;
      const inScroller = (el: Element) => {
        for (let p = el.parentElement; p; p = p.parentElement) {
          const o = getComputedStyle(p).overflowX;
          if (o === "auto" || o === "scroll" || o === "hidden") return true;
        }
        return false;
      };
      return [...document.querySelectorAll("main *")]
        .filter((el) => el.getBoundingClientRect().right > limit + 0.5 && !inScroller(el))
        .slice(0, 5)
        .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 60)}`);
    });
    expect(wide, "elements wider than a 390 px screen").toEqual([]);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await page.getByRole("link", { name: "Try an example" }).click();
    await page.getByRole("button", { name: "Show which survey" }).click();
    await expect(page.getByText(/This customer would receive|This case would wait/)).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0);
    await signOut(page);
  });
});
