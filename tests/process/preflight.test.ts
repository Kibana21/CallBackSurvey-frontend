// Covers AC-F001-011 (BFF process) / TC-F001-011: exits non-zero before binding a port.
import { spawnSync } from "node:child_process";
import net from "node:net";

const SENTINEL = "SENTINEL-7f3c";
const base: Record<string, string> = {
  PATH: process.env.PATH ?? "",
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

function portInUse(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const s = net.connect(port, "127.0.0.1");
    s.once("connect", () => {
      s.destroy();
      resolve(true);
    });
    s.once("error", () => resolve(false));
  });
}

describe.each([
  ["synthetic enabled", { AUTH_SYNTHETIC_ENABLED: "true" }],
  ["synthetic issuer trusted", { OIDC_ISSUER: "http://127.0.0.1:8090" }],
  ["secret missing", { OIDC_CLIENT_SECRET: "" }],
])("BFF start with %s", (_n, change) => {
  it("exits 78 with CONFIG_INVALID, no secret output, port unbound", async () => {
    const port = 3917;
    const env = { ...base, ...change, PORT: String(port) } as unknown as NodeJS.ProcessEnv;
    // Same command chain as `pnpm start`: preflight gates `next start`.
    const r = spawnSync("sh", ["-c", `node scripts/preflight.mjs && npx next start -p ${port}`], {
      env,
      encoding: "utf8",
      timeout: 60_000,
    });
    expect(r.status).toBe(78);
    expect(r.stderr).toContain("CONFIG_INVALID");
    expect(r.stderr + r.stdout).not.toContain(SENTINEL);
    expect(await portInUse(port)).toBe(false);
  });
});
