import { mkdirSync, rmSync } from "node:fs";

// Fresh capture files for each run.
export default async function setup() {
  mkdirSync(".local", { recursive: true });
  rmSync(".local/e2e-responses.jsonl", { force: true });
}
