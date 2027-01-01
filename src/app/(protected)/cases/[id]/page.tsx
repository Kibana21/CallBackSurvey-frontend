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
import { can } from "@/lib/permissions";
import { backend } from "@/server/backend";
import { handleStatus, loadMe, requireSession } from "@/server/page-data";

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
  return (
    <>
      <PageHeader
        title={`Case ${c.external_reference_id}`}
        meta={
          <>
            <StatusPill tone={toneFor(c.status)}>{c.status}</StatusPill>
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
      {c.assignment === null && (
        <Callout kind="warning" role="status">
          <strong>Assignment unresolved — this case cannot start.</strong>{" "}
          {c.assignment_reason ? `Reason: ${c.assignment_reason}.` : ""}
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
                  <DetailItem label="Basis">{c.assignment.basis}</DetailItem>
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
                    {e.to_status && `${e.from_status ? `${e.from_status} → ` : ""}${e.to_status}`}
                    {e.code && `${e.to_status ? " · " : ""}${e.code}`}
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
