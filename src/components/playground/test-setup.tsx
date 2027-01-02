"use client";

import { Play } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, useTransition } from "react";
import { bffPost, useCsrf } from "@/components/csrf";
import { CustomerForm } from "@/components/customer-form";
import { Button } from "@/components/ui/button";
import { SectionLabel } from "@/components/ui/card";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { DisclosureGroup } from "@/components/ui/disclosure-group";
import { Callout } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { DetailItem, DetailList } from "@/components/ui/page";
import { StatusPill, Tag } from "@/components/ui/status";
import { Step, Steps } from "@/components/ui/steps";
import { TestOnlyTag } from "@/components/version-status";
import { customerFields } from "@/lib/conditions";
import { setAt, type Doc } from "@/lib/customer";
import {
  availabilityStatus,
  MODE_LABELS,
  operationalNotice,
  presentValue,
  testProblem,
  type DeliveryMode,
  type TestCustomers,
} from "@/lib/playground";
import { sampleCustomer } from "@/lib/studio";

const MANUAL = "__enter";
/** `group` is the survey's status in words (Published, Awaiting approval, Draft). */
export type SurveyOption = { versionId: string; label: string; group: string };

/**
 * A synthetic customer to start typing from: the program's sample values for what it requires,
 * and every optional detail left "not provided". A detail that is missing is never started as
 * No or as zero.
 */
function startingCustomer(schema: unknown): Doc {
  return customerFields(schema)
    .filter((f) => f.optional && f.kind !== "array" && f.kind !== "object_array")
    .reduce((doc, f) => setAt(doc, f.fact, undefined), sampleCustomer(schema));
}

/**
 * Start a test in three actions: the survey, the synthetic customer, Start. Everything
 * technical is chosen by the platform. The service validates the customer and runs the
 * conversation; this form only collects the two choices.
 */
export function TestSetup({
  surveys,
  versionId,
  customers,
  problem,
  programSchema,
  canStart,
  canSeeFlow,
  canAdvanced,
}: {
  surveys: SurveyOption[];
  versionId: string | null;
  customers: TestCustomers | null;
  /** Why the chosen survey cannot be tested, when it cannot. */
  problem: string | null;
  /** The customer fields of the program the survey runs with (for details entered by hand). */
  programSchema: unknown;
  canStart: boolean;
  canSeeFlow: boolean;
  canAdvanced: boolean;
}) {
  const csrf = useCsrf();
  const router = useRouter();
  const [loading, startLoading] = useTransition();
  const items = customers?.items ?? [];
  const [choice, setChoice] = useState<string>(items[0]?.saved_example_id ?? MANUAL);
  const [entered, setEntered] = useState<Doc>(() => startingCustomer(programSchema));
  const [mode, setMode] = useState<DeliveryMode>("STEP_BY_STEP");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One request id per attempt to start: a double click can never create two tests.
  const requestId = useRef<string | null>(null);
  const sending = useRef(false);
  const fields = useMemo(() => customerFields(programSchema), [programSchema]);
  const saved = items.find((i) => i.saved_example_id === choice);
  const notice = customers ? operationalNotice(customers.survey.operational_use) : null;
  const availability = customers ? availabilityStatus(customers.survey.operational_use) : null;
  const groups = [...new Set(surveys.map((s) => s.group))];
  const ready = !!customers && canStart && !loading;

  async function start() {
    if (!versionId || !customers || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    requestId.current ??= crypto.randomUUID();
    const { status, data } = await bffPost("/bff/conversation-tests", csrf, {
      survey_version_id: versionId,
      program_version_id: customers.program.program_version_id,
      client_request_id: requestId.current,
      customer: saved ? { saved_example_id: saved.saved_example_id } : { variables: entered },
      ...(canAdvanced && mode !== "STEP_BY_STEP" ? { advanced: { delivery_mode: mode } } : {}),
    }).catch(() => ({ status: 0, data: {} as Record<string, unknown> }));
    if ((status === 201 || status === 200) && typeof data.test_id === "string") {
      router.push(`/playground/tests/${data.test_id}`);
      return;
    }
    sending.current = false;
    setBusy(false);
    if (status === 0) {
      // The request id is kept: if the test was in fact created, trying again opens that
      // same test instead of starting a second one.
      setError(
        "The connection dropped, so we could not confirm whether the test started. Try again: the same test is never started twice.",
      );
      return;
    }
    requestId.current = null;
    setError(testProblem(data.code as string | undefined));
  }

  return (
    <div className="flex flex-col gap-5">
      <Callout kind="warning" role="note" title="Synthetic data only.">
        Do not enter real customer details. A test calls no one, changes no case, books no callback
        and uses no telephone line. You play the customer; fixed rules check each reply, and no AI
        model takes part.
      </Callout>
      <Steps>
        <Step number={1} title="Choose the survey" done={!!customers}>
          <Field
            id="pg-survey"
            label="Survey"
            hint="Published surveys can be tested. A draft, or a survey awaiting approval, can be tested once it has nothing left to fix."
          >
            <select
              id="pg-survey"
              className="control"
              value={versionId ?? ""}
              disabled={loading || busy}
              onChange={(e) =>
                startLoading(() => router.push(`/playground?version=${e.target.value}`))
              }
            >
              {!versionId && <option value="">Choose a survey…</option>}
              {groups.map((group) => (
                <optgroup key={group} label={group}>
                  {surveys
                    .filter((s) => s.group === group)
                    .map((s) => (
                      <option key={s.versionId} value={s.versionId}>
                        {s.label}
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          </Field>
          {loading && (
            <p role="status" className="m-0 text-body-sm text-ink-secondary">
              Loading the survey…
            </p>
          )}
          {customers && !loading && (
            <p
              className="m-0 flex flex-wrap items-center gap-1.5 text-small text-ink-secondary"
              data-testid="chosen-survey"
            >
              <Tag>{customers.survey.status_label}</Tag>
              <Tag>Version {customers.survey.version_no}</Tag>
              {customers.survey.test_only && <TestOnlyTag />}
              {availability && (
                <StatusPill tone={availability.tone} className="whitespace-normal">
                  {availability.label}
                </StatusPill>
              )}
              <span>Runs with the program “{customers.program.title}”.</span>
            </p>
          )}
          {problem && !loading && (
            <Callout kind="error">
              {problem}{" "}
              {customers === null && versionId && canSeeFlow && (
                <Link href="/studio" className="font-semibold underline">
                  Open Survey Studio
                </Link>
              )}
            </Callout>
          )}
          {notice && !loading && (
            <Callout kind="error" role="note" title="Not for calls to customers.">
              {notice}
            </Callout>
          )}
          {customers && canSeeFlow && !loading && (
            <p className="m-0 text-body-sm">
              <Link href={`/playground/flow/${versionId}`}>
                See the whole conversation flow of this survey
              </Link>
            </p>
          )}
        </Step>
        {canStart && (
          <Step number={2} title="Choose the synthetic customer" done={ready}>
            {!ready ? (
              <p className="m-0 text-body-sm text-ink-muted">
                {loading
                  ? "Loading…"
                  : problem
                    ? "This survey cannot be tested yet."
                    : "Choose a survey first."}
              </p>
            ) : (
              <>
                <Field
                  id="pg-customer"
                  label="Synthetic customer"
                  hint={
                    items.length > 0
                      ? "Saved examples are the quickest way. They come from Survey selection. You can also enter the details yourself."
                      : "No saved example fits this survey yet. Enter the details of a synthetic customer."
                  }
                >
                  <select
                    id="pg-customer"
                    className="control"
                    value={choice}
                    disabled={busy}
                    onChange={(e) => setChoice(e.target.value)}
                  >
                    {items.length > 0 && (
                      <optgroup label="Saved examples">
                        {items.map((i) => (
                          <option key={i.saved_example_id} value={i.saved_example_id}>
                            {i.label}
                            {i.selects_this_survey ? " (gets this survey)" : ""}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label="Another customer">
                      <option value={MANUAL}>Enter customer details…</option>
                    </optgroup>
                  </select>
                </Field>
                <div className="flex flex-col gap-3 rounded-inner border border-line bg-surface-muted p-4">
                  <SectionLabel as="h4">
                    {saved ? "This customer" : "Customer details for this test"}
                  </SectionLabel>
                  {saved ? (
                    saved.preview.length > 0 ? (
                      <>
                        <DetailList>
                          {saved.preview.map((p) => (
                            <DetailItem key={p.label} label={p.label}>
                              {presentValue(p.kind, p.value)}
                            </DetailItem>
                          ))}
                        </DetailList>
                        <p className="m-0 text-small text-ink-muted">
                          A detail that is not listed was not provided for this customer. Personal
                          details and anything used to verify the customer are never shown here.
                        </p>
                      </>
                    ) : (
                      <p className="m-0 text-body-sm text-ink-secondary">
                        This example has no details that can be shown here.
                      </p>
                    )
                  ) : fields.length > 0 ? (
                    <>
                      <p className="m-0 text-small text-ink-secondary">
                        Optional details start as “(not provided)”. Leave one that way to see what
                        the conversation does when the information is missing.
                      </p>
                      <CustomerForm
                        fields={fields}
                        value={entered}
                        onChange={setEntered}
                        idPrefix="pg-c"
                        wide
                      />
                    </>
                  ) : (
                    <p className="m-0 text-body-sm text-ink-secondary">
                      The customer fields of this program cannot be shown to you, so details cannot
                      be entered by hand. Choose a saved example instead.
                    </p>
                  )}
                </div>
              </>
            )}
          </Step>
        )}
        {canStart && (
          <Step number={3} title="Start the conversation">
            {canAdvanced && ready && (
              <DisclosureGroup
                title="Advanced testing options"
                summary="How the conversation is given to a model. The platform default is used unless you change it"
              >
                <div className="flex flex-col gap-2">
                  <ChoiceGroup
                    legend="How the conversation would be given to a model"
                    name="pg-mode"
                    value={mode}
                    options={(Object.keys(MODE_LABELS) as DeliveryMode[]).map((m) => ({
                      value: m,
                      label: MODE_LABELS[m],
                    }))}
                    onChange={setMode}
                    disabled={busy}
                  />
                  <p className="m-0 text-small text-ink-muted">
                    This changes only what a model would be told. The questions, rules and results
                    of the test are the same in every choice, and no model is contacted.
                  </p>
                </div>
              </DisclosureGroup>
            )}
            {error && <Callout kind="error">{error}</Callout>}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" size="lg" onClick={start} disabled={busy || !ready}>
                <Play aria-hidden="true" />
                {busy ? "Starting…" : "Start conversation"}
              </Button>
              <span className="text-small text-ink-muted">
                {ready
                  ? "Nothing else to set up."
                  : problem
                    ? "This survey cannot be tested yet."
                    : "Choose a survey first."}
              </span>
            </div>
          </Step>
        )}
      </Steps>
    </div>
  );
}
