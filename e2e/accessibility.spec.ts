// Covers AC-F001-023 / TC-F001-023: axe (serious/critical = 0), full keyboard reachability in
// DOM order, a visible focus indicator on every focused control, and dialog keyboard behaviour.
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { PERSONA, signIn, signOut } from "./helpers";

async function assertAccessible(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  const serious = results.violations.filter(
    (v) => v.impact === "serious" || v.impact === "critical",
  );
  // Report the offending selectors and axe's summary so a failure is diagnosable from the log.
  expect(
    serious.flatMap((v) =>
      v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} — ${n.failureSummary ?? ""}`),
    ),
  ).toEqual([]);
}

/** Tab through the page: every visible focusable element must be reached once, in DOM order,
 * and show a visible focus indicator (outline or box-shadow). */
async function assertKeyboardAndFocus(page: Page) {
  await page.reload(); // start sequential focus navigation from the top of the document
  const expected: string[] = await page.evaluate(() => {
    const sel =
      "a[href], button:not([disabled]), input:not([type=hidden]):not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";
    return [...document.querySelectorAll<HTMLElement>(sel)]
      .filter((el) => el.checkVisibility() || el.classList.contains("skip-link"))
      .filter((el) => !(el instanceof HTMLInputElement && el.type === "radio" && !el.checked))
      .map((el, i) => (el.dataset.kbd = String(i)));
  });
  const visited: string[] = [];
  // Composite native controls (e.g. datetime-local segments) take several Tab stops.
  for (let i = 0; i < expected.length * 8 + 3 && visited.length < expected.length; i++) {
    await page.keyboard.press("Tab");
    const info = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const s = getComputedStyle(el);
      const outline = s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0;
      return {
        kbd: el.dataset.kbd ?? "",
        visibleFocus: outline || s.boxShadow !== "none",
        tag: el.tagName,
        text: `${el.getAttribute("name") ?? ""}[${el.getAttribute("type") ?? ""}] ${(el.textContent ?? "").trim().slice(0, 30)}`,
      };
    });
    if (!info || !info.kbd) continue;
    expect(info.visibleFocus, `no visible focus on ${info.tag} "${info.text}"`).toBe(true);
    if (visited[visited.length - 1] !== info.kbd) visited.push(info.kbd);
  }
  expect(visited).toEqual(expected); // all reached, in logical (DOM) order
}

test("sign-in page", async ({ page }) => {
  await page.goto("/signin");
  await assertAccessible(page);
  await assertKeyboardAndFocus(page);
});

test("forbidden, signed-out and not-found pages", async ({ page }) => {
  for (const path of ["/forbidden", "/signed-out", "/no-such-page"]) {
    await page.goto(path);
    await assertAccessible(page);
    await assertKeyboardAndFocus(page);
  }
});

test("access admin pages and revoke dialog keyboard behaviour", async ({ page }) => {
  await signIn(page, PERSONA.admin, "/admin/access/assignments");
  await assertAccessible(page);
  await assertKeyboardAndFocus(page);
  await page.goto("/admin/access/roles");
  await assertAccessible(page);
  await assertKeyboardAndFocus(page);
  await page.goto("/admin/access/assignments/new");
  await assertAccessible(page);
  await assertKeyboardAndFocus(page);
  // Grant via keyboard only, then open/close the revoke dialog with the keyboard.
  await page.getByLabel("Principal reference (IdP subject or group ID)").fill("synthetic:kbd-user");
  await page.getByLabel("Role").selectOption("OPERATIONS_OFFICER");
  await page.getByLabel("Reason").fill("keyboard test");
  await page.getByRole("button", { name: "Grant role" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Role assignment" })).toBeVisible();
  const revoke = page.getByRole("button", { name: "Revoke assignment" });
  await revoke.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await assertAccessible(page);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(revoke).toBeFocused(); // focus returns to the invoking control
  await signOut(page);
});

test("audit pages and invalid filter state", async ({ page }) => {
  await signIn(page, PERSONA.auditor, "/admin/audit");
  await assertAccessible(page);
  await assertKeyboardAndFocus(page);
  await page.goto("/admin/audit?occurred_from=not-a-date");
  await expect(page.getByText("The filters are invalid.")).toBeVisible();
  await assertAccessible(page);
  await page.goto("/admin/audit/verify");
  await assertAccessible(page);
  await assertKeyboardAndFocus(page);
});

// Covers AC-F003-016 (keyboard part): CP-02 worklist and the schema-generated intake form are
// fully keyboard-reachable in DOM order with a visible focus indicator.
test("CP-02 worklist and generated intake form keyboard reachability", async ({ page }) => {
  await signIn(page, "Synthetic Operations Officer", "/cases");
  await assertAccessible(page);
  await assertKeyboardAndFocus(page);
  await page.goto("/cases/new");
  await assertAccessible(page);
  await assertKeyboardAndFocus(page);
  await signOut(page);
});
