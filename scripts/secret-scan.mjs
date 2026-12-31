// Local secret scan (detect-secrets 1.5.0 via uvx). The lockfile is excluded: its integrity
// hashes are high-entropy by design and not secrets.
import { execFileSync } from "node:child_process";

const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { encoding: "utf8" })
  .split("\n")
  .filter((f) => f && f !== "pnpm-lock.yaml" && f !== ".secrets.baseline");
const mode = process.argv[2] === "baseline" ? "baseline" : "check";
if (mode === "baseline") {
  const out = execFileSync("uvx", ["-q", "detect-secrets@1.5.0", "scan", ...files], {
    encoding: "utf8",
  });
  process.stdout.write(out);
} else {
  execFileSync(
    "uvx",
    [
      "-q",
      "--from",
      "detect-secrets@1.5.0",
      "detect-secrets-hook",
      "--baseline",
      ".secrets.baseline",
      ...files,
    ],
    { stdio: "inherit" },
  );
  console.log("secret scan ok");
}
