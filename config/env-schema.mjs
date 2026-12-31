// Shared fail-closed BFF environment schema (AC-F001-011; ADR-012/015/016).
// Used by scripts/preflight.mjs (before `next dev`/`next start`) and src/server/config.ts.
// Error output contains variable names and issue codes only — never values.
import { z } from "zod";

export const SYNTHETIC_ENVIRONMENTS = new Set(["local", "test"]);
const LOOPBACK = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

const bool = z
  .enum(["true", "false"])
  .default("false")
  .transform((v) => v === "true");
const intFrom = (def) => z.coerce.number().int().positive().default(def);

export const envSchema = z
  .object({
    APP_ENV: z.enum(["local", "test", "staging", "production"]),
    APP_DATABASE_URL: z.string().min(1),
    APP_ORIGIN: z.string().url(),
    BACKEND_BASE_URL: z.string().url(),
    OIDC_ISSUER: z.string().url(),
    OIDC_CLIENT_ID: z.string().min(1),
    OIDC_CLIENT_SECRET: z.string().min(1),
    OIDC_SCOPES: z.string().default("openid profile"),
    AUTH_SYNTHETIC_ENABLED: bool,
    BFF_SESSION_KEY: z.string().refine((v) => {
      try {
        return Buffer.from(v, "base64").length === 32;
      } catch {
        return false;
      }
    }, "must be 32 bytes base64"),
    BFF_SESSION_KEY_ID: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,32}$/)
      .default("k1"),
    SESSION_IDLE_SECONDS: intFrom(1800),
    SESSION_ABSOLUTE_SECONDS: intFrom(28800),
  })
  .superRefine((env, ctx) => {
    if (SYNTHETIC_ENVIRONMENTS.has(env.APP_ENV)) return;
    if (env.AUTH_SYNTHETIC_ENABLED) {
      ctx.addIssue({ code: "custom", path: ["AUTH_SYNTHETIC_ENABLED"], message: "forbidden" });
    }
    const issuer = new URL(env.OIDC_ISSUER);
    if (issuer.protocol !== "https:" || LOOPBACK.has(issuer.hostname)) {
      ctx.addIssue({ code: "custom", path: ["OIDC_ISSUER"], message: "untrusted" });
    }
    if (new URL(env.APP_ORIGIN).protocol !== "https:") {
      ctx.addIssue({ code: "custom", path: ["APP_ORIGIN"], message: "https required" });
    }
  });

/** Returns {ok:true, env} or {ok:false, fields:[...]} with names/codes only. */
export function parseEnv(source) {
  const result = envSchema.safeParse(source);
  if (result.success) return { ok: true, env: result.data };
  const fields = result.error.issues.map((i) => `${i.path.join(".") || "env"}:${i.code}`);
  return { ok: false, fields };
}
