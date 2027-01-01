// Realistic-use evidence for the rate limit (owner decision, Milestone 2 closure). Run with
//   E2E_RATE_LIMIT=300 pnpm e2e
// which starts the stack with the application's NORMAL per-person limit (300 requests a minute)
// and runs only this file. One author works through a representative Survey Studio journey at a
// brisk human pace (a pause of about 1.5 seconds between actions, faster than a person reads),
// and the test then reads the service's own request log: no request was refused, and the
// busiest minute stayed under the limit. The figures are written to .local/paced-journey.json.
import { readFileSync, writeFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { expect, test } from "../fixtures";
import { signIn, signOut } from "../helpers";

const LIMIT = 300;
const PAUSE_MS = 1500;
const RUN = Date.now().toString(36).toUpperCase();
const NAME = `Paced journey ${RUN} (synthetic)`;
const think = (page: Page) => page.waitForTimeout(PAUSE_MS);

test("a human-paced Survey Studio journey stays under the normal limit", async ({ page }) => {
  test.setTimeout(300_000);
  expect(process.env.E2E_RATE_LIMIT, "run with E2E_RATE_LIMIT=300").toBe(String(LIMIT));
  const started = Date.now();
  let actions = 0;
  const step = async (run: () => Promise<unknown>) => {
    await run();
    actions += 1;
    await expect(page.getByRole("heading", { name: "Please wait a moment" })).toHaveCount(0);
    await think(page);
  };
  await signIn(page, "Synthetic Survey Maker", "/studio");
  await think(page);
  await step(() => page.getByRole("button", { name: "New survey" }).click());
  const dialog = page.getByRole("dialog", { name: "New survey" });
  await step(() => dialog.getByLabel("Survey name").fill(NAME));
  await step(() => dialog.getByLabel("Program").selectOption({ index: 0 }));
  await step(async () => {
    const select = dialog.getByLabel("Conversation style");
    const label = await select.locator("option").nth(1).innerText();
    await select.selectOption({ label });
  });
  await step(() => dialog.getByRole("button", { name: "Create survey" }).click());
  await page.waitForURL(/\/studio\/surveys\//);
  for (const wording of [
    "Did you receive a copy of your documents?",
    "Were the costs explained to you?",
    "Would you like someone to contact you again?",
  ]) {
    await step(() => page.getByRole("button", { name: "Add question" }).first().click());
    await step(() => page.getByLabel("Question wording").fill(wording));
  }
  await step(() => page.getByRole("button", { name: "Save draft" }).click());
  await expect(page.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();
  // Look at every tab the way an author reviewing their work does.
  for (const tab of ["Conversation", "Customer fields", "Evaluation", "Routing picture", "Preview"])
    await step(() => page.getByRole("tab", { name: tab }).click());
  await step(() => page.getByRole("button", { name: "Update preview" }).click());
  await step(() => page.getByRole("tab", { name: "Questions" }).click());
  await step(() => page.getByRole("button", { name: "Add question" }).first().click());
  await step(() => page.getByLabel("Question wording").fill("Is there anything else?"));
  await step(() => page.getByRole("tab", { name: "Preview" }).click());
  await step(() => page.getByRole("button", { name: "Save and preview" }).click());
  await expect(page.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();
  // Move around the other lists and come back, as people do.
  for (const path of ["/library", "/studio?tab=styles", "/studio", "/approvals", "/studio"]) {
    await step(() => page.goto(path));
  }
  await step(() => page.getByRole("link", { name: NAME }).click());
  await step(() => page.getByRole("tab", { name: "History" }).click());
  await signOut(page);

  // The service's own log: every request it received, with its status.
  const requests = readFileSync(".local/e2e-api.log", "utf8")
    .split("\n")
    .flatMap((line) => {
      try {
        const entry = JSON.parse(line) as {
          event?: string;
          path?: string;
          status?: number;
          timestamp?: string;
        };
        return entry.event === "http_request" && !String(entry.path).startsWith("/health")
          ? [{ at: Date.parse(String(entry.timestamp)), status: Number(entry.status) }]
          : [];
      } catch {
        return [];
      }
    })
    .sort((a, b) => a.at - b.at);
  let busiest = 0;
  for (let i = 0, j = 0; i < requests.length; i += 1) {
    while (requests[i]!.at - requests[j]!.at >= 60_000) j += 1;
    busiest = Math.max(busiest, i - j + 1);
  }
  const refused = requests.filter((r) => r.status === 429).length;
  const result = {
    limit_per_minute: LIMIT,
    pause_between_actions_ms: PAUSE_MS,
    actions,
    duration_seconds: Math.round((Date.now() - started) / 1000),
    service_requests: requests.length,
    busiest_minute_requests: busiest,
    refused_requests: refused,
  };
  writeFileSync(".local/paced-journey.json", JSON.stringify(result, null, 2));
  expect(refused).toBe(0);
  expect(busiest).toBeLessThan(LIMIT);
});
