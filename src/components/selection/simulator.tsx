"use client";

import { Check, CircleCheck, Minus, Play, TriangleAlert, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { bffPost, useCsrf } from "@/components/csrf";
import { CustomerForm } from "@/components/customer-form";
import { Button } from "@/components/ui/button";
import { Card, SectionLabel } from "@/components/ui/card";
import { Callout } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { RuleTrace, type TraceRule } from "@/components/ui/rule-trace";
import type { FieldInfo } from "@/lib/conditions";
import type { Doc } from "@/lib/customer";
import { pendingReasonLabel } from "@/lib/labels";
import { problemMessage } from "@/lib/problems";
import {
  expectedWords,
  surveyName,
  type RuleDocument,
  type Scenario,
  type SurveyChoice,
} from "@/lib/selection";

type Section = { alias: string; title: string; kind: string; applicability: string };
type Result = {
  rule_set_version_no: number;
  derived_facts: { name: string; title?: string | null; value: string }[];
  rules: TraceRule[];
  outcome: {
    kind: "ASSIGNED" | "PENDING" | "REQUEST_REJECTED";
    basis: string | null;
    survey_code: string | null;
    survey_title?: string | null;
    survey_version_no: number | null;
    pending_reason: string | null;
    step: string;
  };
  missing_fields: string[];
  would_remain_pending: boolean;
  expected_sections: Section[];
};

const APPLIES: Record<string, { label: string; icon: "yes" | "no" | "later" }> = {
  ALWAYS: { label: "Always asked", icon: "yes" },
  APPLIES: { label: "Applies to this customer", icon: "yes" },
  DOES_NOT_APPLY: { label: "Does not apply to this customer", icon: "no" },
  DEPENDS_ON_ANSWERS: { label: "Depends on what the customer says in the call", icon: "later" },
  INFORMATION_MISSING: { label: "Cannot be decided: information is missing", icon: "later" },
};

/**
 * Try an example. The service's own selection engine evaluates the synthetic customer, so what
 * is explained here is what would happen to a real case. Nothing is saved and no case is made.
 */
export function Simulator({
  base,
  programVersionId,
  versionId,
  versions,
  document,
  scenarios,
  fields,
  sample,
  surveys,
}: {
  base: string;
  programVersionId: string;
  versionId: string;
  versions: { id: string; label: string }[];
  document: RuleDocument;
  scenarios: Scenario[];
  fields: FieldInfo[];
  sample: Doc;
  surveys: SurveyChoice[];
}) {
  const csrf = useCsrf();
  const router = useRouter();
  const [customer, setCustomer] = useState<Doc>(sample);
  const [saved, setSaved] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const label = (fact: string) => fields.find((f) => f.fact === fact)?.label ?? "a field";

  async function run() {
    setBusy(true);
    setError(null);
    const { status, data } = await bffPost("/bff/assignment-simulations", csrf, {
      program_version_id: programVersionId,
      rule_set_version_id: versionId,
      variables: customer,
    });
    setBusy(false);
    if (status === 200) return setResult(data as unknown as Result);
    setResult(null);
    setError(
      status === 422
        ? "This customer does not fit the program’s customer fields, or these rules are not complete yet. Check the values, or go back and finish the rules."
        : problemMessage(typeof data.code === "string" ? data.code : undefined),
    );
  }
  const o = result?.outcome;
  const winner = result ? result.rules.findIndex((r) => r.winner) : -1;
  // The rules selected a survey, but it cannot be given to a case right now.
  const unusable = !!o && o.kind === "PENDING" && o.step === "TARGET_CHECK" && !!o.survey_code;
  const chosen = scenarios.find((s) => s.scenario_id === saved);
  const conditional = (result?.expected_sections ?? []).filter((s) => s.applicability !== "ALWAYS");
  return (
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)]">
      <Card className="flex min-w-0 flex-col gap-4 p-5" aria-labelledby="sim-customer">
        <SectionLabel id="sim-customer">Synthetic customer</SectionLabel>
        <Callout kind="warning" role="note">
          <strong className="font-semibold">Synthetic data only.</strong> Nothing entered here is
          saved.
        </Callout>
        <Field id="sim-version" label="Rules to try">
          <select
            id="sim-version"
            className="control"
            value={versionId}
            onChange={(e) => router.push(`${base}?version=${e.target.value}`)}
          >
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.label}
              </option>
            ))}
          </select>
        </Field>
        {scenarios.length > 0 && (
          <Field id="sim-saved" label="Saved example">
            <select
              id="sim-saved"
              className="control"
              value={saved}
              onChange={(e) => {
                setSaved(e.target.value);
                const found = scenarios.find((s) => s.scenario_id === e.target.value);
                setCustomer(found ? (structuredClone(found.variables) as Doc) : sample);
                setResult(null);
              }}
            >
              <option value="">Start from a blank customer</option>
              {scenarios.map((s) => (
                <option key={s.scenario_id} value={s.scenario_id}>
                  {s.name}
                </option>
              ))}
            </select>
          </Field>
        )}
        <CustomerForm
          fields={fields}
          value={customer}
          onChange={(next) => {
            setCustomer(next);
            setResult(null);
          }}
          idPrefix="sim"
        />
        <Button type="button" disabled={busy} onClick={() => void run()}>
          <Play aria-hidden="true" />
          {busy ? "Working…" : "Show which survey"}
        </Button>
      </Card>
      <div className="flex min-w-0 flex-col gap-4" aria-live="polite">
        {error && <Callout kind="error">{error}</Callout>}
        {!result && !error && (
          <Card className="p-5">
            <p className="m-0 text-body-sm text-ink-secondary">
              Enter a synthetic customer, or pick a saved example, and choose “Show which survey”.
              Every rule is explained, including the ones that were not used.
            </p>
          </Card>
        )}
        {result && o && (
          <Card className="flex min-w-0 flex-col gap-4 p-5" aria-labelledby="sim-result">
            <SectionLabel id="sim-result">
              {o.kind === "ASSIGNED"
                ? "Result · a survey is selected"
                : o.kind === "REQUEST_REJECTED"
                  ? "Result · the request would be refused"
                  : "Result · the case would wait"}
            </SectionLabel>
            {o.kind === "ASSIGNED" ? (
              <Callout kind="success">
                <strong className="font-semibold">
                  This customer would receive:{" "}
                  {o.survey_title ?? surveyName(o.survey_code, surveys)}
                </strong>{" "}
                (version {o.survey_version_no}, live){" "}
                {winner >= 0
                  ? `because rule ${winner + 1} applies.`
                  : "because no rule applies and this is what “Otherwise” selects."}
              </Callout>
            ) : o.kind === "REQUEST_REJECTED" ? (
              <Callout kind="warning">
                <strong className="font-semibold">The request would be refused.</strong> The sending
                system named a survey that is not permitted.
              </Callout>
            ) : unusable ? (
              // Three separate things: what the rules select, whether that survey can be used
              // now, and what therefore happens to a case.
              <Callout kind="warning">
                <strong className="font-semibold">This case would wait for assignment.</strong>
                <ul className="m-0 mt-1 flex list-none flex-col gap-1 p-0">
                  <li>
                    <strong className="font-semibold">The rules select:</strong>{" "}
                    {o.survey_title ?? surveyName(o.survey_code, surveys)}{" "}
                    {winner >= 0 ? `(rule ${winner + 1} applies)` : "(“Otherwise”)"}.
                  </li>
                  <li>
                    <strong className="font-semibold">Can it be used now:</strong> no.{" "}
                    {pendingReasonLabel(o.pending_reason)}.
                  </li>
                  <li>
                    <strong className="font-semibold">What happens:</strong> the case waits. It is
                    not given another survey, and it is not assigned automatically later; a
                    supervisor assigns it once the survey can be used.
                  </li>
                </ul>
              </Callout>
            ) : (
              <Callout kind="warning">
                <strong className="font-semibold">This case would wait for review.</strong>{" "}
                {o.pending_reason === "RULE_INPUT_UNKNOWN" && winner >= 0
                  ? `Rule ${winner + 1} cannot be decided because ${result.missing_fields
                      .map(label)
                      .join(", ")} was not provided.`
                  : `${pendingReasonLabel(o.pending_reason)}${
                      o.survey_code
                        ? ` (${o.survey_title ?? surveyName(o.survey_code, surveys)})`
                        : ""
                    }.`}{" "}
                A supervisor can assign the case once this is resolved.
              </Callout>
            )}
            {chosen && (
              <p className="m-0 text-body-sm text-ink-secondary">
                This saved example should give:{" "}
                <strong className="font-semibold">
                  {expectedWords(chosen.expected, document, surveys)}
                </strong>
                .
              </p>
            )}
            {result.derived_facts.length > 0 && (
              <p className="m-0 text-body-sm">
                Calculated:{" "}
                {result.derived_facts.map((d, i) => (
                  <span key={d.name}>
                    {i > 0 && " · "}
                    <strong className="font-semibold">
                      {d.title ?? label(`derived:${d.name}`)}
                    </strong>{" "}
                    ={" "}
                    {d.value === "UNRESOLVED"
                      ? "could not be worked out"
                      : (fields
                          .find((f) => f.fact === `derived:${d.name}`)
                          ?.options.find((x) => x.value === d.value)?.label ?? d.value)}
                  </span>
                ))}
              </p>
            )}
            <RuleTrace
              rules={result.rules}
              fields={fields}
              otherwise={
                document.default.action === "ASSIGN"
                  ? `Otherwise → ${surveyName(document.default.survey_code, surveys)}`
                  : "Otherwise → the case waits for review"
              }
              otherwiseUsed={o.step === "DEFAULT" || (o.step === "TARGET_CHECK" && winner < 0)}
            />
          </Card>
        )}
        {result && o?.kind === "ASSIGNED" && (
          <Card className="flex min-w-0 flex-col gap-3 p-5" aria-labelledby="sim-sections">
            <SectionLabel id="sim-sections">
              What this customer would be asked in that survey
            </SectionLabel>
            <p className="m-0 text-body-sm text-ink-secondary">
              One conversation with one opening, one verification and one closing. The sections
              below are included or left out for this customer.
            </p>
            <ul className="m-0 flex list-none flex-col gap-2 p-0">
              {(conditional.length > 0 ? result.expected_sections : []).map((s) => {
                const a = APPLIES[s.applicability] ?? APPLIES.ALWAYS!;
                return (
                  <li key={s.alias} className="flex items-start gap-2 text-body-sm">
                    {a.icon === "yes" ? (
                      <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
                    ) : a.icon === "no" ? (
                      <X aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-ink-muted" />
                    ) : (
                      <Minus aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-attention" />
                    )}
                    <span>
                      <strong className="font-semibold">{s.title}</strong> · {a.label}
                    </span>
                  </li>
                );
              })}
            </ul>
            {conditional.length === 0 && (
              <p className="m-0 flex items-start gap-2 text-body-sm">
                <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
                Every section of this survey is asked of every customer.
              </p>
            )}
            {conditional.some((s) => s.applicability === "DEPENDS_ON_ANSWERS") && (
              <p className="m-0 flex items-start gap-2 text-small text-ink-secondary">
                <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                Some sections can only be decided from what the customer says during the call.
              </p>
            )}
            <p className="m-0 text-small text-ink-secondary">
              Use Preview in Survey Studio to read the whole conversation.
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}
