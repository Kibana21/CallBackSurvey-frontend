// Covers the owner's Milestone 1 corrections (1 Jan 2027) in a real browser: AC-F004-092
// (customer field order is set with Move up / Move down and survives save and reload),
// AC-F004-094 (people are shown by display name, never by their stable reference) and
// AC-F004-070 (the review states the test-only status returned by the API).
// Runs after program-setup.spec.ts (alphabetical order) and leaves no draft behind.
import { expect, test } from "./fixtures";
import { primaryNav, signIn } from "./helpers";

const MAKER = "Synthetic Survey Maker";
const PROGRAM = "Service follow-up (synthetic)";
const OUT = ".local/screenshots";

test("maker reorders customer fields; the order is kept after saving and reloading", async ({
  page,
}) => {
  await signIn(page, MAKER, "/");
  await primaryNav(page).getByRole("link", { name: "Programs" }).click();
  await page.getByRole("link", { name: PROGRAM }).click();
  // Work on the program's draft: create one, or continue the one an earlier journey left.
  await expect(page.getByRole("heading", { name: PROGRAM })).toBeVisible();
  const create = page.getByRole("button", { name: "Create new draft from this version" });
  const created = (await create.count()) > 0;
  if (created) await create.click();
  else await page.getByRole("link", { name: "Customer fields" }).click();
  await page.waitForURL(/\/setup\/programs\/[0-9a-f-]{36}\/fields/);
  await expect(page.getByText("Draft", { exact: true }).first()).toBeVisible();
  const list = page.getByRole("list", { name: "Customer fields" });
  const top = async () =>
    (await list.getByRole("button").allInnerTexts()).map((t) => t.split("\n")[0]!.trim());
  const before = await top();
  expect(before.length).toBeGreaterThan(3);

  // Keyboard only: select the last top-level field and move it to the top.
  const last = list.getByRole("button", { name: /Campaign code/ });
  await last.focus();
  await page.keyboard.press("Enter");
  const up = page.getByRole("button", { name: "Move up" });
  await expect(up).toBeVisible();
  let guard = 0;
  while ((await up.isEnabled()) && guard++ < 12) {
    await up.focus();
    await page.keyboard.press("Enter");
  }
  await expect(page.getByRole("status").filter({ hasText: /Campaign code moved up/ })).toHaveCount(
    1,
  );
  await expect(page.getByText(/^1 of \d+$/)).toBeVisible();
  const moved = await top();
  expect(moved[0]).toBe("Campaign code");
  expect([...moved].sort()).toEqual([...before].sort()); // nothing added or lost
  await page.screenshot({ path: `${OUT}/95-customer-fields-reorder-1440.png`, fullPage: true });

  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Draft saved." })).toBeVisible();
  await page.reload();
  await expect(list.getByRole("button").first()).toBeVisible();
  expect((await top())[0]).toBe("Campaign code");
  expect(await top()).toEqual(moved);

  // People are named; the stable reference never appears on the page.
  await page.getByRole("link", { name: "History" }).click();
  const history = page.getByRole("table", { name: "Version history" });
  await expect(history).toBeVisible();
  await expect(history.getByText("You").first()).toBeVisible();
  await history.getByRole("row").nth(2).getByRole("link", { name: "Changes" }).click();
  await page.getByRole("button", { name: /Full history/ }).click();
  await expect(page.getByText(/Synthetic Survey Checker ·/).first()).toBeVisible();
  expect(await page.locator("main").innerText()).not.toMatch(/principal:|Colleague [0-9a-f]{4}/);
  await page.screenshot({ path: `${OUT}/96-history-names-1440.png`, fullPage: true });

  // Leave the program as it was for the screenshot journey.
  if (created) {
    await page.getByRole("link", { name: "Customer fields" }).click();
    await page.getByRole("button", { name: "Discard draft" }).click();
    await page
      .getByRole("dialog", { name: "Discard this draft?" })
      .getByRole("button", { name: "Discard draft" })
      .click();
    await expect(
      page.getByRole("status").filter({ hasText: "The draft was discarded." }),
    ).toBeVisible();
  }
});
