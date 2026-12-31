import "server-only";
import { parseEnv, type BffEnv } from "@config/env-schema.mjs";

let cached: BffEnv | undefined;

/** Fail-closed configuration (AC-F001-011). Error text contains names/codes only. */
export function config(): BffEnv {
  if (cached) return cached;
  const result = parseEnv(process.env);
  if (!result.ok) {
    throw new Error(`CONFIG_INVALID: ${result.fields.join(", ")}`);
  }
  cached = result.env;
  return cached;
}

export function isSyntheticEnv(env: BffEnv = config()): boolean {
  return env.APP_ENV === "local" || env.APP_ENV === "test";
}
