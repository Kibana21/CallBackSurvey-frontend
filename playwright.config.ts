import { defineConfig, devices } from "@playwright/test";
import { randomBytes } from "node:crypto";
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
// API on 8001 (port 8000 stays free for the owner's other application).
export const API_PORT = "8001";
// Per-run ephemeral ADR-018 keys, process environment only (never the developer's keys or files).
// AUTH_MACHINE_CLIENTS is retired (D-14); an empty value masks any legacy entry in .env.local.
const ephemeral = (id: string) => `${id}:${randomBytes(32).toString("base64")}`;
const apiEnv = {
  APP_ENV: "test",
  API_PORT,
  AUTH_MACHINE_CLIENTS: "",
  CONTEXT_KEK: ephemeral("e2e-kek"),
  DEDUPE_HMAC_KEY: ephemeral("e2e-hmac"),
  // BROWSER-TEST-ONLY OVERRIDE. The automated journeys open pages many times faster than a
  // person can, so the per-person limit is raised for this test process only. It is not the
  // application's limit: the default (300 per minute) is unchanged everywhere else. It says
  // nothing about realistic use either; that is shown separately by `e2e/paced` (run with
  // E2E_RATE_LIMIT=300, a human-paced journey under the normal limit) and by the backend
  // rate-limit tests. Owner decision, Milestone 2 closure.
  RATE_LIMIT_PER_MINUTE: process.env.E2E_RATE_LIMIT ?? "3000",
};
// The human-paced evidence run: only the paced journey, under the normal limit.
const paced = process.env.E2E_RATE_LIMIT !== undefined;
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
  projects: paced
    ? [{ name: "paced", testMatch: /paced\/.*\.spec\.ts/, use: { ...devices["Desktop Chrome"] } }]
    : [
        {
          name: "chromium",
          testIgnore: [/m3\/.*\.spec\.ts/, /paced\/.*\.spec\.ts/],
          use: { ...devices["Desktop Chrome"] },
        },
        // Milestone 3 runs after every earlier journey: its first step loads the survey
        // selection fixtures (through the lifecycle services) on top of what those journeys
        // published, so the earlier tests keep the world they were written for.
        {
          name: "m3",
          testMatch: /m3\/.*\.spec\.ts/,
          dependencies: ["chromium"],
          use: { ...devices["Desktop Chrome"] },
        },
      ],
  webServer: [
    {
      command: `cd "${backend}" && APP_ENV=test ${uv} callbacksurvey test-db prepare-e2e && (APP_ENV=test ${uv} callbacksurvey serve 2>&1 | tee "${path.resolve(".local/e2e-api.log")}")`,
      url: `http://127.0.0.1:${API_PORT}/health/ready`,
      timeout: 120_000,
      reuseExistingServer: false,
      env: apiEnv,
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
        BACKEND_BASE_URL: `http://127.0.0.1:${API_PORT}`,
        // The session tests need very short sessions. The human-paced run is about a person
        // working for several minutes, so it uses ordinary session lengths.
        SESSION_IDLE_SECONDS: paced ? "900" : String(IDLE_SECONDS),
        SESSION_ABSOLUTE_SECONDS: paced ? "3600" : String(ABSOLUTE_SECONDS),
      },
    },
  ],
});
