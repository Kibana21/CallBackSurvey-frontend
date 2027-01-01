// AC-F005-026 / TC-F005-026 (FR-ASN-001, FR-ASN-004, FR-SUR-012, NFR-ACC-001): the rule-authoring
// journey by keyboard only, in a real browser. A rule with an "all of" list containing an "any
// of" group is written and read back as a sentence, its survey and "if information is missing"
// chosen, the rules reordered, "Otherwise" set, a test example saved and run, and the draft
// submitted. No pointer event occurs between opening the page and "Sent for approval" (checked
// in the page itself), and nothing is typed except names and a change note.
//
// It runs in the paced configuration (`E2E_RATE_LIMIT=300 pnpm e2e keyboard`): ordinary session
// lengths and the normal limit of 300 requests a minute, because a person working from the
// keyboard takes longer between saves than the 10-second idle session the other browser tests
// use on purpose. Synthetic data only.
import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "../fixtures";
import { signIn, signOut } from "../helpers";

const MAKER = "Synthetic Survey Maker";
const CHECKER = "Synthetic Survey Checker";
const INSURANCE = "Post-sale verification (synthetic)";
const OUT = ".local/screenshots";
const ENHANCED = "Post-sale verification — enhanced (synthetic)";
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
async function shoot(page: Page, name: string, widths: number[]) {
  for (const w of widths) {
    await page.setViewportSize({ width: w, height: 900 });
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}
async function openInsuranceRules(page: Page) {
  await page.goto("/selection");
  await page.getByRole("link", { name: INSURANCE }).click();
  await expect(
    page.getByRole("heading", { name: `Survey selection · ${INSURANCE}` }),
  ).toBeVisible();
}
const examples = (page: Page) => page.getByRole("table", { name: "Test examples" });

// --- keyboard-only helpers: no pointer is used by anything below --------------------------------

/** Press Tab until the element has focus, as a person without a mouse would. */
async function tabTo(page: Page, target: Locator, limit = 600) {
  await expect(target).toBeVisible();
  for (let n = 0; n < limit; n += 1) {
    if (await target.evaluate((el) => el === document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw new Error("the control cannot be reached with the Tab key");
}
/**
 * Choose an option of a focused list from the keyboard, as a person does without opening it:
 * typing the first letter of the option moves to the next option that starts with it. (Arrow
 * keys open the list on macOS and change it directly elsewhere; typing works the same on both.)
 */
async function chooseWithKeys(page: Page, select: Locator, label: RegExp) {
  await tabTo(page, select);
  const index = () => select.evaluate((el) => (el as HTMLSelectElement).selectedIndex);
  const found = await select.evaluate((el, source) => {
    const options = [...(el as HTMLSelectElement).options];
    const at = options.findIndex((o) => !o.disabled && new RegExp(source).test(o.text));
    return { at, letter: at < 0 ? "" : options[at]!.text.trim().charAt(0), count: options.length };
  }, label.source);
  expect(found.at, `an option matching ${label}`).toBeGreaterThanOrEqual(0);
  expect(found.letter).toMatch(/[A-Za-z0-9]/);
  // Letters typed in quick succession are read as one word; a short pause starts a new one.
  await page.waitForTimeout(1100);
  for (let press = 0; press <= found.count && (await index()) !== found.at; press += 1)
    await page.keyboard.press(found.letter.toLowerCase());
  await expect.poll(index).toBe(found.at);
  await expect(select).toBeFocused(); // choosing did not take the focus away
}
const pressOn = async (page: Page, target: Locator, key = "Enter") => {
  await tabTo(page, target);
  await page.keyboard.press(key);
};
const typeInto = async (page: Page, target: Locator, text: string) => {
  await tabTo(page, target);
  await page.keyboard.type(text);
};

test.beforeAll(() => {
  // The survey selection fixtures, loaded through the lifecycle services (test schema only).
  const backend = path.resolve(
    process.env.CALLBACKSURVEY_BACKEND_PATH ?? "../CallBackSurvey-backend",
  );
  execSync("env -u VIRTUAL_ENV uv run callbacksurvey test-db load-selection", {
    cwd: backend,
    env: { ...process.env, APP_ENV: "test" },
    stdio: "pipe",
  });
});

test("AC-F005-026: a rule is written, ordered, tested and submitted by keyboard only", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await signIn(page, MAKER, "/selection");
  await openInsuranceRules(page);
  await pressOn(page, page.getByRole("button", { name: "Create new draft from this version" }));
  await expect(page.getByRole("button", { name: "Add rule" })).toBeVisible();
  const rules = page.getByRole("list", { name: "Rules, in the order they are checked" });
  const before = await rules.getByRole("listitem").count();
  const position = before + 1;
  const pointer: string[] = [];
  await page.exposeFunction("__pointerUsed", (type: string) => pointer.push(type));
  await page.evaluate(() => {
    for (const type of ["mousedown", "pointerdown", "touchstart"])
      window.addEventListener(
        type,
        () => (window as unknown as { __pointerUsed: (t: string) => void }).__pointerUsed(type),
        true,
      );
  });

  // Add the rule and name it.
  await pressOn(page, page.getByRole("button", { name: "Add rule" }));
  await typeInto(
    page,
    page.getByLabel(`Name of rule ${position}`),
    "Remote sale of a savings plan",
  );
  const card = page.getByRole("region", { name: `Rule ${position}` });
  // An "all of" list: Sales channel is NFTF ...
  await chooseWithKeys(
    page,
    card.getByLabel("Customer field or earlier answer"),
    /^Sales channel$/,
  );
  await chooseWithKeys(page, card.getByLabel("Value"), /^NFTF$/);
  // ... containing an "any of" group: Product type is ILP or PAR.
  await pressOn(page, card.getByRole("button", { name: "Add a group (any of…)" }));
  const group = card.getByRole("group", { name: "Any of these" });
  await chooseWithKeys(
    page,
    group.getByLabel("Customer field or earlier answer").nth(0),
    /^Product type$/,
  );
  await chooseWithKeys(page, group.getByLabel("Value").nth(0), /^ILP$/);
  await pressOn(page, group.getByRole("button", { name: "Add to this group" }));
  await chooseWithKeys(
    page,
    group.getByLabel("Customer field or earlier answer").nth(1),
    /^Product type$/,
  );
  await chooseWithKeys(page, group.getByLabel("Value").nth(1), /^PAR$/);
  // The survey and what happens when information is missing.
  await chooseWithKeys(page, card.getByLabel("Survey to select"), /enhanced \(synthetic\)/);
  await chooseWithKeys(page, card.getByLabel("If information is missing"), /^Skip this rule$/);
  await chooseWithKeys(page, card.getByLabel("If information is missing"), /^Wait for review$/);
  const sentence = `If Sales channel is NFTF and (Product type is ILP or Product type is PAR) → select ${ENHANCED}.`;
  await expect(card).toContainText(sentence);
  await shoot(page, "265-selection-rule-builder-grouped-condition", [1280, 1440, 1920, 1024]);
  await tabTo(page, card.getByLabel("If information is missing")); // back where the author was

  // Reorder by keyboard: one place up, then check the order on screen.
  await pressOn(page, card.getByRole("button", { name: "Move up" }));
  const moved = page.getByRole("region", { name: `Rule ${position - 1}` });
  await expect(moved).toContainText(sentence);
  // The rule that was above it moved down one place.
  await expect(page.getByRole("region", { name: `Rule ${position}` })).toContainText(
    "at least one of Riders",
  );
  await pressOn(page, moved.getByRole("button", { name: "Done" }));

  // "Otherwise": leave waiting, then back to a default survey, with the arrow keys.
  const otherwise = page.getByRole("region", { name: "Otherwise" });
  await tabTo(page, otherwise.getByRole("radio", { name: "Select a default survey" }));
  await page.keyboard.press("ArrowDown");
  await expect(
    otherwise.getByRole("radio", { name: "Leave the case waiting for review" }),
  ).toBeChecked();
  await page.keyboard.press("ArrowUp");
  await expect(otherwise.getByRole("radio", { name: "Select a default survey" })).toBeChecked();
  await chooseWithKeys(
    page,
    otherwise.getByLabel("Default survey", { exact: true }),
    /general \(synthetic\)/,
  );

  // A test example for the new rule: a participating plan sold remotely.
  await pressOn(page, page.getByRole("button", { name: "Add example" }));
  const dialog = page.getByRole("dialog", { name: "Add a test example" });
  await typeInto(page, dialog.getByLabel("Name of the example"), "Savings plan sold remotely");
  await chooseWithKeys(page, dialog.getByLabel("Product type"), /^PAR$/);
  await chooseWithKeys(page, dialog.getByLabel("Sales channel"), /^NFTF$/);
  await chooseWithKeys(page, dialog.getByLabel("What should happen"), /enhanced \(synthetic\)/);
  await pressOn(page, dialog.getByRole("button", { name: "Add example" }));
  const row = examples(page).getByRole("row", { name: /Savings plan sold remotely/ });
  await expect(row).toContainText("Passes"); // saved and run by the service
  // The checks name the pair that may both apply (the new rule and rule 1).
  const checks = page.locator('section[aria-labelledby="sel-checks"]');
  await expect(checks).toContainText("May both apply:");
  await expect(checks).toContainText(`1 and ${position - 1}`);
  await expect(page.getByRole("button", { name: /to fix$/ })).toHaveCount(0);
  await noInternalWords(page);
  await assertAccessible(page);

  // Submit for approval, still without a pointer.
  await pressOn(page, page.getByRole("button", { name: "Submit for approval" }));
  const submit = page.getByRole("dialog", { name: "Submit for approval?" });
  await expect(submit).toBeVisible();
  // One item needs the author's acceptance (a rule that is skipped when information is missing).
  await expect(submit.getByRole("checkbox").first()).toBeVisible();
  for (const box of await submit.getByRole("checkbox").all()) await pressOn(page, box, "Space");
  await typeInto(
    page,
    submit.getByLabel("What changed?"),
    "Adds a rule for savings plans sold remotely (synthetic).",
  );
  await pressOn(page, submit.getByRole("button", { name: "Submit for approval" }));
  await expect(page.getByText(/Sent for approval/)).toBeVisible();
  expect(pointer, "pointer events during the keyboard-only journey").toEqual([]);

  // What was stored is what was built: read back from the service after a reload.
  await page.reload();
  const stored = page.getByRole("region", { name: `Rule ${position - 1}` });
  await expect(stored).toContainText("Remote sale of a savings plan");
  await expect(stored).toContainText(sentence);
  await expect(page.getByRole("button", { name: "Add rule" })).toHaveCount(0); // frozen
  await signOut(page);

  // The approver sees the rule in words and every example with expected and actual result.
  await signIn(page, CHECKER, "/approvals");
  await page
    .getByRole("row", { name: /Survey selection/ })
    .getByRole("link", { name: "Review" })
    .click();
  await expect(
    page.getByText(/Remote sale of a savings plan: if Sales channel is NFTF and/),
  ).toBeVisible();
  const evidence = page.getByRole("table", {
    name: /Test examples run when this version was submitted/,
  });
  const shown = evidence.getByRole("row", { name: /Savings plan sold remotely/ });
  await expect(shown).toContainText("Passes");
  await expect(shown.getByRole("cell").nth(1)).toHaveText(ENHANCED);
  await expect(shown.getByRole("cell").nth(2)).toContainText(ENHANCED);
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
  writeFileSync(
    ".local/m4-keyboard-journey.json",
    JSON.stringify(
      {
        criterion: "AC-F005-026",
        pointer_events: pointer.length,
        steps: [
          "Add rule",
          "name",
          "condition: Sales channel is NFTF",
          "group (any of): Product type is ILP or PAR",
          "survey to select",
          "if information is missing",
          "move up",
          "Otherwise (radio, default survey)",
          "test example (name, customer, expected result)",
          "submit for approval",
        ],
      },
      null,
      2,
    ),
  );
});
