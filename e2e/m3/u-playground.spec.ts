// CP-04 Milestone 3: the Conversation Playground in a real browser, against the real backend
// and the real deterministic Conversation Execution Engine (no mocked conversation anywhere).
// Covers AC-F006-045, 047, 048, 049, 050, 053..057, 064, 067, 068 and the 27 browser journeys of
// the owner's Milestone 3 instruction (§16). Measured action counts are written to
// .local/cp04-m3-journeys.json. Axe serious/critical = 0 and zero CSP violations on every screen
// visited (fixture). Synthetic data only; no model, no voice, no telephone call.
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
const ADMIN = "Synthetic Platform Admin";
const TESTER = "Synthetic Technical Tester";
const OUT = ".local/screenshots";
// Published versions are listed first, so the first match of a title is its published version.
const SERVICE = /Service follow-up — standard \(synthetic\) · Version \d+$/;
const PRIORITY = /Service follow-up — priority \(synthetic\) · Version \d+$/;
const ILP = /remote sale \(synthetic\) · Version \d+$/;
const GENERAL = /general \(synthetic\) · Version \d+$/i;
const SURVEY = { name: "Survey", exact: true } as const;
const CUSTOMER = { name: "Synthetic customer", exact: true } as const;
// Vocabulary a business user must never need on the standard screens (AC-F006-057, VAC-11).
const TECHNICAL =
  /STEP_BY_STEP|FULL_WORKFLOW|HYBRID|turn_token|state_id|\bs0\d\d\b|step:|gate:|section:|snapshot|JSON|prompt|tokens?\b|disposition|end_reason|IDENTITY_|INCOMPLETE|UNVERIFIABLE|CALLBACK_REQUESTED|HUMAN_HANDOFF|OPT_OUT|NOT_APPLICABLE|UNRESOLVED|[0-9a-f]{8}-[0-9a-f]{4}-/;
const measured: Record<string, { primary_actions: number; actions: string[] }> = {};
const record = (journey: string, actions: string[]) => {
  measured[journey] = { primary_actions: actions.length, actions };
  writeFileSync(".local/cp04-m3-journeys.json", JSON.stringify(measured, null, 2));
};

async function accessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  expect(serious.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`))).toEqual([]);
}
async function plainWords(page: Page) {
  expect(await page.locator("main").innerText()).not.toMatch(TECHNICAL);
}
async function noSidewaysScroll(page: Page) {
  const wider = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(wider, "horizontal page overflow in px").toBeLessThanOrEqual(1);
}
async function shoot(page: Page, name: string, widths: number[] = [1280, 1440, 1920]) {
  for (const w of widths) {
    await page.setViewportSize({ width: w, height: w === 390 ? 844 : w === 1024 ? 768 : 900 });
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => window.scrollTo(0, 0));
    await noSidewaysScroll(page);
    await page.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

const area = (page: Page) => page.getByTestId("reply-area");
const question = async (page: Page) => (await area(page).getAttribute("data-question")) ?? "";

/** Choose the survey (action 1). The customer list then comes from the service. */
async function chooseSurvey(page: Page, survey: RegExp) {
  const select = page.getByRole("combobox", SURVEY);
  const value = await select
    .locator("option")
    .filter({ hasText: survey })
    .first()
    .getAttribute("value");
  await select.selectOption(value!);
  await expect(page.getByRole("combobox", CUSTOMER)).toBeVisible();
}
async function chooseCustomer(page: Page, customer: RegExp | string) {
  const select = page.getByRole("combobox", CUSTOMER);
  const value = await select
    .locator("option")
    .filter({ hasText: customer })
    .first()
    .getAttribute("value");
  await select.selectOption(value!);
}
async function startTest(page: Page) {
  await page.getByRole("button", { name: "Start conversation" }).click();
  await page.waitForURL(/\/playground\/tests\/[0-9a-f-]{36}$/);
  await expect(area(page)).toBeVisible();
}
async function open(page: Page, survey: RegExp, customer?: RegExp | string) {
  await page.goto("/playground");
  await chooseSurvey(page, survey);
  if (customer) await chooseCustomer(page, customer);
  await startTest(page);
}

/** One reply: click (or type and send), then wait for the service's answer to be on the page. */
async function reply(page: Page, act: () => Promise<unknown>) {
  const before = await area(page).getAttribute("data-turn");
  await Promise.all([
    page.waitForResponse((r) => /\/bff\/conversation-tests\/.+\/turns$/.test(r.url())),
    act(),
  ]);
  await expect(area(page)).not.toHaveAttribute("data-turn", before ?? "");
}
const press = (page: Page, name: string | RegExp) =>
  reply(page, () =>
    area(page)
      .getByRole("button", { name, exact: typeof name === "string" })
      .click(),
  );
async function type(page: Page, text: string) {
  await reply(page, async () => {
    await area(page).getByRole("textbox").fill(text);
    await area(page).getByRole("textbox").press("Enter");
  });
}
async function somethingElse(page: Page, what: string) {
  await area(page).getByRole("button", { name: "Something else happened" }).click();
  await reply(page, () => page.getByRole("menuitem", { name: what }).click());
}
const ended = async (page: Page) => (await question(page)) === "";

/**
 * Play the customer to the end. `script` names what to do at a question (by its title); at any
 * other question the first offered answer is given, so nothing here knows a survey by heart.
 */
async function play(
  page: Page,
  script: Record<string, string | number | RegExp> = {},
  each?: (title: string) => Promise<void>,
  until?: string,
) {
  for (let i = 0; i < 80; i++) {
    const title = await question(page);
    if (title === "" || title === until) return;
    if (each) await each(title);
    if ((await question(page)) !== title) continue; // the callback already moved the conversation on
    const want = script[title];
    const group = area(page).getByRole("group", { name: "Answer" });
    if (want === "decline") await press(page, "Declines to answer");
    else if (want === "unclear") await press(page, "Answer is unclear");
    else if (
      await area(page).getByRole("button", { name: "Simulate a correct answer" }).isVisible()
    )
      await press(
        page,
        want === "wrong" ? "Simulate an incorrect answer" : "Simulate a correct answer",
      );
    else if (await group.isVisible())
      await reply(page, () =>
        (want === undefined
          ? group.getByRole("button").first()
          : group.getByRole("button", { name: want as string | RegExp })
        ).click(),
      );
    else if (await area(page).getByRole("checkbox").first().isVisible()) {
      await area(page).getByRole("checkbox").first().check();
      await press(page, "Send");
    } else {
      const box = area(page).getByRole("textbox");
      const label = (await box.getAttribute("inputmode")) === "decimal" ? "5" : "Synthetic answer.";
      await type(page, want === undefined ? label : String(want));
    }
  }
  throw new Error("the conversation did not come to an end");
}

test.describe.serial("CP-04 Milestone 3: Conversation Playground", () => {
  test.beforeAll(() => {
    const backend = path.resolve(
      process.env.CALLBACKSURVEY_BACKEND_PATH ?? "../CallBackSurvey-backend",
    );
    // The synthetic survey fixtures and their saved examples, in the test schema (idempotent).
    execSync("env -u VIRTUAL_ENV uv run callbacksurvey test-db load-selection", {
      cwd: backend,
      env: { ...process.env, APP_ENV: "test" },
      stdio: "pipe",
    });
  });

  test("empty state, then a standard insurance test in three primary actions; long conversation stays convenient", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1280, height: 800 });
    await signIn(page, MAKER, "/");
    await primaryNav(page).getByRole("link", { name: "Conversation Playground" }).click();
    await expect(
      page.getByRole("heading", { name: "Conversation Playground", level: 1 }),
    ).toBeVisible();
    // Journey 27 (empty): nothing has been tested yet, and the next action is stated.
    await expect(page.getByText("You have not run a test yet.")).toBeVisible();
    await expect(page.getByText(/calls no one/)).toBeVisible();
    await expect(page.getByText(/no AI\s+model takes part/)).toBeVisible();
    await accessible(page);
    await plainWords(page);
    await expect(page.getByText("Advanced testing")).toHaveCount(0);
    await shoot(page, "400-playground-empty", [1280, 1440, 1920, 1024, 390]);
    await page.setViewportSize({ width: 1280, height: 800 });
    // Journey 1: three primary actions, with a compatible saved example available.
    const actions: string[] = [];
    await chooseSurvey(page, ILP);
    actions.push("choose the survey");
    await expect(page.getByRole("combobox", CUSTOMER)).toHaveValue(/.+/);
    await chooseCustomer(page, /Remote investment-linked sale \(gets this survey\)$/);
    actions.push("choose the synthetic customer");
    await expect(page.getByText("This customer", { exact: true })).toBeVisible();
    await expect(page.getByText("Synthetic Test Customer")).toHaveCount(0); // no personal detail
    await accessible(page);
    await plainWords(page);
    await shoot(page, "401-playground-setup", [1280, 1440, 1920, 1024, 390]);
    await page.setViewportSize({ width: 1280, height: 800 });
    await startTest(page);
    actions.push("Start conversation");
    record("J1_start_from_playground", actions);
    expect(actions.length).toBeLessThanOrEqual(3);
    // Journeys 6 and 25: the largest insurance survey to its end; the current question and the
    // reply controls never leave the screen, focus is on them and nothing scrolls sideways.
    let turns = 0;
    const inReach = async () => {
      turns += 1;
      // The panel fits itself to the window; after the window changes size that takes a frame.
      await expect
        .poll(
          async () => {
            const fitted = await area(page).boundingBox();
            return fitted!.y + fitted!.height;
          },
          { message: "reply controls below the window", timeout: 2000 },
        )
        .toBeLessThanOrEqual(800);
      const box = await area(page).boundingBox();
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(await page.evaluate(() => window.scrollY)).toBe(0); // the page itself never scrolled
      expect(
        await area(page).evaluate((el) => el.contains(document.activeElement)),
        "keyboard focus is on the reply controls",
      ).toBe(true);
      const history = page.getByTestId("conversation-history");
      // Read after the browser has laid the turn out (a frame later at most).
      await expect
        .poll(() => history.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight), {
          message: "the newest turn is in view",
          timeout: 2000,
        })
        .toBeLessThanOrEqual(2);
    };
    await inReach();
    await expect(area(page).getByText(/Customer agrees to continue · Mandatory/)).toBeVisible();
    await accessible(page);
    await plainWords(page);
    await shoot(page, "402-conversation-start");
    await page.setViewportSize({ width: 1280, height: 800 });
    await play(page, {}, async () => {
      await inReach();
      // A hesitant customer: now and then an optional question is first answered unclearly, so
      // the assistant asks again and the conversation grows long (AC-F006-067: 40 turns).
      if (
        turns % 2 === 0 &&
        (await area(page)
          .getByText(/· Optional$/)
          .isVisible())
      ) {
        const before = await question(page);
        await press(page, "Answer is unclear");
        if ((await question(page)) !== before) return;
        await inReach();
      }
      if (turns === 12) {
        await accessible(page);
        await plainWords(page);
        await page.screenshot({ path: `${OUT}/403-conversation-long-1280.png` });
      }
    });
    expect(turns).toBeGreaterThanOrEqual(15);
    const said = Number(await page.getByTestId("conversation-history").getAttribute("data-turns"));
    expect(said, "turns in the conversation").toBeGreaterThanOrEqual(40);
    record("J6_long_insurance_conversation", [`${turns} replies`, `${said} turns said in all`]);
    // Earlier parts are folded to one line each and can be opened again.
    const folded = page.getByRole("button", { name: /identity verification.*· \d+ turns?/ });
    await expect(folded).toHaveAttribute("aria-expanded", "false");
    await folded.click();
    await expect(folded).toHaveAttribute("aria-expanded", "true");
    await expect(
      page.getByTestId("conversation-history").getByText("Checked privately"),
    ).toBeVisible();
    await expect(page.getByText("Synthetic Test Customer")).toHaveCount(0);
    await expect(area(page).getByText("Completed — test conversation")).toBeVisible();
    await expect(
      area(page).getByText(/Whether the answers are satisfactory is decided later/),
    ).toBeVisible();
    await expect(page.locator("main")).not.toContainText(/\bPassed\b|\bPASS\b/);
    await accessible(page);
    await plainWords(page);
    await shoot(page, "404-conversation-completed", [1280, 1440, 1920, 1024, 390]);
    // The summary.
    await page.getByRole("link", { name: "See the summary" }).click();
    await expect(page.getByRole("heading", { name: "How the conversation ended" })).toBeVisible();
    await expect(page.getByText("Completed — test conversation").first()).toBeVisible();
    await expect(page.getByText("Remote investment-linked sale").first()).toBeVisible();
    await expect(page.getByText(/It is not a pass/)).toBeVisible();
    await expect(page.getByText(/in a test conversation/).first()).toBeVisible();
    await expect(page.getByRole("cell", { name: "Checked privately" }).first()).toBeVisible();
    await expect(page.getByTestId("summary-results")).toContainText("Verified");
    await expect(page.getByTestId("summary-results")).toContainText(/1 of \d tr(y|ies) used/);
    // Four separate results: a completed conversation is never shown as a compliance pass.
    await expect(page.getByTestId("summary-results")).toContainText("Not carried out in a test");
    await accessible(page);
    await plainWords(page);
    await shoot(page, "405-summary-completed", [1280, 1440, 1920, 1024, 390]);
    // Journey 20 (in a test): the flow of the survey with the path this test took.
    await page.getByRole("link", { name: "Conversation flow" }).click();
    await expect(page.getByText("The path this test took:")).toBeVisible();
    await expect(page.getByText("Asked").first()).toBeVisible();
    await page.getByRole("button", { name: "Open all sections" }).click();
    await expect(page.getByText("Ended: not a good time").first()).toBeVisible();
    await expect(page.getByText("Ended: human assistance requested")).toBeVisible();
    await accessible(page);
    await plainWords(page);
    await shoot(page, "406-flow-in-test", [1280, 1440, 1920, 1024, 390]);
    await page.getByRole("radio", { name: "List" }).check({ force: true });
    await expect(page.getByRole("button", { name: "Open all sections" })).toHaveCount(0);
    await accessible(page);
    await shoot(page, "407-flow-list");
    await signOut(page);
  });

  test("non-insurance test with details entered by hand: routing, a corrected answer, reload, duplicate and stale replies, repeat", async ({
    page,
    context,
  }) => {
    test.setTimeout(180_000);
    await signIn(page, OPS, "/playground");
    await chooseSurvey(page, SERVICE);
    // Journey 5: the customer is entered with the program's own fields; no JSON anywhere.
    await chooseCustomer(page, "Enter customer details…");
    await expect(page.locator("textarea")).toHaveCount(0);
    await page.getByLabel("Display name").fill("Synthetic Hand Entered");
    await page.getByLabel("Ticket reference").fill("SR-445566");
    await page.getByLabel("Category").selectOption("BILLING");
    // A date and time is picked, in UTC, and the label says so; no timestamp is typed.
    await expect(page.getByLabel("Closed at (UTC)")).toHaveAttribute("type", "datetime-local");
    await page.getByLabel("Closed at (UTC)").fill("2026-12-18T01:30");
    await page.getByLabel("Campaign code").fill("SYN_M3");
    await page.getByRole("checkbox", { name: /Next steps/i }).check();
    await accessible(page);
    await shoot(page, "410-setup-manual", [1280, 1440, 1920, 1024, 390]);
    await startTest(page);
    await expect(page.getByText("synthetic customer: Entered for this test")).toBeVisible();
    await press(page, "Agrees to continue now");
    await press(page, "Yes");
    // The tester typed the name, so they can answer in the customer's own words.
    await area(page).getByRole("button", { name: "Enter an answer manually" }).click();
    await type(page, "Synthetic Hand Entered");
    expect(await question(page)).toBe("Issue resolved");
    await press(page, "Yes");
    expect(await question(page)).toBe("Satisfaction score");
    // A number outside the range is refused by the service, in words, and nothing moves.
    const token = await area(page).getAttribute("data-turn");
    await area(page).getByRole("textbox").fill("99");
    await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/turns")),
      area(page).getByRole("textbox").press("Enter"),
    ]);
    await expect(area(page).getByText("That answer does not fit this question")).toBeVisible();
    await expect(area(page)).toHaveAttribute("data-turn", token!);
    await type(page, "9");
    // Journey 10: resolved and satisfied, so "What could be better" is not asked.
    expect(await question(page)).toBe("Preferred follow-up");
    // Journey 23: a reload continues where the conversation is, with everything said so far.
    const words = async () =>
      ((await page.getByTestId("conversation-history").textContent()) ?? "").replace(/\s+/g, "");
    const said = await words();
    await page.reload();
    await expect(area(page)).toHaveAttribute("data-question", "Preferred follow-up");
    expect(await words()).toBe(said);
    await page.getByRole("button", { name: /Greeting and introduction · \d+ turns/ }).click();
    await expect(page.getByText("Hello, this is", { exact: false })).toHaveCount(1); // not repeated
    // Journey 12: the customer changes an earlier answer; a new question now applies.
    await area(page).getByRole("button", { name: "Change an earlier answer" }).click();
    await expect(area(page).getByText(/questions asked next may change/)).toBeVisible();
    await area(page)
      .getByLabel("Which answer changes")
      .selectOption({ label: "Satisfaction score (now: 9)" });
    await accessible(page);
    await page.screenshot({ path: `${OUT}/411-change-an-answer-1440.png` });
    await type(page, "3");
    expect(await question(page)).toBe("What could be better");
    await expect(
      page
        .getByTestId("conversation-history")
        .getByText("Changed the answer to “Satisfaction score” to: 3"),
    ).toBeVisible();
    await type(page, "Faster replies, please.");
    expect(await question(page)).toBe("Preferred follow-up");
    // Journey 24: a double click sends one reply. The second click finds the button disabled.
    const before = await area(page).getAttribute("data-turn");
    const button = area(page).getByRole("group", { name: "Answer" }).getByRole("button").first();
    let posts = 0;
    page.on("request", (r) => {
      if (r.method() === "POST" && r.url().endsWith("/turns")) posts += 1;
    });
    await button.dblclick();
    await expect(area(page)).not.toHaveAttribute("data-turn", before!);
    expect(posts).toBe(1);
    // Stale state: the same test in a second tab answers first; this tab is told and moves on.
    const other = await context.newPage();
    await other.goto(page.url());
    await expect(other.getByTestId("reply-area")).toBeVisible();
    const here = await question(page);
    await Promise.all([
      other.waitForResponse((r) => r.url().endsWith("/turns")),
      other
        .getByTestId("reply-area")
        .getByRole("group", { name: "Answer" })
        .getByRole("button")
        .first()
        .click(),
    ]);
    await other.close();
    await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/turns")),
      area(page).getByRole("group", { name: "Answer" }).getByRole("button").last().click(),
    ]);
    await expect(
      area(page).getByText(/had already been answered, perhaps in another tab/),
    ).toBeVisible();
    expect(await question(page)).not.toBe(here);
    await page.screenshot({ path: `${OUT}/412-stale-reply-1440.png` });
    // Journey 27 (error): the connection drops while a reply is sent; nothing is lost.
    await page.route("**/bff/conversation-tests/*/turns", (route) => route.abort());
    const stuck = await area(page).getAttribute("data-turn");
    await area(page).getByRole("textbox").fill("No.");
    await area(page).getByRole("textbox").press("Enter");
    await expect(
      area(page).getByText(/could not confirm whether your reply arrived/),
    ).toBeVisible();
    // The page cannot know whether the reply arrived, so it never says nothing was recorded.
    await expect(area(page)).not.toContainText(/Nothing was recorded/i);
    await expect(area(page).getByRole("textbox")).toHaveValue("No."); // what was typed is kept
    await expect(area(page)).toHaveAttribute("data-turn", stuck!);
    await accessible(page);
    await page.screenshot({ path: `${OUT}/413-connection-lost-1440.png` });
    await page.unroute("**/bff/conversation-tests/*/turns");
    await reply(page, () => area(page).getByRole("button", { name: "Try again" }).click());
    await play(page);
    await expect(area(page).getByText("Completed — test conversation")).toBeVisible();
    await page.getByRole("link", { name: "See the summary" }).click();
    await expect(page.getByText("Answers changed by the customer")).toBeVisible();
    await expect(
      page.getByText(/Earlier answer: 9\. Both are kept on record\./).first(),
    ).toBeVisible();
    await expect(page.getByRole("cell", { name: /^3/ }).first()).toBeVisible();
    await shoot(page, "414-summary-with-a-changed-answer");
    // Journey 26: the same customer again, with nothing entered a second time.
    const first = page.url();
    await page.getByRole("button", { name: "Test again with the same customer" }).click();
    await page.waitForURL(
      (u) => /\/playground\/tests\//.test(u.pathname) && !first.includes(u.pathname),
    );
    record("J26_repeat_with_the_same_customer", ["Test again with the same customer"]);
    await expect(page.getByText("synthetic customer: Entered for this test")).toBeVisible();
    await press(page, "Agrees to continue now");
    await press(page, "Yes");
    await press(page, "Simulate a correct answer"); // the same record: the name still matches
    expect(await question(page)).toBe("Issue resolved");
    // The recent tests list the two runs, each with how it ended.
    await page.goto("/playground");
    await expect(page.getByRole("region", { name: "Your recent tests" })).toContainText(
      "Completed",
    );
    await expect(page.getByRole("region", { name: "Your recent tests" })).toContainText(
      "In progress",
    );
    await accessible(page);
    await shoot(page, "415-playground-with-recent-tests", [1280, 1440, 1920, 1024, 390]);
    await signOut(page);
  });

  test("how a conversation can end: verification failure, missing mandatory answer, callback, opt-out, human assistance, not a good time, declined", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await signIn(page, MAKER, "/playground");
    const summary = async () => {
      await page.getByRole("link", { name: "See the summary" }).click();
      await expect(page.getByRole("heading", { name: "How the conversation ended" })).toBeVisible();
      await plainWords(page);
      await accessible(page);
    };
    // Journey 8: verification fails. Nothing about the matter is said; the value is never shown.
    await open(page, SERVICE, /Satisfaction is a topic/);
    await press(page, "Agrees to continue now");
    await press(page, "Yes");
    await press(page, "Simulate an incorrect answer");
    await expect(area(page).getByText(/Name on the request · Mandatory/)).toBeVisible();
    await press(page, "Simulate an incorrect answer");
    expect(await ended(page)).toBe(true);
    await expect(area(page).getByText("Not completed — Could not verify")).toBeVisible();
    await expect(page.locator("main")).not.toContainText("Synthetic Service Customer");
    await expect(page.locator("main")).not.toContainText("SR-000123");
    await shoot(page, "420-verification-failed");
    await summary();
    const results = page.getByTestId("summary-results");
    await expect(results).toContainText("Could not verify");
    await expect(results).toContainText("2 of 2 tries used");
    // The test ran and the conversation did not complete: said apart, never as one mark.
    await expect(results).toContainText("Ran as expected");
    await expect(results).toContainText("Not completed");
    await expect(page.locator("main")).not.toContainText(/applied to this customer/);
    await expect(page.getByText("This is not a completed survey.")).toBeVisible();
    await expect(page.getByRole("cell", { name: "Checked privately" }).first()).toBeVisible();
    await expect(page.locator("main")).not.toContainText("Synthetic Service Customer");
    await shoot(page, "421-summary-verification-failed", [1280, 1440, 1920, 1024, 390]);
    // Journey 13: a mandatory question stays unclear, so the conversation is not completed.
    await open(page, SERVICE, /Satisfaction is a topic/);
    await play(page, { "Issue resolved": "unclear" }, undefined, "Satisfaction score");
    if ((await question(page)) === "Issue resolved") await press(page, "Answer is unclear");
    await play(page, { "Issue resolved": "unclear" });
    await expect(
      area(page).getByText(/Not completed — a mandatory question has no answer/),
    ).toBeVisible();
    await summary();
    await expect(
      page.getByRole("heading", { name: "Mandatory questions without an answer · 1" }),
    ).toBeVisible();
    await expect(page.getByText("Issue resolved").first()).toBeVisible();
    await shoot(page, "422-summary-mandatory-outstanding");
    // Journey 14: a callback is requested. It is recorded, never booked.
    await open(page, SERVICE, /Satisfaction is a topic/);
    await press(page, "Agrees to continue now");
    await area(page).getByRole("button", { name: "Something else happened" }).click();
    await page.screenshot({ path: `${OUT}/423-something-else-menu-1440.png` });
    await page.getByRole("menuitem", { name: "Asks to be called back" }).click();
    await area(page)
      .getByLabel(/When the customer would like to be called/)
      .fill("tomorrow after six");
    await expect(area(page).getByText("Nothing is booked or promised.")).toBeVisible();
    await reply(page, () => area(page).getByRole("button", { name: "Record the request" }).click());
    await expect(area(page).getByText("Not completed — Asked to be called back")).toBeVisible();
    await summary();
    await expect(
      page.getByText(/Asked to be called back\. Nothing was booked or promised/),
    ).toBeVisible();
    await expect(page.locator("main")).not.toContainText(
      /callback (has been |was )?(booked|scheduled)/i,
    );
    // Journey 15: opt-out ends the conversation at once and is not an ordinary refusal.
    await open(page, SERVICE, /Satisfaction is a topic/);
    await press(page, "Agrees to continue now");
    await somethingElse(page, "Asks not to be called again");
    await expect(
      area(page).getByText("Not completed — Asked not to be called again"),
    ).toBeVisible();
    await shoot(page, "424-opt-out");
    await summary();
    await expect(
      page.getByText("Asked not to be called again.", { exact: false }).first(),
    ).toBeVisible();
    // Journey 16: a person is asked for. A request is recorded; no transfer is claimed.
    await open(page, SERVICE, /Satisfaction is a topic/);
    await press(page, "Agrees to continue now");
    await somethingElse(page, "Asks for a person");
    await expect(area(page).getByText("Not completed — Human assistance requested")).toBeVisible();
    await summary();
    await expect(
      page.getByText(/Human assistance requested\. No transfer took place/),
    ).toBeVisible();
    await expect(page.locator("main")).not.toContainText(/transferred|handed over/i);
    // Journey 17: not a good time. Unavailability, worded apart from a refusal.
    await open(page, SERVICE, /Satisfaction is a topic/);
    await press(page, "Not a good time");
    await expect(area(page).getByText("Not completed — Not a good time")).toBeVisible();
    await expect(area(page)).not.toContainText(/declined|refus/i);
    // ... and the same from the opening question's own "No".
    await open(page, SERVICE, /Satisfaction is a topic/);
    await press(page, "Agrees to continue now");
    await press(page, "No");
    await expect(area(page).getByText("Not completed — Not a good time")).toBeVisible();
    // Journey 18: the customer declines to continue.
    await open(page, SERVICE, /Satisfaction is a topic/);
    await press(page, "Does not agree to continue");
    await expect(
      area(page).getByText("Not completed — Customer did not agree to continue"),
    ).toBeVisible();
    await open(page, SERVICE, /Satisfaction is a topic/);
    await press(page, "Agrees to continue now");
    await somethingElse(page, "Does not want to continue");
    await expect(
      area(page).getByText("Not completed — Customer declined to continue"),
    ).toBeVisible();
    await summary();
    await shoot(page, "425-summary-declined");
    // The tester can also simply end a test.
    await open(page, SERVICE, /Satisfaction is a topic/);
    await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/end")),
      page.getByRole("button", { name: "End test" }).click(),
    ]);
    await expect(area(page).getByText("Not completed — Ended by the tester")).toBeVisible();
    await signOut(page);
  });

  test("questions that are not needed, and applicability that could not be determined", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signIn(page, CHECKER, "/playground");
    // Journey 9: a conditional section does not apply to this customer (no replacement).
    await open(page, GENERAL, /Ordinary sale/);
    await play(page);
    await page.getByRole("link", { name: "See the summary" }).click();
    const notNeeded = page.getByRole("region").filter({ hasText: "Not needed for this customer" });
    await expect(
      page.getByRole("heading", { name: /Not needed for this customer · [1-9]/ }),
    ).toBeVisible();
    await expect(notNeeded.first()).toBeVisible();
    await plainWords(page);
    await shoot(page, "430-summary-not-needed");
    // Journey 11: a customer detail is missing, so a section could not be determined. It is
    // listed apart from "not needed" and never as covered.
    await open(page, PRIORITY, /Previous score not provided/);
    await play(page);
    await expect(
      page.getByRole("listitem").filter({ hasText: "Could not be determined" }).first(),
    ).toBeVisible();
    await shoot(page, "431-conversation-could-not-be-determined");
    await page.getByRole("link", { name: "See the summary" }).click();
    await expect(
      page.getByRole("heading", { name: /Could not be determined · [1-9]/ }),
    ).toBeVisible();
    await expect(
      page.getByText(/A customer detail needed to decide this was not provided/).first(),
    ).toBeVisible();
    await plainWords(page);
    await accessible(page);
    await shoot(page, "432-summary-could-not-be-determined", [1280, 1440, 1920, 1024, 390]);
    await page.getByRole("link", { name: "Conversation flow" }).click();
    await expect(page.getByText("Could not be determined").first()).toBeVisible();
    await shoot(page, "433-flow-could-not-be-determined");
    await signOut(page);
  });

  test("a valid draft tested from Survey Studio in two actions; a held version tested under a prominent notice", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    // Journey 2: the maker's draft, opened from the survey itself. The survey is already chosen.
    await signIn(page, MAKER, "/studio");
    await page
      .getByRole("link", { name: /Service follow-up — standard/ })
      .first()
      .click();
    await expect(page.getByRole("link", { name: "Test conversation" })).toBeVisible();
    await page.getByRole("button", { name: "Create new draft from this version" }).click();
    await expect(page.getByText("Draft", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Test conversation" })).toBeVisible();
    await shoot(page, "440-studio-test-conversation-button");
    const actions: string[] = [];
    await page.getByRole("link", { name: "Test conversation" }).click();
    await expect(page.getByRole("combobox", CUSTOMER)).toBeVisible();
    await expect(page.getByRole("combobox", SURVEY)).toHaveValue(/[0-9a-f-]{36}/);
    actions.push("Test conversation (on the survey; the survey and a saved customer are chosen)");
    // The draft is what is chosen and what is tested, and the page says so.
    await expect(page.getByTestId("chosen-survey")).toContainText("Draft");
    await startTest(page);
    actions.push("Start conversation");
    await expect(page.locator("header").getByText("Draft", { exact: true })).toBeVisible();
    record("J3_start_from_survey_studio", actions);
    expect(actions.length).toBeLessThanOrEqual(2);
    await press(page, "Agrees to continue now");
    await expect(page.getByRole("link", { name: "Start a new test" })).toBeVisible();
    await signOut(page);
    // Journey 19: the checker puts the live priority survey on hold; it can still be tested,
    // and every screen says that it cannot be used for calls to customers.
    await signIn(page, CHECKER, "/studio");
    await page
      .getByRole("link", { name: /Service follow-up — priority/ })
      .first()
      .click();
    await page.getByRole("button", { name: "Stop using this version" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("combobox").first().selectOption({ index: 1 });
    await dialog.getByRole("textbox").fill("Synthetic hold for the Playground test");
    await dialog.getByRole("button", { name: /Put on hold|Stop using/ }).click();
    await expect(page.getByText(/On hold/).first()).toBeVisible();
    await page.getByRole("link", { name: "Test conversation" }).click();
    const notice = page.getByText(
      /This survey version is on hold\. It cannot be used for calls to customers\. It can still be tested here/,
    );
    await expect(notice).toBeVisible();
    await accessible(page);
    await shoot(page, "441-setup-held-version", [1280, 1440, 1920, 1024, 390]);
    await startTest(page);
    await expect(notice).toBeVisible();
    await shoot(page, "442-conversation-held-version");
    await Promise.all([
      page.waitForResponse((r) => r.url().endsWith("/end")),
      page.getByRole("button", { name: "End test" }).click(),
    ]);
    await page.getByRole("link", { name: "See the summary" }).click();
    await expect(notice).toBeVisible();
    await shoot(page, "443-summary-held-version");
    // Released again, so nothing of this test is left behind for the screens that follow.
    await page.goto("/studio");
    await page
      .getByRole("link", { name: /Service follow-up — priority/ })
      .first()
      .click();
    await page.getByRole("button", { name: /Release hold|Use this version again/ }).click();
    const release = page.getByRole("dialog");
    if (await release.isVisible().catch(() => false)) {
      const box = release.getByRole("textbox");
      if (await box.isVisible().catch(() => false)) await box.fill("Synthetic release");
      await release.getByRole("button", { name: /Release|Use/ }).click();
    }
    await expect(page.getByText("On hold · not in use")).toHaveCount(0);
    await signOut(page);
  });

  test("the conversation flow for a survey reader without the test permission; who sees what", async ({
    page,
  }) => {
    // Journey 20: a supervisor may read surveys and cannot start a test.
    await signIn(page, SUPERVISOR, "/");
    await primaryNav(page).getByRole("link", { name: "Conversation Playground" }).click();
    await expect(page.getByRole("heading", { name: "Choose a survey" })).toBeVisible();
    const select = page.getByRole("combobox", SURVEY);
    const value = await select
      .locator("option")
      .filter({ hasText: ILP })
      .first()
      .getAttribute("value");
    await page.goto(`/playground/flow/${value}`);
    await expect(
      page.getByRole("heading", { name: "The conversation, from start to finish" }),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Test this conversation" })).toHaveCount(0);
    await expect(page.getByText("Checked by the platform").first()).toBeVisible();
    await expect(page.getByText("Ended: not a good time").first()).toBeVisible();
    await plainWords(page);
    await accessible(page);
    await shoot(page, "450-flow-collapsed", [1280, 1440, 1920, 1024, 390]);
    await page.getByRole("button", { name: "Open all sections" }).click();
    await expect(page.getByText("Checked privately").first()).toBeVisible();
    await expect(page.getByText(/asked only when/i).first()).toBeVisible();
    await plainWords(page);
    await accessible(page);
    await shoot(page, "451-flow-open", [1280, 1440, 1920, 1024, 390]);
    // The service refuses a test to this person; the page never offered one.
    const refused = await page.request.post("/bff/conversation-tests", {
      data: { survey_version_id: value, customer: { saved_example_id: "remote-ilp" } },
    });
    expect([401, 403]).toContain(refused.status());
    await signOut(page);
    // A platform administrator alone has neither the test nor the survey permission (M2-F1).
    await signIn(page, ADMIN, "/");
    await expect(
      primaryNav(page).getByRole("link", { name: "Conversation Playground" }),
    ).toHaveCount(0);
    await page.goto("/playground");
    await expect(page).toHaveURL(/\/forbidden/);
    await page.goto("/");
    await signOut(page);
  });

  test("advanced testing for an authorised technical tester; absent and refused for everyone else", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    // Journey 22: a maker never sees the advanced area, and asking for it by address shows nothing.
    await signIn(page, MAKER, "/playground");
    await open(page, SERVICE, /Satisfaction is a topic/);
    const makers = page.url();
    await expect(page.getByText("Advanced testing")).toHaveCount(0);
    for (const asked of ["?adv=prompt&src=canonical", "?tab=advanced&adv=prompt&src=canonical"]) {
      await page.goto(`${makers}${asked}`);
      await expect(area(page)).toBeVisible(); // the conversation, not the advanced area
      await expect(page.getByText("Advanced testing")).toHaveCount(0);
    }
    await expect(page.locator("main")).not.toContainText(/Canonical|Provider-safe/);
    await signOut(page);
    // Journey 21: the technical tester (two existing roles) runs the same test and inspects it.
    await signIn(page, TESTER, "/playground");
    await chooseSurvey(page, SERVICE);
    await chooseCustomer(page, /Satisfaction is a topic/);
    const options = page.getByRole("button", { name: /Advanced testing options/ });
    await expect(options).toHaveAttribute("aria-expanded", "false"); // closed until asked for
    await options.click();
    await page.getByRole("radio", { name: "Hybrid" }).check({ force: true });
    await shoot(page, "460-setup-advanced-options");
    await startTest(page);
    // Its own tab, one choice from the conversation and never opened unless chosen.
    const tabs = page.getByRole("navigation", { name: "Parts of this test" });
    const advanced = tabs.getByRole("link", { name: "Advanced testing" });
    await expect(advanced).toBeVisible();
    await expect(page.getByRole("link", { name: "Generated prompt" })).toHaveCount(0);
    await plainWords(page); // closed: the standard screen stays free of technical words
    await press(page, "Agrees to continue now");
    await press(page, "Yes");
    await advanced.click();
    await page.getByRole("link", { name: "Generated prompt" }).click();
    const block = page.getByRole("region", { name: "Provider-safe content" });
    await expect(block).toContainText("Name on the request");
    await expect(block).not.toContainText("Synthetic Service Customer"); // nothing on file
    await expect(block).not.toContainText("Issue resolved"); // withheld until verification
    await expect(
      page.getByText(/characters · about .* tokens \(an estimate: characters ÷ 4\)/),
    ).toBeVisible();
    await expect(
      page.getByText("Nothing is sent anywhere.", { exact: false }).first(),
    ).toBeVisible();
    await accessible(page);
    await shoot(page, "461-advanced-generated-prompt", [1280, 1440, 1920, 1024, 390]);
    await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.getByRole("button", { name: "Copy" }).click();
    await expect(page.getByText("Copied")).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await block.innerText());
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Save as file" }).click(),
    ]);
    expect(download.suggestedFilename()).toBe("provider-safe-step_by_step-test.txt");
    // The three ways of giving the conversation to a model, as JSON and as a readable prompt.
    for (const mode of ["Full workflow", "Hybrid"]) {
      await page.getByRole("radio", { name: mode }).click({ force: true });
      await expect(page).toHaveURL(
        new RegExp(`mode=${mode === "Hybrid" ? "HYBRID" : "FULL_WORKFLOW"}`),
      );
      await expect(block).toContainText("s0");
    }
    await page.getByRole("radio", { name: "JSON" }).click({ force: true });
    await expect(block).toContainText('"delivery_mode": "HYBRID"');
    await expect(block).toContainText('"release": "BEFORE_VERIFICATION"');
    // A preview "after verification" is for no customer and releases nothing of this test.
    await page
      .getByRole("radio", { name: "Whole survey · preview after verification" })
      .click({ force: true });
    await expect(page.getByText("A preview for no particular customer.")).toBeVisible();
    await expect(block).toContainText('"release": "VERIFIED"');
    await expect(block).not.toContainText("SR-000123");
    await shoot(page, "462-advanced-preview-after-verification");
    await page.getByRole("radio", { name: "This test, as it is now" }).click({ force: true });
    await expect(block).toContainText('"release": "BEFORE_VERIFICATION"'); // this test is unverified
    // The canonical workflow is marked as internal and is not a prompt.
    await page.getByRole("radio", { name: "Canonical workflow (internal)" }).click({ force: true });
    await expect(page.getByText("Internal document. Not a prompt.")).toBeVisible();
    await expect(page.getByRole("region", { name: "Canonical workflow JSON" })).toContainText(
      "step:verification.display_name",
    );
    await expect(page.getByRole("region", { name: "Canonical workflow JSON" })).not.toContainText(
      "Synthetic Service Customer",
    );
    await accessible(page);
    await shoot(page, "463-advanced-canonical-workflow");
    // Technical responses and the execution trace: the platform's own record of this test.
    await tabs.getByRole("link", { name: "Conversation", exact: true }).click();
    await area(page).getByRole("button", { name: "Simulate a correct answer" }).click();
    await expect(area(page)).toHaveAttribute("data-question", "Issue resolved");
    await press(page, "No");
    // From a conversation of any length, the trace is two choices away and needs no scrolling.
    await advanced.click();
    await page.getByRole("link", { name: "Technical responses" }).click();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    const responses = page.getByRole("region", { name: "Technical responses" });
    await expect(responses).toContainText("service.issue_resolved");
    await expect(responses).toContainText("Checked privately");
    await expect(responses).not.toContainText("Synthetic Service Customer");
    await accessible(page);
    await shoot(page, "464-advanced-technical-responses", [1280, 1440, 1920, 1024, 390]);
    await page.getByRole("link", { name: "Execution trace" }).click();
    const trace = page.getByRole("region", { name: "Execution trace" });
    await expect(trace).toContainText("RUN_STARTED");
    await expect(trace).toContainText("submit_answer");
    await expect(trace).toContainText("CONTEXT_DELIVERED");
    await expect(page.getByText("HYBRID · HYBRID")).toBeVisible(); // the mode chosen at the start
    await accessible(page);
    await shoot(page, "465-advanced-trace", [1280, 1440, 1920, 1024, 390]);
    await page.getByRole("link", { name: "Show only rejected actions" }).click();
    await expect(page.getByText("No action was rejected in this test.")).toBeVisible();
    await signOut(page);
  });

  test("states: a test that does not exist, another person's test, a draft that cannot be tested yet", async ({
    page,
  }) => {
    await signIn(page, OPS, "/playground");
    await open(page, SERVICE, /Satisfaction is a topic/);
    const mine = page.url();
    await page.goto("/playground/tests/00000000-0000-4000-8000-000000000001");
    await expect(page.getByText(/not found|could not be found/i).first()).toBeVisible();
    await signOut(page);
    await signIn(page, CHECKER, mine.replace("http://localhost:3000", ""));
    await expect(page.getByText(/not found|could not be found/i).first()).toBeVisible(); // not theirs
    await expect(page.getByTestId("reply-area")).toHaveCount(0);
    await page.goto("/playground?version=00000000-0000-4000-8000-000000000002");
    await expect(page.getByText(/This test could not be found|could not be found/)).toBeVisible();
    await accessible(page);
    await shoot(page, "470-survey-not-found");
    // A survey that cannot be run as a conversation says so, and says what to do about it.
    const select = page.getByRole("combobox", SURVEY);
    const placeholder = await select
      .locator("option")
      .filter({ hasText: /non-executable/ })
      .first()
      .getAttribute("value");
    await select.selectOption(placeholder!);
    await expect(page.getByText(/This survey cannot be tested yet\./)).toBeVisible();
    await expect(page.getByRole("button", { name: "Start conversation" })).toBeDisabled();
    // The page is still arriving for a moment after the survey is chosen; wait until it has.
    await page.waitForLoadState("networkidle");
    await expect(page).toHaveTitle(/.+/);
    await accessible(page);
    await plainWords(page);
    await shoot(page, "471-survey-cannot-be-tested", [1280, 1440, 1920, 1024, 390]);
    await signOut(page);
  });

  test("small screens: the conversation and the summary stay usable on a tablet and a phone", async ({
    page,
  }) => {
    await signIn(page, OPS, "/playground");
    await open(page, SERVICE, /Satisfaction is a topic/);
    await press(page, "Agrees to continue now");
    await press(page, "Yes");
    await press(page, "Simulate a correct answer");
    for (const [w, h] of [
      [1024, 768],
      [390, 844],
    ] as const) {
      await page.setViewportSize({ width: w, height: h });
      await page.evaluate(() => window.scrollTo(0, 0));
      await noSidewaysScroll(page);
      const send = area(page).getByRole("group", { name: "Answer" }).getByRole("button").first();
      await send.scrollIntoViewIfNeeded();
      await expect(send).toBeInViewport();
      await accessible(page);
      await page.screenshot({
        path: `${OUT}/480-conversation-in-progress-${w}.png`,
        fullPage: true,
      });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await press(page, "Yes");
    await type(page, "8");
    expect(await question(page)).toBe("Preferred follow-up");
    await area(page).getByRole("button", { name: "Something else happened" }).click();
    await expect(page.getByRole("menuitem", { name: "Asks to be called back" })).toBeInViewport();
    await page.keyboard.press("Escape");
    await page.setViewportSize({ width: 1440, height: 900 });
    await shoot(page, "481-conversation-in-progress");
    await signOut(page);
  });
});
