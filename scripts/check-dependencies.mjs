// Fail if forbidden packages (AI providers, telephony, Redis/TaskIQ-like queues) are installed.
import { readFileSync } from "node:fs";

const FORBIDDEN =
  /^(@google\/genai|@google\/generative-ai|@google-cloud\/.*|openai|@anthropic-ai\/.*|langchain|@langchain\/.*|twilio|@vonage\/.*|purecloud.*|genesys.*|redis|ioredis|bullmq|bull|@aws-sdk\/.*|firebase.*)$/;
const lock = readFileSync("pnpm-lock.yaml", "utf8");
const names = new Set(
  [...lock.matchAll(/^ {2}'?(@?[^@\s':]+(?:\/[^@\s':]+)?)@/gm)].map((m) => m[1]),
);
const found = [...names].filter((n) => FORBIDDEN.test(n));
if (found.length) {
  console.error(`forbidden dependencies: ${found.join(", ")}`);
  process.exit(1);
}
console.log(`dependency allowlist ok (${names.size} packages)`);
