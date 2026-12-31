// Generate API types from the authoritative specs contract (never hand-edit the output).
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const specs = process.env.CALLBACKSURVEY_SPECS_PATH ?? "../CallBackSurvey-specs";
const input = path.resolve(specs, "04-contracts/openapi.yaml");
if (!existsSync(input)) {
  console.error(`openapi.yaml not found under CALLBACKSURVEY_SPECS_PATH (${specs})`);
  process.exit(1);
}
execFileSync(
  process.execPath,
  [
    path.resolve("node_modules/openapi-typescript/bin/cli.js"),
    input,
    "-o",
    "src/lib/api/schema.d.ts",
  ],
  { stdio: "inherit" },
);
