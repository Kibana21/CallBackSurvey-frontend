import { expect, type Page } from "@playwright/test";

export const PERSONA = {
  admin: "Synthetic Platform Admin",
  auditor: "Synthetic Auditor",
  noRoles: "Synthetic No Roles",
  sentinel: "Synthetic Sentinel",
} as const;

/** Sign in through the real BFF code + PKCE flow against the local synthetic issuer. */
/** The permission-filtered primary navigation (sidebar). */
export const primaryNav = (page: Page) => page.getByRole("navigation", { name: "Primary" });

export async function signIn(page: Page, persona: string, path = "/") {
  await page.goto(path);
  await expect(page).toHaveURL(/\/signin/);
  await page.getByRole("link", { name: "Sign in" }).click();
  await page.getByRole("button", { name: persona }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/signin") && u.host === "localhost:3000");
}

/** Sign out through the account menu in the header (design-system §4 application shell). */
export async function signOut(page: Page) {
  await page.getByRole("button", { name: /^Account menu for/ }).click();
  const [res] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/auth/logout")),
    page.getByRole("menuitem", { name: "Sign out" }).click(),
  ]);
  expect(res.status()).toBe(200);
  await page.waitForURL(/signed-out/);
}
