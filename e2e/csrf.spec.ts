// Covers AC-F001-022 / TC-F001-022: missing token or foreign Origin → 403, no backend mutation.
import { expect, test } from "./fixtures";
import { PERSONA, signIn } from "./helpers";

const grant = {
  principal_type: "USER",
  principal_ref: "synthetic:csrf-target",
  role_code: "AUDITOR",
  scope: {
    organisation_code: "SYNTH_ORG",
    market_codes: null,
    program_codes: null,
    source_codes: null,
  },
  reason: "csrf test",
  expires_at: null,
};

test("BFF mutations require Origin and anti-CSRF token", async ({ page }) => {
  await signIn(page, PERSONA.admin, "/admin/access/assignments");
  const noToken = await page.request.post("/bff/role-assignments", {
    data: grant,
    headers: { origin: "http://localhost:3000" },
  });
  expect(noToken.status()).toBe(403);
  const foreign = await page.request.post("/bff/role-assignments", {
    data: grant,
    headers: { origin: "https://evil.example.invalid", "x-csrf-token": "guess" },
  });
  expect(foreign.status()).toBe(403);
  await page.goto("/admin/access/assignments?principal_ref=synthetic%3Acsrf-target");
  await expect(page.getByText("No assignments match.")).toBeVisible(); // backend received no mutation
});
