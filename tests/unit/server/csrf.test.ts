// Covers AC-F001-022 / TC-F001-022 (unit): Origin AND anti-CSRF token required.
import { beforeEach, vi } from "vitest";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("@/server/oidc", () => ({ oidc: vi.fn(), client: {} }));
vi.mock("@/server/session-store", () => ({}));

const ENV = {
  APP_ENV: "test",
  APP_DATABASE_URL: "postgresql+psycopg://u:p@localhost:5432/Call360_db",
  APP_ORIGIN: "http://localhost:3000",
  BACKEND_BASE_URL: "http://127.0.0.1:8000",
  OIDC_ISSUER: "http://127.0.0.1:8090",
  OIDC_CLIENT_ID: "callbacksurvey-bff",
  OIDC_CLIENT_SECRET: "x".repeat(20),
  AUTH_SYNTHETIC_ENABLED: "true",
  BFF_SESSION_KEY: Buffer.alloc(32, 1).toString("base64"),
};

beforeEach(() => {
  vi.resetModules();
  Object.assign(process.env, ENV);
});

async function check(headers: Record<string, string>) {
  const { verifyMutation } = await import("@/server/csrf");
  const session = {
    idHash: Buffer.alloc(1),
    accessToken: "a",
    csrfToken: "tok-123",
    displayName: null,
  };
  return verifyMutation(
    new Request("http://localhost:3000/bff/x", { method: "POST", headers }),
    session,
  );
}

it("accepts same origin with matching token", async () => {
  expect(await check({ origin: "http://localhost:3000", "x-csrf-token": "tok-123" })).toBe(true);
});
it.each([
  [{ origin: "http://localhost:3000" }],
  [{ origin: "https://evil.example.invalid", "x-csrf-token": "tok-123" }],
  [{ "x-csrf-token": "tok-123" }],
  [{ origin: "http://localhost:3000", "x-csrf-token": "wrong" }],
])("rejects %j", async (headers) => {
  expect(await check(headers as Record<string, string>)).toBe(false);
});
