// CP-04 Milestone 3 closure (owner instruction of 2 Jan 2027): the refinements of the
// Conversation Playground in a real browser, against the real backend and the real engine.
// Covers AC-F006-045, 053..057, 064, 067, 068 and the closure criteria AC-F006-075..082:
// the Standards and Compliance persona; reply controls in reach at every width and with a
// notice or an error on the screen; a reply whose response was lost after it was recorded;
// rate-limit and temporary-failure recovery; repeated clicks; reload; an unsaved draft
// (save and test); questions that share a title; the flow picture (legend, conditional
// sections, alternative endings, following an answer to where it leads); held and withdrawn
// versions. Synthetic data only; no model, no voice, no telephone call.
import AxeBuilder from "@axe-core/playwright";
import type { Page, Route } from "@playwright/test";
import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "../fixtures";
import { primaryNav, signIn, signOut } from "../helpers";

const SNC = "Synthetic Standards and Compliance Officer";
const MAKER = "Synthetic Survey Maker";
const CHECKER = "Synthetic Survey Checker";
const OPS = "Synthetic Operations Officer";
const OUT = ".local/screenshots";
const SERVICE = /Service follow-up — standard \(synthetic\) · Version \d+$/;
const PRIORITY = /Service follow-up — priority \(synthetic\) · Version \d+$/;
const ILP = /remote sale \(synthetic\) · Version \d+$/;
const SURVEY = { name: "Survey", exact: true } as const;
const CUSTOMER = { name: "Synthetic customer", exact: true } as const;
const TECHNICAL =
  /STEP_BY_STEP|FULL_WORKFLOW|HYBRID|turn_token|state_id|\bs0\d\d\b|step:|gate:|section:|snapshot|JSON|prompt|tokens?\b|disposition|end_reason|IDENTITY_|INCOMPLETE|NOT_APPLICABLE|UNRESOLVED|[0-9a-f]{8}-[0-9a-f]{4}-/;
const SIZES = [
  [1920, 1080],
  [1440, 900],
  [1280, 800],
  [1024, 768],
  [390, 844],
] as const;
const measured: Record<string, { primary_actions: number; actions: string[] }> = {};
const record = (journey: string, actions: string[]) => {
  measured[journey] = { primary_actions: actions.length, actions };
  writeFileSync(".local/cp04-m3-closure-journeys.json", JSON.stringify(measured, null, 2));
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
const plainWords = async (page: Page) =>
  expect(await page.locator("main").innerText()).not.toMatch(TECHNICAL);
async function noSidewaysScroll(page: Page) {
  const wider = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(wider, "horizontal page overflow in px").toBeLessThanOrEqual(1);
}
async function shoot(page: Page, name: string, sizes: readonly (readonly [number, number])[]) {
  for (const [w, h] of sizes) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => window.scrollTo(0, 0));
    await noSidewaysScroll(page);
    await page.screenshot({ path: `${OUT}/${name}-${w}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}
const area = (page: Page) => page.getByTestId("reply-area");
const question = async (page: Page) => (await area(page).getAttribute("data-question")) ?? "";

async function chooseSurvey(page: Page, survey: RegExp) {
  const select = page.getByRole("combobox", SURVEY);
  const value = await select
    .locator("option")
    .filter({ hasText: survey })
    .first()
    .getAttribute("value");
  await select.selectOption(value!);
  await expect(page.getByRole("combobox", CUSTOMER)).toBeVisible();
  return value!;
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
/** Every reply control is on the screen, inside the window, and none is cut off. */
async function controlsInReach(page: Page, height: number, what: string) {
  // The panel fits itself to the window; after the window changes size that takes a frame.
  await expect
    .poll(
      async () => {
        const fitted = await area(page).boundingBox();
        return fitted!.y + fitted!.height;
      },
      { message: `${what}: reply area below the window`, timeout: 2000 },
    )
    .toBeLessThanOrEqual(height);
  const box = await area(page).boundingBox();
  expect(box!.y, `${what}: reply area above the window`).toBeGreaterThanOrEqual(0);
  expect(await page.evaluate(() => window.scrollY), `${what}: the page scrolled`).toBe(0);
  const clipped = await area(page).evaluate((el) => el.scrollHeight - el.clientHeight);
  expect(clipped, `${what}: reply controls cut off inside their panel, in px`).toBeLessThanOrEqual(
    1,
  );
  for (const name of ["Answer is unclear", "Something else happened"])
    await expect(area(page).getByRole("button", { name })).toBeInViewport({ ratio: 1 });
  const history = await page.getByTestId("conversation-history").boundingBox();
  expect(history!.height, `${what}: room left for the conversation`).toBeGreaterThanOrEqual(44);
}

test.describe.serial("CP-04 Milestone 3 closure: refined Conversation Playground", () => {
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

  test("a Standards and Compliance officer tests a survey: three actions, every width, flow and summary, no advanced area", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1280, height: 800 });
    await signIn(page, SNC, "/");
    await primaryNav(page).getByRole("link", { name: "Conversation Playground" }).click();
    await expect(
      page.getByRole("heading", { name: "Conversation Playground", level: 1 }),
    ).toBeVisible();
    // The three steps are a numbered list, each named.
    for (const step of [
      /Step 1:\s*Choose the survey/,
      /Step 2:\s*Choose the synthetic customer/,
      /Step 3:\s*Start the conversation/,
    ])
      await expect(page.getByRole("heading", { name: step })).toBeVisible();
    await expect(
      page.getByText(/fixed rules check each reply, and no AI\s+model takes part/),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Start conversation" })).toBeDisabled();
    // Surveys are grouped by status; no survey is called "Live".
    const groups = await page
      .getByRole("combobox", SURVEY)
      .locator("optgroup")
      .evaluateAll((els) => els.map((e) => e.getAttribute("label")));
    expect(groups[0]).toBe("Published");
    await expect(page.locator("main")).not.toContainText(/\bLive\b/);
    await expect(page.getByText("Advanced testing")).toHaveCount(0);
    const actions: string[] = [];
    await chooseSurvey(page, SERVICE);
    actions.push("choose the survey");
    await expect(page.getByTestId("chosen-survey")).toContainText("Published");
    await expect(page.getByTestId("chosen-survey")).toContainText("Test only");
    await chooseCustomer(page, /Satisfaction is a topic/);
    actions.push("choose the synthetic customer");
    await accessible(page);
    await plainWords(page);
    await shoot(page, "501-setup-three-steps", SIZES);
    await page.setViewportSize({ width: 1280, height: 800 });
    await startTest(page);
    actions.push("Start conversation");
    record("J1_standards_and_compliance_start", actions);
    expect(actions.length).toBeLessThanOrEqual(3);
    // The conversation reads as a conversation: each side is named, and the platform apart.
    const history = page.getByTestId("conversation-history");
    await expect(history.locator('[data-who="ASSISTANT"]').first()).toBeVisible();
    await expect(history.getByText("Exact wording required").first()).toBeVisible();
    await expect(page.locator("main")).not.toContainText("Said word for word");
    await expect(page.getByText(/no AI model is conducting this conversation/)).toBeVisible();
    await press(page, "Agrees to continue now");
    await press(page, "Yes");
    // Verification: shortcuts in words; the platform still decides; nothing on file is shown.
    for (const name of [
      "Simulate a correct answer",
      "Simulate an incorrect answer",
      "Enter an answer manually",
    ])
      await expect(area(page).getByRole("button", { name })).toBeVisible();
    await press(page, "Simulate an incorrect answer");
    await expect(history.getByText(/Platform:.*Did not match/)).toBeVisible();
    await press(page, "Simulate a correct answer");
    expect(await question(page)).toBe("Issue resolved");
    await expect(page.locator("main")).not.toContainText("Synthetic Service Customer");
    await press(page, "Yes");
    await expect(history.locator('[data-who="CUSTOMER"]').last()).toContainText("Yes");
    // A short scale is answered with one click; the exact number can still be typed.
    expect(await question(page)).toBe("Satisfaction score");
    const scale = area(page).getByRole("group", { name: /A number from 0 to 10: choose one/ });
    await expect(scale.getByRole("button")).toHaveCount(11);
    await expect(area(page).getByRole("textbox")).toBeVisible();
    await expect(area(page).getByRole("textbox")).toBeFocused();
    // Reply controls in reach at every width and height asked for.
    for (const [w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(150);
      await noSidewaysScroll(page);
      if (w >= 1280) await controlsInReach(page, h, `${w}x${h}`);
      else {
        // Narrow: the question and its controls come before the progress list, which is folded.
        const toggle = page.getByTestId("progress-panel").getByRole("button");
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await expect(toggle).toContainText("Now: Service satisfaction");
        const nine = scale.getByRole("button", { name: "9", exact: true });
        await nine.scrollIntoViewIfNeeded();
        await expect(nine).toBeInViewport({ ratio: 1 });
        await expect(
          area(page).getByRole("button", { name: "Something else happened" }),
        ).toBeVisible();
      }
      await accessible(page);
      await page.screenshot({ path: `${OUT}/502-conversation-${w}x${h}.png` });
    }
    await page.setViewportSize({ width: 390, height: 844 });
    const toggle = page.getByTestId("progress-panel").getByRole("button");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByTestId("progress-summary")).toBeVisible();
    await page.screenshot({ path: `${OUT}/503-progress-open-390.png`, fullPage: true });
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.getByTestId("progress-summary")).toContainText(
      /parts finished\. Now: Service satisfaction/,
    );
    await reply(page, () => scale.getByRole("button", { name: "9", exact: true }).click());
    expect(await question(page)).toBe("Preferred follow-up"); // 9: nothing to improve
    // Focus is back on the answer after every reply, and a menu does not trap it.
    await expect(
      area(page).getByRole("group", { name: "Answer" }).getByRole("button").first(),
    ).toBeFocused();
    await area(page).getByRole("button", { name: "Something else happened" }).click();
    await expect(page.getByRole("menuitem", { name: "Asks to be called back" })).toBeInViewport();
    await page.screenshot({ path: `${OUT}/504-something-else-menu-1280.png` });
    await page.keyboard.press("Escape");
    await expect(area(page).getByRole("button", { name: "Something else happened" })).toBeFocused();
    // Why a question was skipped: the flow marks it and says its condition.
    const tabs = page.getByRole("navigation", { name: "Parts of this test" });
    await tabs.getByRole("link", { name: "Conversation flow" }).click();
    await expect(page.getByTestId("flow-legend")).toContainText("Always asked");
    await expect(page.getByTestId("flow-legend")).toContainText(
      "Asked only when a condition is met",
    );
    await expect(page.getByTestId("flow-legend")).toContainText("Alternative ending");
    const skipped = page.locator('[data-mark="Not needed for this customer"]');
    await expect(skipped).toContainText("What could be better");
    await expect(skipped).toContainText(/Asked only when/);
    await expect(page.locator('[data-mark="Current question"]')).toContainText(
      "Preferred follow-up",
    );
    await accessible(page);
    await plainWords(page);
    await shoot(page, "505-flow-path-in-test", SIZES);
    // The advanced area is not offered, and asking for it by address shows the conversation.
    await expect(tabs.getByRole("link", { name: "Advanced testing" })).toHaveCount(0);
    const address = page.url().split("?")[0]!;
    await page.goto(`${address}?tab=advanced&adv=trace`);
    await expect(area(page)).toBeVisible();
    await expect(page.getByText("Execution trace")).toHaveCount(0);
    // Changing an earlier answer from the same place; the skipped question is then asked.
    await area(page).getByRole("button", { name: "Change an earlier answer" }).click();
    await area(page)
      .getByLabel("Which answer changes")
      .selectOption({ label: "Satisfaction score (now: 9)" });
    await reply(page, () =>
      area(page)
        .getByRole("group", { name: /choose one/ })
        .getByRole("button", { name: "3", exact: true })
        .click(),
    );
    expect(await question(page)).toBe("What could be better");
    await type(page, "Faster replies.");
    await press(page, "Yes, by phone");
    // "Next steps" is a conditional section: asked only when it is one of the customer's topics.
    if ((await question(page)) === "Next steps understood") await press(page, "Yes");
    await type(page, "No.");
    await expect(area(page).getByText("Completed — test conversation")).toBeVisible();
    await page.getByRole("link", { name: "See the summary" }).click();
    const results = page.getByTestId("summary-results");
    for (const words of ["Ran as expected", "Completed", "Verified", "Not carried out in a test"])
      await expect(results).toContainText(words);
    await expect(results).toContainText("2 of 2 tries used");
    await expect(
      page.getByText(/Earlier answer: 9\. Both are kept on record\./).first(),
    ).toBeVisible();
    await expect(page.locator("main")).not.toContainText(/\bPassed\b|\bPASS\b/);
    await expect(page.locator("main")).not.toContainText(/applied to this customer/);
    await accessible(page);
    await plainWords(page);
    await shoot(page, "506-summary-completed", SIZES);
    // On a phone the responses are stacked, not a table that scrolls sideways.
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByRole("table")).toBeHidden();
    await expect(page.getByText("Response: ").first()).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
    // Repeat with the same customer: one action, a fresh test.
    const first = page.url();
    await page.getByRole("button", { name: "Test again with the same customer" }).click();
    await page.waitForURL(
      (u) => /\/playground\/tests\//.test(u.pathname) && !first.includes(u.pathname),
    );
    record("J26_standards_and_compliance_repeat", ["Test again with the same customer"]);
    expect(await question(page)).toBe("Customer agrees to continue");
    // The recent tests say whose customer, when, and how each ended.
    await page.goto("/playground");
    const recent = page.getByRole("region", { name: "Your recent tests" });
    await expect(recent).toContainText("Customer: Satisfaction is a topic");
    await expect(recent).toContainText("Completed");
    await expect(recent).toContainText("In progress");
    await expect(recent.locator("time").first()).toHaveText(
      /^(Today|\d{1,2} \w{3} \d{4}), \d{2}:\d{2}/,
    );
    await expect(recent.locator("time").first()).toHaveAttribute("title", /UTC$/);
    await accessible(page);
    await shoot(page, "507-recent-tests", SIZES);
    await signOut(page);
  });

  test("recovery: a response lost after the reply was recorded, a busy service, a temporary failure, repeated clicks, a reload", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1280, height: 800 });
    await signIn(page, OPS, "/playground");
    await open(page, SERVICE, /Satisfaction is a topic/);
    await press(page, "Agrees to continue now");
    await press(page, "Yes");
    const turns = "**/bff/conversation-tests/*/turns";
    // 1. The reply reaches the service and is recorded; its response never comes back.
    let reached = 0;
    await page.route(turns, async (route: Route) => {
      await route.fetch(); // the service received and recorded it
      reached += 1;
      await route.abort("connectionfailed"); // the page never hears
    });
    const stuck = await area(page).getAttribute("data-turn");
    await area(page).getByRole("button", { name: "Simulate a correct answer" }).click();
    await expect(
      area(page).getByText(/could not confirm whether your reply arrived/),
    ).toBeVisible();
    expect(reached).toBe(1);
    await expect(area(page)).not.toContainText(/Nothing was recorded|was not sent/i);
    await expect(area(page)).toHaveAttribute("data-turn", stuck!); // the page has not guessed
    // The notice does not push the controls out of reach (the defect of screenshot 413).
    await controlsInReach(page, 800, "with a connection notice");
    await accessible(page);
    await page.screenshot({ path: `${OUT}/510-response-lost-1280.png` });
    await page.unroute(turns);
    // "Try again" sends the same reply: it is not recorded twice, and the conversation is
    // exactly one question further on, verified at the first try.
    await reply(page, () => area(page).getByRole("button", { name: "Try again" }).click());
    expect(await question(page)).toBe("Issue resolved");
    await expect(area(page).getByRole("alert")).toHaveCount(0);
    // 2. The same, resolved the other way: look at where the conversation is.
    await page.route(turns, async (route: Route) => {
      await route.fetch();
      await route.abort("connectionfailed");
    });
    await area(page)
      .getByRole("group", { name: "Answer" })
      .getByRole("button", { name: "Yes" })
      .click();
    await expect(
      area(page).getByText(/could not confirm whether your reply arrived/),
    ).toBeVisible();
    await page.unroute(turns);
    await area(page).getByRole("button", { name: "Check where the conversation is" }).click();
    await expect(area(page)).toHaveAttribute("data-question", "Satisfaction score");
    await expect(area(page).getByRole("alert")).toHaveCount(0);
    // 3. The service is busy (rate limit): said in words, what was typed is kept, and the
    //    same reply goes through a moment later.
    let busy = 0;
    await page.route(turns, async (route: Route) => {
      busy += 1;
      await route.fulfill({
        status: 429,
        contentType: "application/problem+json",
        headers: { "Retry-After": "2" },
        body: JSON.stringify({ code: "RATE_LIMITED", status: 429 }),
      });
    });
    await area(page).getByRole("textbox").fill("7");
    await area(page).getByRole("textbox").press("Enter");
    await expect(area(page).getByText(/faster than the service accepts/)).toBeVisible();
    await expect(area(page).getByText(/was not recorded/)).toBeVisible(); // here it is known
    await expect(area(page).getByRole("textbox")).toHaveValue("7");
    await page.screenshot({ path: `${OUT}/511-rate-limited-1280.png` });
    await page.unroute(turns);
    await reply(page, () => area(page).getByRole("button", { name: "Try again" }).click());
    expect(busy).toBe(1);
    expect(await question(page)).toBe("Preferred follow-up");
    // 4. A temporary failure of the service: the outcome is not known, and a retry is safe.
    await page.route(turns, (route: Route) =>
      route.fulfill({
        status: 503,
        contentType: "application/problem+json",
        body: JSON.stringify({ code: "DEPENDENCY_UNAVAILABLE", status: 503 }),
      }),
    );
    await area(page).getByRole("button", { name: "Yes, by phone" }).click();
    await expect(area(page).getByRole("alert")).toContainText(/Try again|try again/);
    await expect(area(page)).not.toContainText(/Nothing was recorded/i);
    await page.unroute(turns);
    await reply(page, () => area(page).getByRole("button", { name: "Try again" }).click());
    expect(await question(page)).toBe("Remaining concerns");
    // 5. A reload shows the same conversation; the page had kept nothing of its own.
    const said = await page.getByTestId("conversation-history").getAttribute("data-turns");
    await page.reload();
    await expect(area(page)).toHaveAttribute("data-question", "Remaining concerns");
    await expect(page.getByTestId("conversation-history")).toHaveAttribute("data-turns", said!);
    // 6. Three impatient clicks while a reply is on its way: one request, one answer.
    let posts = 0;
    await page.route(turns, async (route: Route) => {
      posts += 1;
      await new Promise((r) => setTimeout(r, 700));
      await route.continue();
    });
    const send = area(page).getByRole("button", { name: "Send" });
    const before = await area(page).getAttribute("data-turn");
    await area(page).getByRole("textbox").fill("No.");
    await send.click();
    await send.click({ force: true, timeout: 500 }).catch(() => {});
    await send.click({ force: true, timeout: 500 }).catch(() => {});
    await expect(area(page)).not.toHaveAttribute("data-turn", before!);
    expect(posts).toBe(1);
    await page.unroute(turns);
    await expect(area(page).getByText("Completed — test conversation")).toBeVisible();
    await page.getByRole("link", { name: "See the summary" }).click();
    // Recorded once each: verified at the first try, every answer present once.
    await expect(page.getByTestId("summary-results")).toContainText("1 of 2 tries used");
    await expect(page.getByRole("cell", { name: "Issue resolved" })).toHaveCount(1);
    await expect(page.getByRole("cell", { name: "Satisfaction score" })).toHaveCount(1);
    await expect(page.getByText("Answers changed by the customer").locator("..")).toContainText(
      "0",
    );
    await signOut(page);
  });

  test("an unsaved draft is saved and tested in one step; two questions with the same title are marked apart", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await signIn(page, MAKER, "/studio");
    await page
      .getByRole("link", { name: /Service follow-up — standard/ })
      .first()
      .click();
    // The survey's draft (made by an earlier journey, or here when this file runs on its own).
    const create = page.getByRole("button", { name: "Create new draft from this version" });
    if (await create.isVisible().catch(() => false)) await create.click();
    await expect(page.getByText("Draft", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Test conversation" })).toBeVisible();
    // Give an inline question of the survey the title a library question already has.
    // Questions are listed by their wording; the short name is under "Answer name".
    await page
      .getByRole("list", { name: "Questions in Next steps" })
      .getByRole("button", { name: /Are the next steps clear to you\?/ })
      .click();
    const more = page.getByRole("button", { name: /^More options/ });
    if ((await more.getAttribute("aria-expanded")) === "false") await more.click();
    const name = page.getByRole("button", { name: /Answer name/ });
    if ((await name.getAttribute("aria-expanded")) === "false") await name.click();
    await page.getByLabel("Short name").fill("Issue resolved");
    // Unsaved: the plain link is replaced by a button that says it saves first.
    await expect(page.getByRole("link", { name: "Test conversation" })).toHaveCount(0);
    const saveAndTest = page.getByRole("button", { name: "Save and test conversation" });
    await expect(saveAndTest).toBeVisible();
    await saveAndTest.hover();
    await expect(page.getByRole("tooltip")).toContainText(
      /saved to this draft first; nothing is discarded/,
    );
    await accessible(page);
    await page.screenshot({ path: `${OUT}/520-studio-save-and-test-1440.png` });
    const actions: string[] = [];
    await Promise.all([
      page.waitForResponse(
        (r) => /\/bff\/studio-versions\/survey\//.test(r.url()) && r.status() === 200,
      ),
      saveAndTest.click(),
    ]);
    actions.push("Save and test conversation");
    await page.waitForURL(/\/playground\?version=/);
    await expect(page.getByTestId("chosen-survey")).toContainText("Draft");
    // A customer for whom the conditional "Next steps" section applies, entered by hand.
    await chooseCustomer(page, "Enter customer details…");
    await page.getByLabel("Display name").fill("Synthetic Same Title");
    await page.getByLabel("Ticket reference").fill("SR-778899");
    await page.getByLabel("Category").selectOption("BILLING");
    await page.getByLabel("Closed at (UTC)").fill("2026-12-18T01:30");
    await page.getByLabel("Campaign code").fill("SYN_M3C");
    await page.getByRole("checkbox", { name: /Next steps/i }).check();
    await startTest(page);
    // One action took the author from unsaved changes to the test setup with the draft chosen.
    record("J3_unsaved_draft_to_test_setup", actions);
    expect(actions.length).toBe(1);
    await press(page, "Agrees to continue now");
    await press(page, "Yes");
    await press(page, "Simulate a correct answer");
    expect(await question(page)).toBe("Issue resolved");
    await press(page, "Yes"); // the library question, in "Service satisfaction"
    const tabs = page.getByRole("navigation", { name: "Parts of this test" });
    await tabs.getByRole("link", { name: "Conversation flow" }).click();
    await page.getByRole("button", { name: "Open all sections" }).click();
    const same = page.locator("[data-mark]").filter({ hasText: /^Issue resolved/ });
    await expect(same).toHaveCount(2);
    // By title they are the same question; by the service's reference they are not.
    expect(await same.evaluateAll((els) => els.map((e) => e.getAttribute("data-mark")))).toEqual([
      "Asked in this test",
      "Still to come",
    ]);
    await plainWords(page);
    await shoot(page, "521-flow-same-title-apart", [[1440, 900]]);
    await tabs.getByRole("link", { name: "Conversation", exact: true }).click();
    await type(page, "8");
    await press(page, "Yes, by phone");
    expect(await question(page)).toBe("Issue resolved"); // the survey's own, in "Next steps"
    await tabs.getByRole("link", { name: "Conversation flow" }).click();
    await page.getByRole("button", { name: "Open all sections" }).click();
    expect(await same.evaluateAll((els) => els.map((e) => e.getAttribute("data-mark")))).toEqual([
      "Asked in this test",
      "Current question",
    ]);
    await tabs.getByRole("link", { name: "Conversation", exact: true }).click();
    await press(page, "No");
    await type(page, "No.");
    await page.getByRole("link", { name: "See the summary" }).click();
    // Both are listed, each in its own section, each with its own answer.
    const rows = page.getByRole("row").filter({ hasText: "Issue resolved" });
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText("Service satisfaction");
    await expect(rows.nth(0)).toContainText("Yes");
    await expect(rows.nth(1)).toContainText("Next steps");
    await expect(rows.nth(1)).toContainText("No");
    await signOut(page);
  });

  test("the flow of a survey: compact, conditional sections apart, alternative endings named, an answer followed to where it leads", async ({
    page,
  }) => {
    await signIn(page, SNC, "/playground");
    const version = await chooseSurvey(page, ILP);
    await page
      .getByRole("link", { name: "See the whole conversation flow of this survey" })
      .click();
    await page.waitForURL(new RegExp(`/playground/flow/${version}`));
    const picture = page.getByTestId("flow-picture");
    // Compact: every section is closed until opened.
    const sections = picture.getByRole("button", { expanded: false });
    await expect(sections.first()).toBeVisible();
    expect(await sections.count()).toBeGreaterThanOrEqual(8);
    await expect(picture.getByRole("button", { expanded: true })).toHaveCount(0);
    await expect(picture.getByText("Conditional · ").first()).toBeVisible();
    await expect(
      picture.getByText(/Alternative ending · if not: Ends: could not be verified/),
    ).toBeVisible();
    await accessible(page);
    await plainWords(page);
    await shoot(page, "530-flow-compact", SIZES);
    // An answer that leads elsewhere can be followed without reading an expression.
    await picture.getByRole("button", { name: /Replacement declaration/ }).click();
    const jump = picture.getByRole("button", { name: "Remote sale follow-up", exact: true });
    await expect(jump).toBeVisible();
    await jump.click();
    const target = picture.getByRole("button", { name: /^Remote sale follow-up/ }).last();
    await expect(target).toHaveAttribute("aria-expanded", "true");
    expect(
      await page.evaluate(() => document.activeElement?.textContent ?? ""),
      "focus moved to where the answer leads",
    ).toContain("Remote sale follow-up");
    await expect(
      picture.getByText(/Alternative ending · if the customer declines/).first(),
    ).toBeVisible();
    await plainWords(page);
    await accessible(page);
    await shoot(page, "531-flow-branch-followed", [
      [1440, 900],
      [390, 844],
    ]);
    // The complete list stays available as an alternative.
    await page.getByRole("radio", { name: "List" }).check({ force: true });
    await expect(page.getByText(/Alternative ending, if not:/).first()).toBeVisible();
    await accessible(page);
    await signOut(page);
  });

  test("held and withdrawn versions: status beside the lifecycle status, controls in reach under the notice, testing changes neither", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1280, height: 800 });
    await signIn(page, CHECKER, "/studio");
    const stop = async (how: "Put on hold" | "Withdraw permanently") => {
      await page.goto("/studio");
      await page
        .getByRole("link", { name: /Service follow-up — priority/ })
        .first()
        .click();
      await page.getByRole("button", { name: "Stop using this version" }).click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("radio", { name: how }).check({ force: true });
      await dialog.getByRole("combobox").first().selectOption({ index: 1 });
      await dialog
        .getByRole("textbox")
        .fill(`Synthetic: ${how.toLowerCase()} for the closure test`);
      await dialog.getByRole("button", { name: how }).click();
    };
    await stop("Put on hold");
    await expect(page.getByText(/On hold/).first()).toBeVisible();
    await page.getByRole("link", { name: "Test conversation" }).click();
    await page.waitForURL(/\/playground\?version=[0-9a-f-]{36}/);
    const version = new URL(page.url()).searchParams.get("version")!;
    const chosen = page.getByTestId("chosen-survey");
    // Published AND on hold: both are said, and nothing says "Live".
    await expect(chosen).toContainText("Published");
    await expect(chosen).toContainText("On hold · not for calls to customers");
    await expect(page.locator("main")).not.toContainText(/\bLive\b/);
    await expect(page.getByText(/testing it does not release the hold/)).toBeVisible();
    await shoot(page, "540-setup-held", [
      [1440, 900],
      [390, 844],
    ]);
    await page.setViewportSize({ width: 1280, height: 800 });
    await chooseCustomer(page, /Low previous score/);
    await startTest(page);
    await expect(
      page.locator("header").getByText("On hold · not for calls to customers"),
    ).toBeVisible();
    await expect(page.getByText(/This survey version is on hold/)).toBeVisible();
    // The known defect: under the notice the last row of reply controls left the window.
    for (const [w, h] of SIZES.filter(([w]) => w >= 1280)) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(150);
      await controlsInReach(page, h, `held version at ${w}x${h}`);
      await page.screenshot({ path: `${OUT}/541-conversation-held-${w}x${h}.png` });
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await press(page, "Agrees to continue now");
    await controlsInReach(page, 800, "held version, second question");
    await page.getByRole("button", { name: "End test" }).click();
    await page.getByRole("link", { name: "See the summary" }).click();
    await expect(page.getByText("On hold · not for calls to customers").first()).toBeVisible();
    await shoot(page, "542-summary-held", [[1440, 900]]);
    // Testing did not release the hold.
    await page.goto(`/playground?version=${version}`);
    await expect(chosen).toContainText("On hold · not for calls to customers");
    // Withdrawn for good: still testable under its own notice, and still withdrawn afterwards.
    // Only a person releases a hold, in Survey Studio, with a reason on record.
    await page.goto("/studio");
    await page
      .getByRole("link", { name: /Service follow-up — priority/ })
      .first()
      .click();
    await page.getByRole("button", { name: "Release hold" }).click();
    const release = page.getByRole("dialog");
    await release.getByRole("textbox").fill("Synthetic release before the withdrawal test");
    await release.getByRole("button", { name: "Release hold" }).click();
    await expect(page.getByText("The hold is released.")).toBeVisible();
    await stop("Withdraw permanently");
    await expect(page.getByText(/withdrawn/i).first()).toBeVisible();
    await page.goto(`/playground?version=${version}`);
    await expect(chosen).toContainText("Withdrawn · not for calls to customers");
    await expect(page.getByText(/This survey version has been withdrawn/)).toBeVisible();
    await accessible(page);
    await shoot(page, "543-setup-withdrawn", [
      [1440, 900],
      [390, 844],
    ]);
    await page.setViewportSize({ width: 1280, height: 800 });
    await chooseCustomer(page, /Low previous score/);
    await startTest(page);
    await expect(
      page.locator("header").getByText("Withdrawn · not for calls to customers"),
    ).toBeVisible();
    await controlsInReach(page, 800, "withdrawn version");
    await accessible(page);
    await page.screenshot({ path: `${OUT}/544-conversation-withdrawn-1280x800.png` });
    await press(page, "Agrees to continue now");
    await press(page, "Yes");
    expect(await question(page)).toBe("Name on the request");
    await page.goto(`/playground?version=${version}`);
    await expect(chosen).toContainText("Withdrawn · not for calls to customers");
    expect(PRIORITY.test("Service follow-up — priority (synthetic) · Version 1")).toBe(true);
    await signOut(page);
  });
});
