import { test as base } from "@playwright/test";
import { appendFileSync, mkdirSync } from "node:fs";

// Records every browser-visible response (headers + text bodies) for the leak scan
// (AC-F001-012). The scan itself runs in e2e/leak-scan.teardown.ts.
export const RESPONSES_FILE = ".local/e2e-responses.jsonl";

export const test = base.extend<{ recordResponses: void }>({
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
