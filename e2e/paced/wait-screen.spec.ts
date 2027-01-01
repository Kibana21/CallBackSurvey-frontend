// The message a person sees when the service asks them to slow down (owner decision, Milestone
// 2 closure). Run with
//   E2E_RATE_LIMIT=8 pnpm e2e wait-screen
// so that the limit is reached after a few page loads. It checks the wording, that the wait
// the service gave is counted down, that nothing is retried automatically, and that the page
// loads again once the wait is over.
import { expect, test } from "../fixtures";
import { signIn } from "../helpers";

test("reaching the limit shows a plain message and a countdown, then recovers", async ({
  page,
}) => {
  test.skip(process.env.E2E_RATE_LIMIT !== "8", "run with E2E_RATE_LIMIT=8");
  test.setTimeout(180_000);
  await signIn(page, "Synthetic Auditor", "/me");
  const waiting = page.getByRole("heading", { name: "Please wait a moment" });
  for (let i = 0; i < 12 && !(await waiting.isVisible()); i += 1) await page.goto("/me");
  await expect(waiting).toBeVisible();
  await expect(page.getByRole("alert")).toContainText(
    "You are working faster than the service allows",
  );
  await expect(page.getByRole("alert")).toContainText("Nothing was changed");
  await expect(page.getByText(/You can try again in \d+ seconds?\./)).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeDisabled();
  await expect(page.getByText("Something went wrong")).toHaveCount(0);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: ".local/screenshots/260-please-wait-1440.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: ".local/screenshots/260-please-wait-390.png" });
  // Nothing is retried for the person: the page stays as it is until they choose.
  await expect(page.getByText("You can try again now.")).toBeVisible({ timeout: 70_000 });
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: /My access/i })).toBeVisible({ timeout: 20_000 });
});
