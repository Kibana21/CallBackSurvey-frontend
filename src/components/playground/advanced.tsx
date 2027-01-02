import Link from "next/link";
import { AdvancedChoice } from "@/components/playground/advanced-options";
import { CodeBlock } from "@/components/ui/code-block";
import { Card, SectionLabel } from "@/components/ui/card";
import { Callout } from "@/components/ui/feedback";
import { DetailItem, DetailList } from "@/components/ui/page";
import { StatusPill, Tag } from "@/components/ui/status";
import { Table, TableCard, Td, Th, Tr } from "@/components/ui/table";
import { LinkTabs } from "@/components/ui/tabs";
import { utcMinute } from "@/lib/labels";
import { MODE_LABELS, type DeliveryMode, type Turn } from "@/lib/playground";
import { getTestContext, getTrace, getWorkflow } from "@/server/playground-data";

export type AdvancedQuery = {
  adv?: string;
  src?: string;
  mode?: string;
  fmt?: string;
  only?: string;
};
const MODES = Object.keys(MODE_LABELS) as DeliveryMode[];
const SOURCES = [
  { value: "test", label: "This test, as it is now" },
  { value: "before", label: "Whole survey · before verification" },
  { value: "verified", label: "Whole survey · preview after verification" },
  { value: "canonical", label: "Canonical workflow (internal)" },
];

/**
 * Advanced testing (existing advanced permission only; its own tab of a test, never opened
 * unless chosen). Technical views of the same test: what a model would be given, the structured
 * responses and the execution trace, one choice away from each other, so none of them is below a
 * long conversation. Every view is read from the service, which applies the same masking as
 * everywhere else and records the read. Nothing here is editable and nothing is sent to a model.
 */
export async function AdvancedArea({
  token,
  test,
  query,
}: {
  token: string;
  test: Turn;
  query: AdvancedQuery;
}) {
  const base = `/playground/tests/${test.test_id}?tab=advanced`;
  const view = ["prompt", "responses", "trace"].includes(query.adv ?? "") ? query.adv! : null;
  return (
    <Card className="flex flex-col gap-4 p-5 max-sm:p-3" aria-labelledby="adv-title">
      <div className="flex flex-col gap-1">
        <SectionLabel id="adv-title">Advanced testing</SectionLabel>
        <p className="m-0 text-body-sm text-ink-secondary">
          Technical views of this test, for people who build and check the platform. A test can be
          run and understood without them. Read only: nothing here changes the test, and nothing is
          sent to an AI model.
        </p>
      </div>
      <LinkTabs
        label="Advanced testing views"
        items={[
          { href: `${base}&adv=prompt`, label: "Generated prompt", active: view === "prompt" },
          {
            href: `${base}&adv=responses`,
            label: "Technical responses",
            active: view === "responses",
          },
          { href: `${base}&adv=trace`, label: "Execution trace", active: view === "trace" },
        ]}
      />
      {view === null && (
        <p className="m-0 text-body-sm text-ink-secondary">
          Choose a view: the generated prompt and workflow, the technical responses with their
          revisions, or the execution trace.
        </p>
      )}
      {view === "prompt" && <Prompt token={token} test={test} query={query} />}
      {(view === "responses" || view === "trace") && (
        <Technical
          token={token}
          test={test}
          view={view}
          only={query.only === "rejected"}
          base={base}
        />
      )}
    </Card>
  );
}

async function Prompt({ token, test, query }: { token: string; test: Turn; query: AdvancedQuery }) {
  const source = SOURCES.some((s) => s.value === query.src) ? query.src! : "test";
  const mode = MODES.includes(query.mode as DeliveryMode)
    ? (query.mode as DeliveryMode)
    : "STEP_BY_STEP";
  const format = query.fmt === "json" ? "json" : "prompt";
  const canonical = source === "canonical";
  const version = test.survey.survey_version_id;
  const result =
    source === "test"
      ? await getTestContext(token, test.test_id, mode, format)
      : await getWorkflow(
          token,
          version,
          canonical ? "CANONICAL" : "PROVIDER",
          mode,
          format,
          source === "verified" ? "VERIFIED" : "BEFORE_VERIFICATION",
        );
  const name = `${canonical ? "canonical-workflow" : `provider-safe-${mode.toLowerCase()}-${source}`}.${
    canonical || format === "json" ? "json" : "txt"
  }`;
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <AdvancedChoice legend="What to show" param="src" value={source} options={SOURCES} />
        {!canonical && (
          <>
            <AdvancedChoice
              legend="How the conversation would be given to a model"
              param="mode"
              value={mode}
              options={MODES.map((m) => ({ value: m, label: MODE_LABELS[m] }))}
            />
            <AdvancedChoice
              legend="Form"
              param="fmt"
              value={format}
              options={[
                { value: "prompt", label: "Readable prompt" },
                { value: "json", label: "JSON" },
              ]}
            />
          </>
        )}
      </div>
      {canonical ? (
        <Callout kind="error" role="note" title="Internal document. Not a prompt.">
          This is the platform’s own complete workflow, with its internal names and rules. It is
          never given to a model and must not be sent to one. To experiment with a model, use a
          provider-safe view above instead.
        </Callout>
      ) : source === "verified" ? (
        <Callout kind="warning" role="note" title="A preview for no particular customer.">
          This shows the whole survey as a model would see it once a customer has been verified. It
          contains no customer details and does not change this test: nothing of this test’s
          customer is released by looking at it.
        </Callout>
      ) : source === "test" ? (
        <Callout kind="info" role="note">
          Exactly what a model would be given for this test at this moment. Content after
          verification stays withheld until this test’s customer has actually been verified. Nothing
          is sent anywhere.
        </Callout>
      ) : (
        <Callout kind="info" role="note">
          The whole survey as a model would be given it at the start of any conversation, before the
          customer is verified. No customer details. Nothing is sent anywhere.
        </Callout>
      )}
      {result.data ? (
        <CodeBlock
          label={canonical ? "Canonical workflow JSON" : "Provider-safe content"}
          text={result.data.text}
          fileName={name}
          meta={
            <>
              <Tag>{canonical ? "Canonical · internal" : "Provider-safe"}</Tag>
              <span>
                {result.data.size.characters.toLocaleString("en-GB")} characters · about{" "}
                {result.data.size.approx_tokens.toLocaleString("en-GB")} tokens (an estimate:
                characters ÷ 4)
              </span>
            </>
          }
        />
      ) : (
        <Callout kind="error">
          This view could not be loaded. Reload the page, or choose another view.
        </Callout>
      )}
    </div>
  );
}

async function Technical({
  token,
  test,
  view,
  only,
  base,
}: {
  token: string;
  test: Turn;
  view: string;
  only: boolean;
  base: string;
}) {
  const { data: trace } = await getTrace(token, test.test_id);
  if (!trace)
    return <Callout kind="error">The technical record of this test could not be loaded.</Callout>;
  const events = only ? trace.events.filter((e) => e.result === "REJECTED") : trace.events;
  const text = (v: unknown) => (v === null || v === undefined ? "—" : String(v));
  type Named = { id?: string; alias?: string | null } | null | undefined;
  const state = (s: Named) => (s?.id ? `${s.id}${s.alias ? ` (${s.alias})` : ""}` : "—");
  if (view === "responses")
    return (
      <div className="flex flex-col gap-3">
        <p className="m-0 text-body-sm text-ink-secondary">
          Every recorded version of every response. A changed answer keeps its earlier version. A
          verification answer is never shown.
        </p>
        <TableCard label="Technical responses">
          <Table className="min-w-[860px]">
            <caption className="sr-only">Technical responses</caption>
            <thead>
              <tr>
                <Th>Question</Th>
                <Th>Version</Th>
                <Th>Status</Th>
                <Th>Value</Th>
                <Th>Applicability</Th>
                <Th>Reason</Th>
              </tr>
            </thead>
            <tbody>
              {trace.responses.length === 0 && (
                <Tr>
                  <Td colSpan={6} className="text-ink-secondary">
                    No response has been recorded yet.
                  </Td>
                </Tr>
              )}
              {trace.responses.map((r, i) => (
                <Tr key={i}>
                  <Td>
                    {text(r.title)}
                    <span className="block font-mono text-small text-ink-muted">
                      {text(r.question_key)} · {text(r.state_alias)}
                    </span>
                  </Td>
                  <Td>{text(r.revision_no)}</Td>
                  <Td className="font-mono text-small">{text(r.answer_status)}</Td>
                  <Td className="break-words">
                    {r.checked_privately ? "Checked privately" : JSON.stringify(r.value ?? null)}
                  </Td>
                  <Td className="font-mono text-small">
                    {text(r.applicability)}
                    {r.applicability_cause ? ` · ${text(r.applicability_cause)}` : ""}
                  </Td>
                  <Td className="font-mono text-small">{text(r.revision_reason)}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </TableCard>
      </div>
    );
  return (
    <div className="flex flex-col gap-3">
      <DetailList>
        <DetailItem label="Run status">
          <span className="font-mono text-small">
            {trace.status} · {trace.conversation_disposition} · {text(trace.end_reason)}
          </span>
        </DetailItem>
        <DetailItem label="Verification gate">
          <span className="font-mono text-small">{trace.verification_status}</span>
        </DetailItem>
        <DetailItem label="Delivery mode (requested · used)">
          <span className="font-mono text-small">
            {trace.requested_delivery_mode} · {trace.delivery_mode}
          </span>
        </DetailItem>
        <DetailItem label="Workflow fingerprint">
          <span className="break-all font-mono text-small">{trace.snapshot_hash}</span>
        </DetailItem>
      </DetailList>
      <p className="m-0 flex flex-wrap items-center gap-3 text-body-sm text-ink-secondary">
        <span>
          {events.length} of {trace.events.length} recorded events, in order, as the platform stored
          them.
        </span>
        <Link href={`${base}&adv=trace${only ? "" : "&only=rejected"}`}>
          {only ? "Show every event" : "Show only rejected actions"}
        </Link>
      </p>
      <TableCard label="Execution trace">
        <Table className="min-w-[980px]">
          <caption className="sr-only">Execution trace</caption>
          <thead>
            <tr>
              <Th>No.</Th>
              <Th>Event</Th>
              <Th>From · to</Th>
              <Th>Action</Th>
              <Th>Result</Th>
              <Th>Detail</Th>
            </tr>
          </thead>
          <tbody>
            {events.length === 0 && (
              <Tr>
                <Td colSpan={6} className="text-ink-secondary">
                  No action was rejected in this test.
                </Td>
              </Tr>
            )}
            {events.map((e) => (
              <Tr key={e.seq}>
                <Td>{e.seq}</Td>
                <Td>
                  <span className="font-mono text-small">{e.event_type}</span>
                  <span className="block text-small text-ink-muted">
                    {utcMinute(e.occurred_at)} · {text(e.actor_kind)}
                  </span>
                </Td>
                <Td className="font-mono text-small">
                  {state(e.state_from as Named)} → {state(e.state_to as Named)}
                </Td>
                <Td className="font-mono text-small">
                  {text(e.tool_name)}
                  {e.call_id ? <span className="block break-all">{text(e.call_id)}</span> : null}
                </Td>
                <Td>
                  {e.result ? (
                    <StatusPill
                      tone={
                        e.result === "ACCEPTED"
                          ? "success"
                          : e.result === "REJECTED"
                            ? "danger"
                            : "neutral"
                      }
                    >
                      {e.result === "ACCEPTED"
                        ? "Accepted"
                        : e.result === "REJECTED"
                          ? "Rejected"
                          : "Recorded"}
                    </StatusPill>
                  ) : (
                    "—"
                  )}
                  {e.result_code ? (
                    <span className="block font-mono text-small">{text(e.result_code)}</span>
                  ) : null}
                </Td>
                <Td className="break-words font-mono text-small">
                  {Object.entries((e.details as Record<string, unknown>) ?? {})
                    .map(([k, v]) => `${k}=${String(v)}`)
                    .join(" · ") || "—"}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </TableCard>
    </div>
  );
}
