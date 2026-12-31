// Global teardown: AC-F001-012 / TC-F001-012 for the BFF and API processes and browser responses.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const SENTINEL = "SENTINEL-7f3c";
const backend = path.resolve(
  process.env.CALLBACKSURVEY_BACKEND_PATH ?? "../CallBackSurvey-backend",
);

function envSecrets(file: string, keys: string[]): string[] {
  if (!existsSync(file)) return [];
  const out: string[] = [];
  for (const line of readFileSync(file, "utf8").split("\n")) {
    const m = /^([A-Z_]+)=(.*)$/.exec(line.trim());
    if (!m || !keys.includes(m[1]!)) continue;
    const value = m[2]!;
    if (m[1] === "APP_DATABASE_URL") {
      const pw = /:\/\/[^:]+:([^@]+)@/.exec(value)?.[1];
      if (pw && pw.length >= 12) out.push(pw); // short passwords would match ordinary words
      out.push(value);
    } else if (m[1] === "SYNTHETIC_ISSUER_MACHINE_CLIENTS") {
      try {
        out.push(...Object.values(JSON.parse(value) as Record<string, string>));
      } catch {
        /* ignore */
      }
    } else if (value.length >= 12) out.push(value);
  }
  return out;
}

export default async function leakScan() {
  const secrets = [
    ...envSecrets(".env.local", ["OIDC_CLIENT_SECRET", "BFF_SESSION_KEY", "APP_DATABASE_URL"]),
    ...envSecrets(path.join(backend, ".env.local"), [
      "SYNTHETIC_ISSUER_BFF_CLIENT_SECRET",
      "SYNTHETIC_ISSUER_MACHINE_CLIENTS",
      "APP_DATABASE_URL",
    ]),
  ];
  const patterns: Record<string, RegExp> = {
    sentinel: new RegExp(SENTINEL),
    jwt: /eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]+/,
    connection_string: /postgres(?:ql)?(?:\+\w+)?:\/\//i,
  };
  const surfaces: Record<string, string> = {
    "bff log": existsSync(".local/e2e-bff.log") ? readFileSync(".local/e2e-bff.log", "utf8") : "",
    "api log": existsSync(".local/e2e-api.log") ? readFileSync(".local/e2e-api.log", "utf8") : "",
    "browser responses": existsSync(".local/e2e-responses.jsonl")
      ? readFileSync(".local/e2e-responses.jsonl", "utf8")
      : "",
  };
  const findings: string[] = [];
  for (const [surface, text] of Object.entries(surfaces)) {
    for (const [name, re] of Object.entries(patterns))
      if (re.test(text)) findings.push(`${surface}: ${name}`);
    const leaked = secrets.filter((s) => text.includes(s)).length;
    if (leaked) findings.push(`${surface}: ${leaked} configured secret value(s)`);
  }
  const sizes = Object.entries(surfaces)
    .map(([k, v]) => `${k}=${v.split("\n").length} lines`)
    .join(", ");
  console.log(
    `LEAK_SCAN ${findings.length ? "FAILED" : "ok"}: ${sizes}; ${secrets.length} secret values checked`,
  );
  if (findings.length) throw new Error(`Leak scan failed:\n  ${findings.join("\n  ")}`);
}
