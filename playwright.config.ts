import { defineConfig, devices } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";

mkdirSync(".local", { recursive: true });

// Local E2E (ADR-015): API (APP_ENV=test → schema callbacksurvey_test), synthetic issuer and the
// BFF, using the developer's existing .env.local files. Nothing is provisioned.
const backend = path.resolve(
  process.env.CALLBACKSURVEY_BACKEND_PATH ?? "../CallBackSurvey-backend",
);
const uv = "env -u VIRTUAL_ENV uv run";
export const IDLE_SECONDS = 10;
export const ABSOLUTE_SECONDS = 45;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  reporter: [["list"], ["html", { open: "never" }]],
  globalSetup: "./e2e/leak-setup.ts",
  globalTeardown: "./e2e/leak-scan.teardown.ts",
  use: { baseURL: "http://localhost:3000", trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: `cd "${backend}" && APP_ENV=test ${uv} callbacksurvey test-db prepare-e2e && (APP_ENV=test ${uv} callbacksurvey serve 2>&1 | tee "${path.resolve(".local/e2e-api.log")}")`,
      url: "http://127.0.0.1:8000/health/ready",
      timeout: 120_000,
      reuseExistingServer: false,
    },
    {
      command: `cd "${backend}" && APP_ENV=test ${uv} python -m tools.synthetic_issuer`,
      url: "http://127.0.0.1:8090/.well-known/openid-configuration",
      timeout: 60_000,
      reuseExistingServer: false,
    },
    {
      command: "mkdir -p .local && pnpm build && (pnpm start 2>&1 | tee .local/e2e-bff.log)",
      url: "http://localhost:3000/signin",
      timeout: 240_000,
      reuseExistingServer: false,
      env: {
        APP_ENV: "test",
        SESSION_IDLE_SECONDS: String(IDLE_SECONDS),
        SESSION_ABSOLUTE_SECONDS: String(ABSOLUTE_SECONDS),
      },
    },
  ],
});
