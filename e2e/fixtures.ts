import { test as base } from "@playwright/test";
import { appendFileSync, mkdirSync } from "node:fs";

// Records every browser-visible response (headers + text bodies) for the leak scan
// (AC-F001-012). The scan itself runs in e2e/leak-scan.teardown.ts.
export const RESPONSES_FILE = ".local/e2e-responses.jsonl";

// VAC-09: any CSP violation (or other browser error) reported in the console fails the test.
const CSP = /Content Security Policy|Refused to (apply|load|execute)/i;

export const test = base.extend<{ recordResponses: void; noCspViolations: void }>({
  noCspViolations: [
    async ({ page }, use) => {
      const violations: string[] = [];
      page.on("console", (m) => {
        if (CSP.test(m.text())) violations.push(m.text());
      });
      await use();
      if (violations.length) throw new Error(`CSP violations:\n${violations.join("\n")}`);
    },
    { auto: true },
  ],
  recordResponses: [
    async ({ page }, use) => {
      mkdirSync(".local", { recursive: true });
      page.on("response", async (res) => {
        const type = res.headers()["content-type"] ?? "";
        let body = "";
        if (/json|html|text|javascript|x-component/.test(type))
          body = await res.text().catch(() => "");
        appendFileSync(
          RESPONSES_FILE,
          JSON.stringify({ url: res.url(), status: res.status(), headers: res.headers(), body }) +
            "\n",
        );
      });
      await use();
    },
    { auto: true },
  ],
});

export { expect } from "@playwright/test";
