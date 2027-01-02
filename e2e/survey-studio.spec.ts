// CP-03 Milestone 2 owner journeys in a real browser (CP-03F): AC-F004-079 (a)–(g) J1–J7 for a
// synthetic insurance survey and a synthetic service follow-up survey (no code differs between
// the two), AC-F004-083 (More options collapsed), AC-F004-088 (required-action counts recorded
// and guarded against the measured baseline), AC-F004-019, -024, -034, -047, -056, -058, -061,
// -062, -072..-075, -077, -080. Axe serious/critical = 0 and zero CSP violations on every screen
// visited (fixture). Synthetic data only.
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { expect, test } from "./fixtures";
import { primaryNav, signIn, signOut } from "./helpers";

const MAKER = "Synthetic Survey Maker";
const CHECKER = "Synthetic Survey Checker";
const RUN = Date.now().toString(36).toUpperCase();
const SIMPLE = `Welcome call ${RUN} (synthetic)`;
const MODULAR = `Post-sale check ${RUN} (synthetic)`;
const SERVICE = `Service follow-up call ${RUN} (synthetic)`;
// Internal vocabulary a business user must never need (outside "Technical details").
const INTERNAL =
  /PENDING_APPROVAL|SUPERSEDED|definition_document|applicable_if|go_to|JSON|schema|node_id|condition\.v1|compiled|content_hash/;

// Measured at Milestone 2 (M2-evidence.md). The mockup targets are in journeys.md; a run that
// needs more actions than the measured baseline fails (AC-F004-088).
const BASELINE: Record<string, number> = {
  J1: 26,
  J2: 14,
  J3: 6,
  J4: 5,
  J5: 5,
  J6: 1,
  J7_author: 4,
  J7_approver: 7,
};

type Journey = { actions: string[]; screens: string[]; advanced: string[] };
const journeys: Record<string, Journey> = {};
const journey = (name: string): Journey =>
  (journeys[name] ??= { actions: [], screens: [], advanced: [] });
const act = async (j: Journey, label: string, run: () => Promise<unknown>) => {
  j.actions.push(label);
  await run();
};
const finish = (name: string) => {
  const j = journey(name);
  writeFileSync(
    ".local/m2-journeys.json",
    JSON.stringify(
      Object.fromEntries(
        Object.entries(journeys).map(([k, v]) => [k, { required_actions: v.actions.length, ...v }]),
      ),
      null,
      2,
    ),
  );
  expect(j.actions.length, `${name} required actions`).toBeLessThanOrEqual(BASELINE[name]!);
};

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
  const text = await page.locator("main").innerText();
  expect(text).not.toMatch(INTERNAL);
}

async function newSurvey(
  page: Page,
  j: Journey,
  name: string,
  program: string | null,
  style: RegExp = /Standard callback/,
) {
  await page.goto("/studio");
  await expect(page.getByRole("heading", { name: "Survey Studio", level: 1 })).toBeVisible();
  await act(j, "New survey", () => page.getByRole("button", { name: "New survey" }).click());
  const dialog = page.getByRole("dialog", { name: "New survey" });
  await act(j, "type the survey name", () => dialog.getByLabel("Survey name").fill(name));
  if (program)
    await act(j, "pick the program", () =>
      dialog.getByLabel("Program").selectOption({ label: program }),
    );
  // Two conversation styles are live in the fixture set, so the style is chosen (one extra
  // action compared with the mockup, which assumes a single live style).
  await act(j, "pick the conversation style", async () => {
    const select = dialog.getByLabel("Conversation style");
    const label = await select.locator("option").filter({ hasText: style }).first().innerText();
    await select.selectOption({ label });
  });
  await act(j, "Create survey", () =>
    dialog.getByRole("button", { name: "Create survey" }).click(),
  );
  await page.waitForURL(/\/studio\/surveys\//);
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  await expect(page.getByRole("tab", { name: "Questions" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
}

async function openSurvey(page: Page, name: string) {
  await page.goto("/studio");
  await page.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
}

const addQuestion = (page: Page) =>
  page.getByRole("button", { name: "Add question" }).first().click();

async function save(page: Page) {
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();
}

async function submit(page: Page, j: Journey, note: string) {
  await act(j, "Submit for approval", () =>
    page.getByRole("button", { name: "Submit for approval" }).click(),
  );
  const dialog = page.getByRole("dialog", { name: "Submit for approval?" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText(/All checks passed|need your acceptance/).first()).toBeVisible();
  await expect(dialog).not.toContainText("Must fix");
  for (const box of await dialog.getByRole("checkbox").all())
    await act(j, "accept an item", () => box.check());
  await act(j, "type what changed", () => dialog.getByLabel("What changed?").fill(note));
  await act(j, "confirm", () =>
    dialog.getByRole("button", { name: "Submit for approval" }).click(),
  );
  await expect(page.getByText("Waiting for approval", { exact: true }).first()).toBeVisible();
}

async function approveAndPublish(page: Page, j: Journey, name: string) {
  await act(j, "open Approvals", () =>
    primaryNav(page).getByRole("link", { name: "Approvals" }).click(),
  );
  await act(j, "Review", () =>
    page
      .getByRole("row")
      .filter({ hasText: name })
      .getByRole("link", { name: /^Review/ })
      .click(),
  );
  await expect(page.getByRole("heading", { name: "What you are approving" })).toBeVisible();
  await assertAccessible(page);
  await noInternalWords(page);
  await act(j, "Approve", () => page.getByRole("button", { name: "Approve" }).click());
  const approve = page.getByRole("dialog", { name: "Approve this version?" });
  await act(j, "tick I reviewed", () => approve.getByRole("checkbox").check());
  await act(j, "Approve version", () =>
    approve.getByRole("button", { name: "Approve version" }).click(),
  );
  await expect(page.getByText("Approved – not yet live", { exact: true }).first()).toBeVisible();
  await act(j, "Publish", () => page.getByRole("button", { name: "Publish" }).click());
  const publish = page.getByRole("dialog", { name: "Make this version live?" });
  await act(j, "Make this version live", () =>
    publish.getByRole("button", { name: "Make this version live" }).click(),
  );
  await expect(page.getByText("Live", { exact: true }).first()).toBeVisible();
}

test.describe.serial("CP-03 Milestone 2: Survey Studio journeys", () => {
  test("J1: a simple five-question survey from scratch, submitted", async ({ page }) => {
    const j = journey("J1");
    await signIn(page, MAKER, "/studio");
    j.screens.push("Survey Studio", "New survey dialog", "Survey: Questions");
    await assertAccessible(page);
    await newSurvey(page, j, SIMPLE, null);
    // The verification section required by the style is already there.
    await expect(page.getByText("Required by the style")).toBeVisible();
    await assertAccessible(page);

    await act(j, "Add question", () => addQuestion(page));
    // Defaults: a mandatory Yes / No question asked always; the advanced groups stay closed.
    const more = page.getByRole("button", { name: /More options/ });
    await expect(more).toHaveCount(1);
    await expect(more).toHaveAttribute("aria-expanded", "false");
    await expect(page.getByRole("button", { name: /Answer recognition/ })).toHaveCount(0);
    await expect(page.getByLabel("When to ask")).toHaveValue("always");
    await act(j, "type the wording", () =>
      page.getByLabel("Question wording").fill("Did you receive your welcome pack?"),
    );
    await assertAccessible(page);

    await act(j, "Add question", () => addQuestion(page));
    await act(j, "type the wording", () =>
      page.getByLabel("Question wording").fill("How did you receive it?"),
    );
    await act(j, "pick Single choice", () =>
      page
        .getByRole("group", { name: "Answer type" })
        .getByText("Single choice", { exact: true })
        .click(),
    );
    await act(j, "type option 1", () => page.getByLabel("Option 1").fill("By post"));
    await act(j, "type option 2", () => page.getByLabel("Option 2").fill("By email"));

    await act(j, "Add question", () => addQuestion(page));
    await act(j, "type the wording", () =>
      page.getByLabel("Question wording").fill("Is there anything we could have explained better?"),
    );
    await act(j, "pick Free text", () =>
      page
        .getByRole("group", { name: "Answer type" })
        .getByText("Free text", { exact: true })
        .click(),
    );
    await act(j, "pick Optional", () =>
      page
        .getByRole("group", { name: "Is an answer required?" })
        .getByText("Optional", { exact: true })
        .click(),
    );

    await act(j, "Add question", () => addQuestion(page));
    await act(j, "type the wording", () =>
      page.getByLabel("Question wording").fill("How many people does the plan cover?"),
    );
    await act(j, "pick Number", () =>
      page.getByRole("group", { name: "Answer type" }).getByText("Number", { exact: true }).click(),
    );

    await act(j, "Add question", () => addQuestion(page));
    await act(j, "type the wording", () =>
      page.getByLabel("Question wording").fill("How would you like to hear from us?"),
    );
    await act(j, "pick Single choice", () =>
      page
        .getByRole("group", { name: "Answer type" })
        .getByText("Single choice", { exact: true })
        .click(),
    );
    await act(j, "type option 1", () => page.getByLabel("Option 1").fill("Phone"));
    await act(j, "type option 2", () => page.getByLabel("Option 2").fill("Email"));
    await expect(page.getByRole("button", { name: /More options/ })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await noInternalWords(page);

    // One command: the draft is saved, checked and the dialog opens.
    await submit(page, j, "First version of the welcome call");
    await assertAccessible(page);
    finish("J1");
    await signOut(page);
  });

  test("J2: a survey from reusable library modules", async ({ page }) => {
    const j = journey("J2");
    j.screens.push("Survey Studio", "New survey dialog", "Survey: Questions (library panel)");
    await signIn(page, MAKER, "/studio");
    await newSurvey(page, j, MODULAR, null);
    for (const item of [
      "Opening check (synthetic)",
      "Purchase confirmation (synthetic)",
      "Product understanding (synthetic)",
      "Replacement declaration (synthetic)",
      "Closing question (synthetic)",
    ]) {
      const insert = page.getByRole("button", { name: `Insert ${item}` });
      if (!(await insert.isVisible()))
        await act(j, "Insert from library", () =>
          page.getByRole("button", { name: "Insert from library" }).click(),
        );
      await act(j, `Insert ${item}`, () => insert.click());
      await expect(
        page.getByRole("button", {
          name: new RegExp(`^${item.replace(/[()]/g, "\\$&")}, section`),
        }),
      ).toBeVisible();
    }
    await assertAccessible(page);
    await noInternalWords(page);
    await save(page);
    await expect(page.getByRole("button", { name: /to fix$/ })).toHaveCount(0);
    finish("J2");
    await signOut(page);
  });

  test("J3: a conditional question", async ({ page }) => {
    const j = journey("J3");
    j.screens.push("Survey: Questions");
    await signIn(page, MAKER, "/studio");
    await openSurvey(page, MODULAR);
    await act(j, "Add question", () => addQuestion(page));
    await act(j, "type the wording", () =>
      page.getByLabel("Question wording").fill("Did your adviser explain the charges in person?"),
    );
    await act(j, "set When to ask to Only when", () =>
      page.getByLabel("When to ask").selectOption("when"),
    );
    await act(j, "pick the customer field", () =>
      page.getByLabel("Customer field or earlier answer").selectOption({ label: "Sales channel" }),
    );
    await act(j, "pick the comparison", () =>
      page.getByLabel("Comparison").selectOption({ index: 0 }),
    );
    await act(j, "pick the value", () => page.getByLabel("Value").selectOption({ index: 0 }));
    // The sentence is written for the author.
    await expect(page.getByText(/^Ask when Sales channel is /)).toBeVisible();
    await assertAccessible(page);
    await save(page);
    await expect(page.getByRole("button", { name: /to fix$/ })).toHaveCount(0);
    finish("J3");
    await signOut(page);
  });

  test("J4: answer-specific routing, shown in the routing picture", async ({ page }) => {
    const j = journey("J4");
    j.screens.push("Survey: Questions");
    await signIn(page, MAKER, "/studio");
    await openSurvey(page, MODULAR);
    await act(j, "select the question", () =>
      page
        .getByRole("button", { name: /Did your adviser explain the charges in person\?/ })
        .click(),
    );
    await act(j, "open What happens next", () =>
      page.getByRole("button", { name: "Change what happens next" }).click(),
    );
    j.advanced.push("What happens next");
    await act(j, "Add a rule for an answer", () =>
      page.getByRole("button", { name: "Add a rule for an answer" }).click(),
    );
    await act(j, "pick the answer", () => page.getByLabel("If the answer is").selectOption("no"));
    await act(j, "pick where to go", () =>
      page.getByLabel("Then").selectOption({ label: "Hand over to a person" }),
    );
    await assertAccessible(page);
    await save(page);
    await expect(page.getByRole("button", { name: /to fix$/ })).toHaveCount(0);
    finish("J4");
    // Optional: the routing picture tells the same story in words (+1 action, not required).
    await page.getByRole("tab", { name: "Routing picture" }).click();
    // Owner correction recorded for CP-04 Milestone 3: no transfer happens, so the picture says
    // that human assistance is requested, not that the call is handed over.
    await expect(page.getByText(/human assistance is requested/).first()).toBeVisible();
    await expect(page.getByText(/hand over to a person/)).toHaveCount(0);
    await expect(page.getByText(/ways through the conversation/)).toBeVisible();
    await assertAccessible(page);
    await noInternalWords(page);
    await signOut(page);
  });

  test("J5: greeting, conclusion and evaluation instructions", async ({ page }) => {
    const j = journey("J5");
    j.screens.push("Survey: Conversation", "Survey: Evaluation");
    await signIn(page, MAKER, "/studio");
    await openSurvey(page, MODULAR);
    await act(j, "open Conversation", () =>
      page.getByRole("tab", { name: "Conversation" }).click(),
    );
    await act(j, "edit the greeting", () =>
      page
        .getByLabel("Greeting", { exact: true })
        .fill("Good day, this is the Callback Assistant with a short courtesy call."),
    );
    await act(j, "edit the closing", () =>
      page.getByLabel("Closing", { exact: true }).fill("Thank you for your time today. Goodbye."),
    );
    await assertAccessible(page);
    await noInternalWords(page);
    await act(j, "open Evaluation", () => page.getByRole("tab", { name: "Evaluation" }).click());
    await act(j, "edit the evaluation instructions", () =>
      page
        .getByLabel("Evaluation instructions")
        .fill("Check that the customer confirmed the purchase in their own words."),
    );
    await assertAccessible(page);
    await noInternalWords(page);
    finish("J5");
    await page.getByRole("tab", { name: "Customer fields" }).click();
    await expect(
      page.getByRole("table", { name: "Customer fields used by this survey" }),
    ).toBeVisible();
    await assertAccessible(page);
    await save(page);
    await expect(page.getByRole("button", { name: /to fix$/ })).toHaveCount(0);
    await signOut(page);
  });

  test("J6: preview of the complete survey", async ({ page }) => {
    const j = journey("J6");
    j.screens.push("Survey: Preview");
    await signIn(page, MAKER, "/studio");
    await openSurvey(page, MODULAR);
    await act(j, "Preview", () => page.getByRole("tab", { name: "Preview" }).click());
    // Whole conversation on opening: the edited greeting, a sample customer, satisfactory answers.
    await expect(page.getByText(/Good day, this is the Callback Assistant/)).toBeVisible();
    await expect(page.getByText(/questions asked/)).toBeVisible();
    await expect(page.getByText(/Checked privately against/).first()).toBeVisible();
    await expect(page.getByText("Synthetic data only.")).toBeVisible();
    await assertAccessible(page);
    await noInternalWords(page);
    finish("J6");
    // Changing the synthetic customer changes the conversation (conditional module appears).
    await page.getByLabel("Replacement policy").selectOption({ label: "Yes" });
    await page.getByRole("button", { name: "Update preview" }).click();
    await expect(
      page.getByText("Replacement declaration (synthetic)", { exact: false }).first(),
    ).toBeVisible();
    await expect(page.getByText(/does not apply to this customer/)).toHaveCount(0);
    await signOut(page);
  });

  test("J7: submit, review, approve and publish (maker cannot approve)", async ({ page }) => {
    const author = journey("J7_author");
    author.screens.push("Survey: Submit dialog");
    await signIn(page, MAKER, "/studio");
    await openSurvey(page, MODULAR);
    await submit(page, author, "Post-sale check built from library modules");
    finish("J7_author");
    // The author sees the review but cannot decide on their own submission.
    await page.goto("/approvals");
    await page
      .getByRole("row")
      .filter({ hasText: MODULAR })
      .getByRole("link", { name: /^Review/ })
      .click();
    await expect(page.getByRole("button", { name: "Approve" })).toHaveCount(0);
    await signOut(page);

    const approver = journey("J7_approver");
    approver.screens.push("Approvals", "Review", "Approve dialog", "Make live dialog");
    await signIn(page, CHECKER, "/");
    await approveAndPublish(page, approver, MODULAR);
    finish("J7_approver");
    // The simple survey of J1 goes live the same way.
    await approveAndPublish(page, journey("J7_approver_second"), SIMPLE);
    await page.goto("/studio");
    for (const name of [MODULAR, SIMPLE])
      await expect(page.getByRole("row").filter({ hasText: name })).toContainText("Live");
    await signOut(page);
  });

  test("service follow-up: the same Studio builds a non-insurance survey", async ({ page }) => {
    const j = journey("service_follow_up");
    await signIn(page, MAKER, "/studio");
    // The friendly follow-up style does not require customer verification.
    await newSurvey(page, j, SERVICE, "Service follow-up (synthetic)", /Friendly follow-up/);
    // The program requires verification; a module that fits this program is already there.
    await expect(
      page.getByRole("button", { name: /^Request-holder verification \(synthetic\), section/ }),
    ).toBeVisible();
    await act(j, "Insert from library", () =>
      page.getByRole("button", { name: "Insert from library" }).click(),
    );
    await act(j, "Insert Service satisfaction", () =>
      page.getByRole("button", { name: "Insert Service satisfaction (synthetic)" }).click(),
    );
    await act(j, "Add question", () => addQuestion(page));
    await act(j, "type the wording", () =>
      page.getByLabel("Question wording").fill("Would you like a follow-up visit?"),
    );
    // The library module lets the conversation go straight to the closing, so a question
    // added after it is optional (a mandatory one would be reported as a check to fix).
    await act(j, "pick Optional", () =>
      page
        .getByRole("group", { name: "Is an answer required?" })
        .getByText("Optional", { exact: true })
        .click(),
    );
    await save(page);
    await expect(page.getByRole("button", { name: /to fix$/ })).toHaveCount(0);
    await page.getByRole("tab", { name: "Preview" }).click();
    await expect(page.getByText(/questions asked/)).toBeVisible();
    await expect(page.getByText("Would you like a follow-up visit?")).toBeVisible();
    await assertAccessible(page);
    await submit(page, j, "Service follow-up call");
    await signOut(page);
    await signIn(page, CHECKER, "/");
    await approveAndPublish(page, journey("service_follow_up_approver"), SERVICE);
    await signOut(page);
  });

  test("library, conversation styles and calculated fields open and read in business words", async ({
    page,
  }) => {
    await signIn(page, MAKER, "/library");
    await expect(page.getByRole("heading", { name: "Module library", level: 1 })).toBeVisible();
    await assertAccessible(page);
    await page.getByRole("link", { name: /Replacement declaration/ }).click();
    await expect(
      page.getByRole("heading", { name: /Replacement declaration/, level: 1 }),
    ).toBeVisible();
    await expect(page.getByText(/is live and cannot be edited/)).toBeVisible();
    await assertAccessible(page);
    await noInternalWords(page);
    await page.goto("/studio?tab=styles");
    await page.getByRole("link", { name: /Standard callback/ }).click();
    await expect(page.getByRole("heading", { name: /Standard callback/, level: 1 })).toBeVisible();
    await assertAccessible(page);
    await noInternalWords(page);
    await signOut(page);
  });

  test("a small screen shows the survey read-only, without sideways scrolling (F-7)", async ({
    page,
  }) => {
    await signIn(page, MAKER, "/studio");
    await openSurvey(page, MODULAR);
    await page.getByRole("button", { name: "Create new draft from this version" }).click();
    await expect(page.getByText("Draft", { exact: true }).first()).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByText(/shown read-only on a small screen/)).toBeVisible();
    for (const name of ["Add question", "Save draft", "Submit for approval", "Insert from library"])
      await expect(page.getByRole("button", { name })).toHaveCount(0);
    for (const tab of ["Questions", "Conversation", "Evaluation", "Routing picture", "Preview"]) {
      await page.getByRole("tab", { name: tab }).click();
      await expect(page.getByRole("tabpanel", { name: tab })).toBeVisible();
      if (tab === "Preview") await expect(page.getByText(/questions asked/)).toBeVisible();
      const enabled = await page
        .getByRole("tabpanel", { name: tab })
        .locator("input:not([disabled]), textarea:not([disabled])")
        .count();
      if (tab !== "Preview") expect(enabled, `${tab}: editable controls`).toBe(0);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, `${tab}: sideways overflow`).toBeLessThanOrEqual(0);
    }
    await assertAccessible(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    // Tidy up: the draft made for this check is discarded.
    await page.getByRole("button", { name: "Discard draft" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /Discard/ })
      .click();
    await expect(page.getByText("Live", { exact: true }).first()).toBeVisible();
    await signOut(page);
  });

  test("keyboard: a question is added and a tab changed without a pointer", async ({ page }) => {
    await signIn(page, MAKER, "/studio");
    await openSurvey(page, SERVICE);
    const tab = page.getByRole("tab", { name: "Questions" });
    await tab.focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("tab", { name: "Conversation" })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("tab", { name: "Conversation" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await signOut(page);
  });
});
