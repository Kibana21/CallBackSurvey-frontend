"use client";

import { AlertTriangle, Info, OctagonAlert } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { findingMessage, SEVERITY_LABELS, type Finding, type Names } from "@/lib/findings";

const ICON = { E: OctagonAlert, W: AlertTriangle, I: Info } as const;
const TONE = {
  E: "border-danger-line bg-danger-soft text-danger-deep",
  W: "border-attention-line bg-attention-soft text-attention",
  I: "border-info-line bg-info-soft text-info-ink",
} as const;

/**
 * Findings in plain language (design-system §4.1 `ui/validation-summary`). Each finding is a
 * control that takes the user to the affected field; severity is an icon plus text; the code is
 * a secondary reference for support.
 */
export function ValidationSummary({
  findings,
  labels,
  onActivate,
  title = "Checks",
  note,
  reader = false,
  names,
}: {
  findings: Finding[];
  labels?: Map<string, string>;
  onActivate?: (finding: Finding) => void;
  title?: string;
  /** What the user is expected to do about these findings, in one sentence. */
  note?: string;
  /** The viewer cannot act on the findings (not an author of this draft). */
  reader?: boolean;
  /** Labels for the customer fields and questions a finding mentions. */
  names?: Names;
}) {
  if (findings.length === 0) return null;
  const ordered = [...findings].sort(
    (a, b) => "EWI".indexOf(a.severity) - "EWI".indexOf(b.severity),
  );
  return (
    <section aria-label={title} className="flex flex-col gap-2">
      {note && <p className="m-0 text-body-sm text-ink-secondary">{note}</p>}
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {ordered.map((f) => {
          const Icon = ICON[f.severity];
          const body = (
            <>
              <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span className="min-w-0">
                <strong className="font-semibold">
                  {f.severity === "W" && reader
                    ? "Needs the author’s acceptance"
                    : SEVERITY_LABELS[f.severity]}
                  :
                </strong>{" "}
                {findingMessage(f, labels, names)}{" "}
                <span className="whitespace-nowrap text-caption">Ref. {f.code}</span>
              </span>
            </>
          );
          return (
            <li key={`${f.code}${f.document}${f.pointer}`}>
              {onActivate ? (
                <button
                  type="button"
                  onClick={() => onActivate(f)}
                  className={cn(
                    buttonVariants({ variant: "ghost" }),
                    "h-auto w-full items-start justify-start whitespace-normal rounded-inner border px-3.5 py-2.5 text-left text-body-sm font-normal leading-5",
                    TONE[f.severity],
                  )}
                >
                  {body}
                </button>
              ) : (
                <div
                  className={cn(
                    "flex items-start gap-2 rounded-inner border px-3.5 py-2.5 text-body-sm leading-5",
                    TONE[f.severity],
                  )}
                >
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
