// Fail-closed BFF start check (AC-F001-011). Runs before `next dev` / `next start`.
import { parseEnv } from "../config/env-schema.mjs";

const result = parseEnv(process.env);
if (!result.ok) {
  process.stderr.write(
    JSON.stringify({
      event: "system.config_rejected",
      code: "CONFIG_INVALID",
      fields: result.fields,
    }) + "\n",
  );
  process.exit(78);
}
process.stdout.write(`preflight ok (APP_ENV=${result.env.APP_ENV})\n`);
