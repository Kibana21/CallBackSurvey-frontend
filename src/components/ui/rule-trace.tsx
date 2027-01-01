import { Check, CircleHelp, X } from "lucide-react";
import { StatusPill, type Tone } from "@/components/ui/status";
import { cn } from "@/lib/cn";
import { leafSentence, type FieldInfo } from "@/lib/conditions";

export type TraceCondition = {
  pointer: string;
  fact: string;
  op: string;
  value?: unknown;
  result: "TRUE" | "FALSE" | "UNKNOWN";
  actual_value?: unknown;
};
export type TraceRule = {
  rule_id: string;
  name: string;
  priority: number;
  result: string;
  survey_code: string;
  winner: boolean;
  missing_fields: string[];
  also_matches?: boolean;
  conditions?: TraceCondition[];
};

/** How a rule fared, in the words used on every screen that explains a decision. */
export function ruleStatus(rule: TraceRule): { label: string; tone: Tone } {
  if (rule.result === "MATCHED")
    return rule.winner
      ? { label: "Applies · used", tone: "success" }
      : { label: "Also applies · not used", tone: "progress" };
  if (rule.result === "UNKNOWN_BLOCKED")
    return rule.winner
      ? { label: "Cannot decide · waits for review", tone: "attention" }
      : { label: "Cannot decide", tone: "attention" };
  if (rule.result === "UNKNOWN_SKIPPED")
    return { label: "Skipped · information missing", tone: "attention" };
  if (rule.result === "DISABLED") return { label: "Switched off", tone: "neutral" };
  if (rule.result === "NOT_EVALUATED") return { label: "Not checked", tone: "neutral" };
  return { label: "Does not apply", tone: "neutral" };
}

/**
 * The explanation of a survey selection decision (design-system §4.1 `ui/rule-trace`): every
 * rule in the order it was checked, its outcome in words, and, where the viewer may see them,
 * its conditions one by one. The outcome is always text as well as colour and icon.
 */
export function RuleTrace({
  rules,
  fields,
  otherwise,
  otherwiseUsed,
}: {
  rules: TraceRule[];
  fields: FieldInfo[];
  /** The "Otherwise" line of the rule set, in words. */
  otherwise?: string;
  otherwiseUsed?: boolean;
}) {
  const label = (fact: string) => fields.find((f) => f.fact === fact)?.label ?? "A field";
  const shown = (fact: string, value: unknown) =>
    fields.find((f) => f.fact === fact)?.options.find((o) => o.value === value)?.label ??
    (typeof value === "boolean" ? (value ? "Yes" : "No") : String(value));
  return (
    <ol className="m-0 flex list-none flex-col gap-3 p-0" aria-label="Rules, in the order checked">
      {rules.map((rule, i) => {
        const status = ruleStatus(rule);
        return (
          <li
            key={rule.rule_id}
            className={cn(
              "rounded-inner border border-line",
              rule.winner && rule.result === "MATCHED" && "border-success-line",
              rule.winner && rule.result !== "MATCHED" && "border-attention-line",
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
              <span className="min-w-0 text-body-sm">
                <span className="text-ink-muted">{i + 1} · </span>
                <strong className="font-semibold">{rule.name}</strong>
              </span>
              <StatusPill tone={status.tone}>{status.label}</StatusPill>
            </div>
            {rule.conditions && rule.conditions.length > 0 && (
              <ul className="m-0 flex list-none flex-col border-t border-line-soft p-0">
                {rule.conditions.map((c) => (
                  <li
                    key={c.pointer}
                    className="grid grid-cols-1 gap-1 border-b border-line-soft px-4 py-2 text-body-sm last:border-b-0 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]"
                  >
                    <span className="flex min-w-0 items-start gap-2">
                      {c.result === "TRUE" ? (
                        <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
                      ) : c.result === "FALSE" ? (
                        <X aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-muted" />
                      ) : (
                        <CircleHelp
                          aria-hidden="true"
                          className="mt-0.5 size-4 shrink-0 text-attention"
                        />
                      )}
                      <span>
                        {leafSentence(c, fields)}
                        <span className="sr-only">
                          {c.result === "TRUE"
                            ? ": yes"
                            : c.result === "FALSE"
                              ? ": no"
                              : ": unknown"}
                        </span>
                      </span>
                    </span>
                    <span className="text-ink-secondary">
                      {c.result === "UNKNOWN"
                        ? c.fact.startsWith("derived:")
                          ? "could not be worked out"
                          : "not provided"
                        : "actual_value" in c
                          ? `${c.fact.startsWith("derived:") ? "calculated" : "you entered"} ${
                              Array.isArray(c.actual_value)
                                ? `${c.actual_value.length} ${c.actual_value.length === 1 ? "item" : "items"}`
                                : shown(c.fact, c.actual_value)
                            }`
                          : c.result === "TRUE"
                            ? "yes"
                            : "no"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {(!rule.conditions || rule.conditions.length === 0) &&
              rule.missing_fields.length > 0 && (
                <p className="m-0 border-t border-line-soft px-4 py-2 text-body-sm text-ink-secondary">
                  Not provided: {rule.missing_fields.map(label).join(", ")}
                </p>
              )}
          </li>
        );
      })}
      {otherwise && (
        <li className="flex flex-wrap items-center justify-between gap-2 rounded-inner border border-dashed border-line px-4 py-3">
          <strong className="text-body-sm font-semibold">{otherwise}</strong>
          <StatusPill tone={otherwiseUsed ? "success" : "neutral"}>
            {otherwiseUsed ? "Used" : "Not needed"}
          </StatusPill>
        </li>
      )}
    </ol>
  );
}
