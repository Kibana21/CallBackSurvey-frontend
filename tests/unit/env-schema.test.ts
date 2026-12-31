// Covers AC-F001-011 (BFF configuration part) / TC-F001-011.
import { parseEnv } from "@config/env-schema.mjs";

const SENTINEL = "SENTINEL-7f3c";
const base = {
  APP_ENV: "production",
  APP_DATABASE_URL: `postgresql+psycopg://u:${SENTINEL}@localhost:5432/callbacksurvey`,
  APP_ORIGIN: "https://portal.example.invalid",
  BACKEND_BASE_URL: "http://127.0.0.1:8000",
  OIDC_ISSUER: "https://idp.example.invalid",
  OIDC_CLIENT_ID: "bff",
  OIDC_CLIENT_SECRET: SENTINEL,
  AUTH_SYNTHETIC_ENABLED: "false",
  BFF_SESSION_KEY: Buffer.alloc(32, 1).toString("base64"),
};

describe("BFF env schema", () => {
  it("accepts a valid production configuration", () => {
    expect(parseEnv(base).ok).toBe(true);
  });
  it.each([
    ["synthetic enabled", { AUTH_SYNTHETIC_ENABLED: "true" }],
    ["synthetic issuer trusted", { OIDC_ISSUER: "http://127.0.0.1:8090" }],
    ["secret missing", { OIDC_CLIENT_SECRET: undefined }],
    ["database url missing", { APP_DATABASE_URL: undefined }],
    ["short session key", { BFF_SESSION_KEY: "abc" }],
  ])("rejects %s without leaking values", (_name, change) => {
    const result = parseEnv({ ...base, ...change });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(JSON.stringify(result.fields)).not.toContain(SENTINEL);
  });
  it.each(["local", "test"])("allows synthetic sign-in in %s", (env) => {
    const r = parseEnv({
      ...base,
      APP_ENV: env,
      AUTH_SYNTHETIC_ENABLED: "true",
      OIDC_ISSUER: "http://127.0.0.1:8090",
      APP_ORIGIN: "http://localhost:3000",
    });
    expect(r.ok).toBe(true);
  });
});
