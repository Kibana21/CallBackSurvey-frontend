import { expect, type Page } from "@playwright/test";

export const PERSONA = {
  admin: "Synthetic Platform Admin",
  auditor: "Synthetic Auditor",
  noRoles: "Synthetic No Roles",
  sentinel: "Synthetic Sentinel",
} as const;

/** Sign in through the real BFF code + PKCE flow against the local synthetic issuer. */
export async function signIn(page: Page, persona: string, path = "/") {
  await page.goto(path);
  await expect(page).toHaveURL(/\/signin/);
  await page.getByRole("link", { name: "Sign in" }).click();
  await page.getByRole("button", { name: persona }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/signin") && u.host === "localhost:3000");
}

export async function signOut(page: Page) {
  const [res] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith("/auth/logout")),
    page.getByRole("button", { name: "Sign out" }).click(),
  ]);
  expect(res.status()).toBe(200);
  await page.waitForURL(/signed-out/);
}
