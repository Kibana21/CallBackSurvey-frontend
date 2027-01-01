import Link from "next/link";
import { notFound } from "next/navigation";
import { CancelDialog } from "@/components/cancel-dialog";
import { ContextFields } from "@/components/context-fields";
import { Eye } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Callout, EmptyState } from "@/components/ui/feedback";
import { DetailItem, DetailList, PageHeader } from "@/components/ui/page";
import { StatusPill, Tag, toneFor } from "@/components/ui/status";
import { LinkTabs } from "@/components/ui/tabs";
import type { components } from "@/lib/api/schema";
import {
  ASSIGNMENT_BASIS_LABELS,
  assignmentBasisLabel,
  caseStatusLabel,
  type Availability,
  PENDING_REASON_LABELS,
  pendingReasonLabel,
} from "@/lib/labels";
import { WhyThisSurvey, type Decision } from "@/components/why-this-survey";
import { calculatedFields, customerFields } from "@/lib/conditions";
import { can } from "@/lib/permissions";
import { backend, backendJson } from "@/server/backend";
import { handleStatus, loadMe, requireSession } from "@/server/page-data";
import { peopleNames } from "@/server/people";
import { loadProgramVersion, loadPrograms } from "@/server/studio-data";

type Detail = components["schemas"]["CaseDetail"];
const CANCELLABLE = new Set(["PENDING_ASSIGNMENT", "READY", "IN_PROGRESS"]);

function utc(ts: string | null | undefined): string {
  return ts ? `${new Date(ts).toISOString().slice(0, 19).replace("T", " ")} UTC` : "Not set";
}

export default async function CaseDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string; replayed?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const tab = sp.tab === "timeline" ? "timeline" : "summary";
  const session = await requireSession();
  const me = await loadMe(session);
  const api = backend(session.accessToken);
  const { data, response } = await api.GET("/api/v1/callback-cases/{case_id}", {
    params: { path: { case_id: id } },
  });
  handleStatus(response.status);
  if (response.status === 404 || response.status === 422) notFound();
  if (!data || !("context_summary" in data)) throw new Error("DEPENDENCY_UNAVAILABLE");
  const c: Detail = data;
  const timeline =
    tab === "timeline"
      ? await api.GET("/api/v1/callback-cases/{case_id}/timeline", {
          params: { path: { case_id: id }, query: { limit: 100 } },
        })
      : null;
  const canCancel = can(me, "case.cancel") && CANCELLABLE.has(c.status) && c.cancellation === null;
  // Why this survey: the stored decisions (summaries only; no customer value) and, where the
  // viewer may read programs, the field names that make the explanation readable.
  type DecisionPage = {
    items: Decision[];
    pinned_survey_version_status: Availability | null;
    has_attempt: boolean;
    selectable_surveys: { survey_code: string; title: string | null; selectable: boolean }[];
  };
  const [decisions, programVersion, programs] =
    tab === "summary"
      ? await Promise.all([
          backendJson<DecisionPage>(
            session.accessToken,
            "GET",
            `/api/v1/callback-cases/${c.case_id}/assignment-decisions?limit=25`,
          ),
          can(me, "program.read")
            ? loadProgramVersion(session.accessToken, c.program_version_id)
            : Promise.resolve(null),
          can(me, "program.read") ? loadPrograms(session.accessToken) : Promise.resolve([]),
        ])
      : [null, null, []];
  const why = decisions?.status === 200 ? decisions.data : null;
  const pinned = why?.pinned_survey_version_status ?? null;
  const programTitle =
    programs.find((x) => x.code === c.program_code)?.title ??
    `${c.program_code} · ${c.market_code}`;
  return (
    <>
      <PageHeader
        title={`Case ${c.external_reference_id}`}
        meta={
          <>
            <StatusPill tone={toneFor(c.status)}>{caseStatusLabel(c.status)}</StatusPill>
            {c.is_synthetic && <Tag>Synthetic</Tag>}
          </>
        }
        description={`${c.program_code} · ${c.market_code} · from ${c.source_code} · created ${utc(c.created_at)}`}
      >
        {can(me, "case.read_context") && (
          <Link
            className={buttonVariants({ variant: "secondary" })}
            href={`/cases/${c.case_id}/context`}
          >
            <Eye aria-hidden="true" />
            Show full context
          </Link>
        )}
        {canCancel && <CancelDialog caseId={c.case_id} rowVersion={c.row_version} />}
      </PageHeader>
      {sp.replayed && (
        <Callout kind="info">
          This reference was already submitted with identical content; the existing case is shown.
        </Callout>
      )}
      {pinned && pinned !== "AVAILABLE" && (
        <Callout kind="warning" role="status">
          <strong>
            {pinned === "ON_HOLD"
              ? "The survey version this case uses is on hold. No call can start for this case."
              : "The survey version this case uses was withdrawn. No call can start for this case."}
          </strong>{" "}
          {why?.has_attempt
            ? pinned === "ON_HOLD"
              ? "A call attempt exists, so the survey cannot be changed: wait for the hold to be released, or cancel the case and submit the request again."
              : "A call attempt exists, so the survey cannot be changed: cancel the case and submit the request again."
            : pinned === "ON_HOLD"
              ? "A supervisor can reassign it to another survey, or wait for the hold to be released."
              : "A supervisor can reassign it to another survey."}
        </Callout>
      )}
      {c.assignment === null && (
        <Callout kind="warning" role="status">
          <strong>Waiting for survey assignment — this case cannot start.</strong>{" "}
          {c.assignment_reason ? `${pendingReasonLabel(c.assignment_reason)}.` : ""}
        </Callout>
      )}
      <LinkTabs
        label="Case sections"
        items={[
          { href: `/cases/${c.case_id}`, label: "Summary", active: tab === "summary" },
          {
            href: `/cases/${c.case_id}?tab=timeline`,
            label: "Timeline",
            active: tab === "timeline",
          },
        ]}
      />
      {tab === "summary" ? (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-5">
            <Card className="flex flex-col gap-4 p-5" aria-labelledby="ov">
              <CardHeader id="ov" title="Case overview" />
              <DetailList>
                <DetailItem label="Source">{c.source_code}</DetailItem>
                <DetailItem label="Program">
                  {c.program_code} · {c.market_code}
                </DetailItem>
                <DetailItem label="Live attempt">{c.has_live_attempt ? "Yes" : "No"}</DetailItem>
                <DetailItem label="Cancellation">
                  {c.cancellation
                    ? `${c.cancellation.state} · ${c.cancellation.reason_code} · ${utc(c.cancellation.requested_at)}`
                    : "None"}
                </DetailItem>
                <DetailItem label="SLA due">{utc(c.sla_due_at)}</DetailItem>
                <DetailItem label="Outcome">{c.effective_outcome ?? "Not determined"}</DetailItem>
                <DetailItem label="Created">{utc(c.created_at)}</DetailItem>
                <DetailItem label="Version">{c.row_version}</DetailItem>
                <DetailItem label="Synthetic">{c.is_synthetic ? "Yes" : "No"}</DetailItem>
              </DetailList>
            </Card>
            <Card className="flex flex-col gap-4 pb-3 pt-5" aria-labelledby="bc">
              <CardHeader
                id="bc"
                className="px-5"
                title="Business context"
                actions={
                  <span className="text-caption text-ink-muted">
                    Protected values need explicit permission
                  </span>
                }
              />
              <ContextFields
                fields={c.context_summary.fields}
                caption="Business context (masked; protected values require explicit permission)"
              />
            </Card>
          </div>
          <div className="flex min-w-0 flex-col gap-5">
            <Card className="flex flex-col gap-3 p-5" aria-labelledby="as">
              <CardHeader id="as" title="Survey assignment" />
              {c.assignment ? (
                <dl className="m-0 grid grid-cols-2 gap-3">
                  <DetailItem label="Survey">{c.assignment.survey_code}</DetailItem>
                  <DetailItem label="Why this survey">
                    {assignmentBasisLabel(c.assignment.basis)}
                  </DetailItem>
                  <DetailItem label="Effective">{utc(c.assignment.effective_at)}</DetailItem>
                  <DetailItem label="Configuration">
                    <span className="font-mono text-caption">
                      {c.assignment.configuration_hash.slice(0, 12)}…
                    </span>
                  </DetailItem>
                </dl>
              ) : (
                <p className="m-0 text-body-sm text-ink-secondary">No survey is assigned.</p>
              )}
            </Card>
            {why ? (
              <WhyThisSurvey
                caseId={c.case_id}
                rowVersion={c.row_version}
                status={c.status}
                programTitle={programTitle}
                assignmentId={c.assignment?.assignment_id ?? null}
                decisions={why.items}
                hasAttempt={why.has_attempt}
                selectable={why.selectable_surveys}
                fields={
                  programVersion
                    ? [
                        ...customerFields(programVersion.input_schema),
                        ...calculatedFields(programVersion.program_document),
                      ]
                    : []
                }
                names={peopleNames(why.items.map((d) => d.actor_ref))}
                myPrincipalId={me.principal_id}
                canReassign={can(me, "case.reassign")}
                canSeeDetail={can(me, "case.read_context")}
              />
            ) : (
              <Callout kind="error">
                The explanation of the survey assignment is temporarily unavailable.
              </Callout>
            )}
          </div>
        </div>
      ) : !timeline?.data ? (
        <Callout kind="error">The timeline is temporarily unavailable.</Callout>
      ) : timeline.data.items.length === 0 ? (
        <EmptyState title="No events recorded." />
      ) : (
        <Card className="p-5">
          <ol className="relative m-0 flex list-none flex-col gap-0 p-0" aria-label="Case timeline">
            {timeline.data.items.map((e, i, all) => (
              <li key={e.event_id} className="relative flex gap-3.5 pb-5 last:pb-0">
                {i < all.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="absolute left-[5px] top-4 h-full w-px bg-line"
                  />
                )}
                <span
                  aria-hidden="true"
                  className="relative mt-1.5 size-[11px] shrink-0 rounded-full bg-brand ring-4 ring-brand-soft"
                />
                <div className="flex min-w-0 flex-col gap-0.5">
                  <strong className="font-mono text-caption font-semibold">{e.event_type}</strong>
                  <span className="text-body-sm">
                    {e.to_status &&
                      `${e.from_status ? `${caseStatusLabel(e.from_status)} → ` : ""}${caseStatusLabel(e.to_status)}`}
                    {e.code &&
                      `${e.to_status ? " · " : ""}${PENDING_REASON_LABELS[e.code] ?? ASSIGNMENT_BASIS_LABELS[e.code] ?? e.code}`}
                  </span>
                  <span className="text-caption text-ink-muted">
                    {e.actor_type} · {utc(e.occurred_at)}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </Card>
      )}
    </>
  );
}
