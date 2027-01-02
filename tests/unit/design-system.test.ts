// Design-system VAC-01 and VAC-04 (06-ui-ux/design-system.md §3, §6).
// VAC-01: typography, radius and shadow come only from the named tokens in src/app/globals.css
// (text-display|title|heading|body|body-sm|small|caption|label, tracking-*, rounded-*, shadow-*);
// no arbitrary Tailwind typography/radius/shadow values, no inline font sizes, and no raw hex
// colours outside the token file, except the documented exceptions below.
// VAC-04: no unstyled native controls. Every
// <input>/<select>/<textarea> uses the shared `.control` / `.check` styles and every raw
// <button> outside src/components/ui uses the shared buttonVariants (or the Button component).
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.resolve(__dirname, "../../src");
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? files(p) : p.endsWith(".tsx") ? [p] : [];
  });

const tsFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    return statSync(p).isDirectory() ? tsFiles(p) : /\.ts$/.test(p) ? [p] : [];
  });

/** Opening JSX tags of the given element, up to the closing `>` of the tag (attributes only). */
function tags(text: string, el: string): string[] {
  const out: string[] = [];
  const re = new RegExp(`<${el}(\\s|>)`, "g");
  for (let m = re.exec(text); m; m = re.exec(text)) {
    let depth = 0;
    let i = m.index + 1;
    for (; i < text.length; i++) {
      const c = text[i];
      if (c === "{") depth++;
      else if (c === "}") depth--;
      else if (c === ">" && depth === 0) break;
    }
    out.push(text.slice(m.index, i + 1));
  }
  return out;
}

/**
 * Documented VAC-01 exceptions (design-system.md §3 "Exceptions"). Each entry: file (relative to
 * src/), the exact allowed text, and why. Keep this list short; review additions in code review.
 */
const VAC01_EXCEPTIONS: { file: string; match: string; why: string }[] = [
  { file: "components/brand.tsx", match: "#fff", why: "product-mark SVG artwork (white stroke)" },
  { file: "components/brand.tsx", match: "#ffd1d9", why: "product-mark SVG artwork (dot)" },
];

const VAC01_RULES: [string, RegExp][] = [
  ["arbitrary font size", /\btext-\[(?:[0-9.]+(?:px|rem|em)|length:[^\]]+)\]/g],
  ["arbitrary line height", /\bleading-\[[^\]]+\]/g],
  ["arbitrary letter spacing", /\btracking-\[[^\]]+\]/g],
  ["arbitrary font weight/family", /\bfont-\[[^\]]+\]/g],
  ["arbitrary radius", /\brounded(?:-[trblxyse]{1,2})?-\[[^\]]+\]/g],
  ["arbitrary shadow", /\bshadow-\[[^\]]+\]/g],
  ["inline font size", /fontSize\s*[:=]|font-size\s*:/g],
  ["raw hex colour", /(?:fill|stroke|color|background)?=?["'`]?#[0-9a-fA-F]{3,8}\b["'`]?/g],
];

describe("VAC-01 token-only typography, radius, shadow and colour", () => {
  const sources = [...files(SRC), ...tsFiles(SRC)].map((p) => ({
    rel: path.relative(SRC, p),
    text: readFileSync(p, "utf8"),
  }));
  it.each(VAC01_RULES)("no %s outside documented exceptions", (_name, re) => {
    const hits = sources.flatMap(({ rel, text }) =>
      [...text.matchAll(re)]
        .map((m) => m[0])
        .filter((hit) => !VAC01_EXCEPTIONS.some((e) => e.file === rel && hit.includes(e.match)))
        .map((hit) => `${rel}: ${hit}`),
    );
    expect(hits).toEqual([]);
  });

  it("each rule detects a violation (guard self-test)", () => {
    const samples = [
      "text-[13px]",
      "leading-[22px]",
      "tracking-[0.1em]",
      "font-[600]",
      "rounded-[6px]",
      "shadow-[0_1px_2px_red]",
      "style={{ fontSize: 12 }}",
      'fill="#c8102e"',
    ];
    VAC01_RULES.forEach(([name, re], i) => {
      expect((samples[i] ?? "").match(new RegExp(re.source, "g")), name).not.toBeNull();
    });
    const clean = "text-body-sm rounded-card shadow-card";
    VAC01_RULES.forEach(([, re]) => expect(clean.match(new RegExp(re.source, "g"))).toBeNull());
  });

  it("globals.css applies only named type tokens", () => {
    const css = readFileSync(path.join(SRC, "app/globals.css"), "utf8");
    const applied = [...css.matchAll(/@apply[^;]*/g)].map((m) => m[0]).join("\n");
    expect(applied.match(/\b(?:text|leading|tracking|rounded|shadow)-\[[^\]]+\]/g) ?? []).toEqual(
      [],
    );
  });
});

describe("VAC-04 styled controls only", () => {
  const all = files(SRC).map((p) => ({
    rel: path.relative(SRC, p),
    text: readFileSync(p, "utf8"),
  }));

  it("inputs, selects and textareas use .control or .check", () => {
    const bad = all.flatMap(({ rel, text }) =>
      ["input", "select", "textarea"].flatMap((el) =>
        tags(text, el)
          .filter((t) => !/type=["']hidden["']/.test(t))
          .filter((t) => !/className=[^>]*\b(control|check)\b/.test(t))
          .map((t) => `${rel}: ${t.replace(/\s+/g, " ").slice(0, 80)}`),
      ),
    );
    expect(bad).toEqual([]);
  });

  it("raw buttons outside components/ui use buttonVariants", () => {
    const bad = all
      .filter(({ rel }) => !rel.startsWith(`components${path.sep}ui${path.sep}`))
      .flatMap(({ rel, text }) =>
        tags(text, "button")
          .filter((t) => !t.includes("buttonVariants"))
          .map((t) => `${rel}: ${t.replace(/\s+/g, " ").slice(0, 80)}`),
      );
    expect(bad).toEqual([]);
  });
});

// CP-03 extensions (design-system.md §4.1, G-5): new needs are shared components, not page styling.
describe("CP-03 shared components (G-5)", () => {
  const all = files(SRC).map((p) => ({
    rel: path.relative(SRC, p),
    text: readFileSync(p, "utf8"),
  }));

  it("the Milestone 1 extensions live in components/ui", () => {
    const ui = all.map(({ rel }) => rel).filter((rel) => rel.startsWith(`components${path.sep}ui`));
    for (const name of [
      "dialog",
      "disclosure-group",
      "validation-summary",
      "diff-view",
      "list-row",
    ])
      expect(ui).toContain(path.join("components", "ui", `${name}.tsx`));
  });

  it("the Milestone 2 extensions live in components/ui", () => {
    const ui = all.map(({ rel }) => rel).filter((rel) => rel.startsWith(`components${path.sep}ui`));
    for (const name of [
      "tab-list",
      "choice-group",
      "condition-builder",
      "wording-input",
      "move-buttons",
      // Milestone 3: the explanation of a survey selection decision, and the wait screen.
      "rule-trace",
      "retry-later",
    ])
      expect(ui).toContain(path.join("components", "ui", `${name}.tsx`));
  });

  it("every dialog is the shared ui/dialog (no page-specific <dialog>)", () => {
    const bad = all
      .filter(({ rel }) => rel !== path.join("components", "ui", "dialog.tsx"))
      .filter(({ text }) => tags(text, "dialog").length > 0)
      .map(({ rel }) => rel);
    expect(bad).toEqual([]);
  });

  it("version states are rendered only through the status vocabulary", () => {
    const CODES = /["'`>](PENDING_APPROVAL|SUPERSEDED|STAGING|WITHDRAWN)["'`<]/;
    const allowed = new Set([path.join("components", "program", "version-actions.tsx")]);
    const bad = all
      .filter(({ rel }) => rel.startsWith("app") || rel.startsWith("components"))
      .filter(({ rel }) => !allowed.has(rel))
      .filter(({ text }) => />\s*\{[^}]*\.state\s*\}\s*</.test(text) || CODES.test(text))
      .filter(({ rel }) => !rel.endsWith("review-actions.tsx"))
      .map(({ rel }) => rel);
    expect(bad).toEqual([]);
  });
});

// CP-04 Milestone 3 (design-system.md §4.3, G-5): what the Conversation Playground needed is
// shared, and its standard screens keep technical vocabulary out (AC-F006-050, 057).
describe("CP-04 Conversation Playground (G-5, VAC-11)", () => {
  const all = [...files(SRC), ...tsFiles(SRC)].map((p) => ({
    rel: path.relative(SRC, p),
    text: readFileSync(p, "utf8"),
  }));
  it("the Milestone 3 extensions live in components/ui", () => {
    const ui = all.map(({ rel }) => rel).filter((rel) => rel.startsWith(`components${path.sep}ui`));
    for (const name of ["conversation-turns", "reply-bar", "code-block"])
      expect(ui).toContain(path.join("components", "ui", `${name}.tsx`));
  });
  it("the standard screens contain no technical vocabulary", () => {
    // The advanced area is the one place where technical terms are allowed.
    const advanced = new Set(["advanced.tsx", "advanced-options.tsx"]);
    const denied =
      /STEP_BY_STEP|FULL_WORKFLOW|HYBRID|turn_token|state_id|snapshot|tool call|delivery mode|JSON|prompt|token|disposition|end_reason/;
    const standard = all.filter(
      ({ rel }) =>
        rel.startsWith(path.join("components", "playground")) && !advanced.has(path.basename(rel)),
    );
    expect(standard.length).toBeGreaterThanOrEqual(4);
    const shown = (text: string) =>
      // What a person reads: text between tags and quoted strings in JSX, not code.
      [...text.matchAll(/>([^<>{}]+)</g)].map((m) => m[1]!).join(" ");
    const bad = standard
      .filter(({ rel }) => rel !== path.join("components", "playground", "test-setup.tsx"))
      .flatMap(({ rel, text }) => (denied.test(shown(text)) ? [rel] : []));
    expect(bad).toEqual([]);
  });
  it("the playground keeps no rule of its own: replies are passed on as chosen", () => {
    const playground = all.filter(({ rel }) => rel.includes("playground"));
    for (const { rel, text } of playground) {
      // No routing, applicability or completion is computed in the browser (AC-F006-045).
      expect(text, rel).not.toMatch(/applicable_if|evaluateCondition|\bnextQuestion\b|on_decline/);
    }
  });
});
