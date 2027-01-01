// Design-system VAC-04 (06-ui-ux/design-system.md §6): no unstyled native controls. Every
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
