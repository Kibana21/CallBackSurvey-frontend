"use client";

import { Check, Copy, Download } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

/**
 * Read-only block of generated text (design-system §4.3 `ui/code-block`): workflow JSON or a
 * generated prompt. It can be copied or saved as a file, never edited. The size is stated in
 * characters; a token figure is always labelled as an estimate by the caller.
 */
export function CodeBlock({
  label,
  text,
  fileName,
  meta,
}: {
  /** What the block holds, for screen readers and the region name. */
  label: string;
  text: string;
  /** When given, a "Save as file" button offers exactly this text under this name. */
  fileName?: string;
  meta?: ReactNode;
}) {
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("yes");
    } catch {
      setCopied("failed");
    }
  }
  function save() {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName ?? "export.txt";
    link.click();
    URL.revokeObjectURL(url);
  }
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-small text-ink-secondary">
          {meta}
        </span>
        <span className="flex flex-wrap items-center gap-2">
          <span role="status" className="text-small text-ink-secondary">
            {copied === "yes"
              ? "Copied"
              : copied === "failed"
                ? "Could not copy. Select the text instead."
                : ""}
          </span>
          <Button type="button" variant="secondary" size="sm" onClick={copy}>
            {copied === "yes" ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            Copy
          </Button>
          {fileName && (
            <Button type="button" variant="secondary" size="sm" onClick={save}>
              <Download aria-hidden="true" />
              Save as file
            </Button>
          )}
        </span>
      </div>
      <pre
        role="region"
        aria-label={label}
        tabIndex={0}
        className="m-0 max-h-[28rem] overflow-auto whitespace-pre-wrap break-words rounded-inner border border-line bg-surface-muted p-3 font-mono text-small text-ink"
      >
        {text}
      </pre>
    </div>
  );
}
