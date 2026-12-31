// AC-F001-012: a principal whose email claim is the sentinel signs in and uses the portal;
// the global teardown then scans BFF/API logs and every browser response.
import { expect, test } from "./fixtures";
import { PERSONA, signIn, signOut } from "./helpers";

test("sentinel principal journey (sign-in, pages, denied action, sign-out)", async ({ page }) => {
  await signIn(page, PERSONA.sentinel, "/me");
  await expect(page.getByRole("heading", { name: "My access" })).toBeVisible();
  await page.goto("/");
  await page.goto("/admin/access/assignments");
  await expect(page).toHaveURL(/\/forbidden/);
  const denied = await page.request.post("/bff/role-assignments", {
    data: { reason: "SENTINEL-7f3c" },
    headers: { origin: "http://localhost:3000" },
  });
  expect(denied.status()).toBe(403);
  await page.goto("/me");
  await signOut(page);
});
