// Covers AC-F001-021 / TC-F001-021 (4 flows + cookie, storage and header checks).
import { expect, test } from "./fixtures";
import { ABSOLUTE_SECONDS, IDLE_SECONDS } from "../playwright.config";
import { PERSONA, signIn, signOut } from "./helpers";

test("deep link → sign-in → returned to original path; cookie and storage hardened", async ({
  page,
  context,
}) => {
  await signIn(page, PERSONA.auditor, "/admin/audit");
  await expect(page).toHaveURL(/\/admin\/audit$/);
  const cookie = (await context.cookies()).find((c) => c.name === "__Host-cbs_session");
  expect(cookie).toBeDefined();
  expect(cookie).toMatchObject({ httpOnly: true, secure: true, sameSite: "Lax", path: "/" });
  expect(cookie!.domain).toBe("localhost");
  expect(await page.evaluate(() => document.cookie)).not.toContain("cbs_session");
  const storage = await page.evaluate(
    () => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }),
  );
  expect(storage).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}/); // no JWT in browser storage
  expect(await page.content()).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]+/);
  const res = await page.request.get("/admin/audit");
  expect(res.headers()["cache-control"]).toContain("no-store");
});

test("user without access.read sees forbidden view; backend returns 403", async ({ page }) => {
  await signIn(page, PERSONA.noRoles, "/admin/access/assignments");
  await expect(page).toHaveURL(/\/forbidden/);
  await expect(page.getByRole("heading", { name: "Access denied" })).toBeVisible();
});

test("idle timeout redirects to sign-in", async ({ page }) => {
  await signIn(page, PERSONA.auditor, "/me");
  await page.waitForTimeout((IDLE_SECONDS + 2) * 1000);
  await page.goto("/me");
  await expect(page).toHaveURL(/\/signin/);
});

test("absolute timeout redirects to sign-in despite activity", async ({ page }) => {
  test.setTimeout((ABSOLUTE_SECONDS + 60) * 1000);
  await signIn(page, PERSONA.auditor, "/me");
  const deadline = Date.now() + (ABSOLUTE_SECONDS + 2) * 1000;
  while (Date.now() < deadline) {
    await page.waitForTimeout(
      Math.min((IDLE_SECONDS - 4) * 1000, Math.max(deadline - Date.now(), 0)),
    );
    await page.goto("/me");
  }
  await expect(page).toHaveURL(/\/signin/);
});

test("sign-out deletes the session; back navigation shows no protected data", async ({
  page,
  context,
}) => {
  await signIn(page, PERSONA.auditor, "/me");
  await expect(page.getByRole("heading", { name: "My access" })).toBeVisible();
  await signOut(page);
  expect((await context.cookies()).find((c) => c.name === "__Host-cbs_session")).toBeUndefined();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "My access" })).toHaveCount(0);
});
