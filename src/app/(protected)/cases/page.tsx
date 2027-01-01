import Link from "next/link";
import { PlusCircle, Search } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Callout, EmptyState } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { RecheckDialog } from "@/components/recheck-dialog";
import { PageHeader } from "@/components/ui/page";
import { StatusPill, Tag, toneFor } from "@/components/ui/status";
import { Table, TableCard, Td, Th, Tr } from "@/components/ui/table";
import type { components } from "@/lib/api/schema";
import { caseStatusLabel } from "@/lib/labels";
import { can } from "@/lib/permissions";
import { backend } from "@/server/backend";
import { handleStatus, loadMe, requireSession } from "@/server/page-data";

type Status = components["schemas"]["CaseStatus"];
const STATUSES: Status[] = [
  "PENDING_ASSIGNMENT",
  "READY",
  "SCHEDULED",
  "IN_PROGRESS",
  "PENDING_EVALUATION",
  "PENDING_REVIEW",
  "IN_REVIEW",
  "CLOSED",
  "CANCELLED",
];
type Search = {
  cursor?: string;
  status?: string;
  program_code?: string;
  market_code?: string;
  source_code?: string;
  external_reference_id?: string;
};
const CODE = /^[A-Z][A-Z0-9_]{0,63}$/;
const REF = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

function utc(ts: string): string {
  return `${new Date(ts).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

export default async function CasesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const session = await requireSession();
  const me = await loadMe(session);
  const query = {
    limit: 25,
    ...(sp.cursor ? { cursor: sp.cursor } : {}),
    ...(sp.status && (STATUSES as string[]).includes(sp.status)
      ? { status: sp.status as Status }
      : {}),
    ...(sp.program_code && CODE.test(sp.program_code) ? { program_code: sp.program_code } : {}),
    ...(sp.market_code && /^[A-Z]{2}$/.test(sp.market_code) ? { market_code: sp.market_code } : {}),
    ...(sp.source_code && CODE.test(sp.source_code) ? { source_code: sp.source_code } : {}),
    ...(sp.external_reference_id && REF.test(sp.external_reference_id)
      ? { external_reference_id: sp.external_reference_id }
      : {}),
  };
  const { data, response } = await backend(session.accessToken).GET("/api/v1/callback-cases", {
    params: { query },
  });
  handleStatus(response.status);
  // Supervisors can re-check the waiting cases of a program (never automatic).
  const recheck =
    can(me, "case.reassign") && can(me, "program.read")
      ? await backend(session.accessToken).GET("/api/v1/programs", {
          params: { query: { limit: 100 } },
        })
      : null;
  const active = (
    [
      ["status", "Status"],
      ["program_code", "Program"],
      ["market_code", "Market"],
      ["source_code", "Source"],
      ["external_reference_id", "Reference"],
    ] as const
  ).filter(([k]) => k in query);
  return (
    <>
      <PageHeader
        title="Callback cases"
        description="Cases in your scope, newest first. Business context is masked here; open a case for details."
      >
        {recheck?.data && recheck.data.items.length > 0 && (
          <RecheckDialog
            programs={recheck.data.items.map((p) => ({ id: p.program_id, title: p.title }))}
          />
        )}
        {can(me, "case.create") && (
          <Link className={buttonVariants()} href="/cases/new">
            <PlusCircle aria-hidden="true" />
            New synthetic intake
          </Link>
        )}
      </PageHeader>
      <Card>
        <form
          method="get"
          aria-label="Filter cases"
          className="grid grid-cols-1 items-end gap-3 p-4 md:grid-cols-3 xl:grid-cols-[2fr_1.2fr_1.2fr_0.7fr_1.2fr_auto]"
        >
          <Field id="external_reference_id" label="Reference">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-ink-muted"
              />
              <input
                id="external_reference_id"
                name="external_reference_id"
                className="control pl-8"
                placeholder="Exact external reference"
                defaultValue={sp.external_reference_id ?? ""}
                maxLength={128}
              />
            </div>
          </Field>
          <Field id="status" label="Status">
            <select id="status" name="status" className="control" defaultValue={sp.status ?? ""}>
              <option value="">Any status</option>
              {STATUSES.map((st) => (
                <option key={st} value={st}>
                  {caseStatusLabel(st)}
                </option>
              ))}
            </select>
          </Field>
          <Field id="program_code" label="Program">
            <input
              id="program_code"
              name="program_code"
              className="control"
              defaultValue={sp.program_code ?? ""}
              maxLength={64}
            />
          </Field>
          <Field id="market_code" label="Market">
            <input
              id="market_code"
              name="market_code"
              className="control"
              defaultValue={sp.market_code ?? ""}
              maxLength={2}
            />
          </Field>
          <Field id="source_code" label="Source">
            <input
              id="source_code"
              name="source_code"
              className="control"
              defaultValue={sp.source_code ?? ""}
              maxLength={64}
            />
          </Field>
          <div className="flex gap-2">
            <Link href="/cases" className={buttonVariants({ variant: "secondary" })}>
              Clear
            </Link>
            <button type="submit" className={buttonVariants()}>
              Apply filters
            </button>
          </div>
        </form>
      </Card>
      {active.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-small text-ink-secondary">
          <span>Active filters:</span>
          {active.map(([k, label]) => (
            <Tag key={k}>
              {label}:{" "}
              {k === "status"
                ? caseStatusLabel(String(query.status))
                : String(query[k as keyof typeof query])}
            </Tag>
          ))}
        </div>
      )}
      {response.status === 422 && (
        <Callout kind="error">The filters or page link are invalid.</Callout>
      )}
      {!data ? (
        response.status !== 422 && (
          <Callout kind="error">Cases are temporarily unavailable. Try again shortly.</Callout>
        )
      ) : data.items.length === 0 ? (
        <EmptyState
          title="No cases match."
          action={
            active.length > 0 ? (
              <Link href="/cases" className="text-body-sm">
                Clear all filters
              </Link>
            ) : undefined
          }
        >
          {active.length > 0
            ? "Clear a filter or check the reference."
            : "New callback requests appear here when they are received."}
        </EmptyState>
      ) : (
        <TableCard
          label="Callback cases table"
          footer={
            <>
              <span>Showing {data.items.length} · newest first</span>
              {data.next_cursor && (
                <Link
                  className={buttonVariants({ variant: "secondary", size: "sm" })}
                  href={`?${new URLSearchParams({ ...sp, cursor: data.next_cursor } as Record<string, string>)}`}
                >
                  Next page
                </Link>
              )}
            </>
          }
        >
          <Table className="min-w-[1040px]">
            <caption className="sr-only">Callback cases</caption>
            <thead>
              <tr>
                <Th>Reference</Th>
                <Th>Program</Th>
                <Th>Source</Th>
                <Th>Market</Th>
                <Th>Status</Th>
                <Th>Assignment</Th>
                <Th>Due</Th>
                <Th>Created</Th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((c) => (
                <Tr key={c.case_id}>
                  <Td>
                    <div className="flex flex-col items-start gap-1">
                      <Link
                        href={`/cases/${c.case_id}`}
                        className="whitespace-nowrap font-mono text-small font-semibold no-underline hover:underline"
                      >
                        {c.external_reference_id}
                      </Link>
                      {c.is_synthetic && <Tag>Synthetic</Tag>}
                    </div>
                  </Td>
                  <Td className="font-mono text-small">{c.program_code}</Td>
                  <Td>{c.source_code}</Td>
                  <Td>{c.market_code}</Td>
                  <Td className="max-w-44">
                    <div className="flex flex-col items-start gap-1">
                      <StatusPill
                        tone={toneFor(c.status)}
                        className="whitespace-normal rounded-control text-left"
                      >
                        {caseStatusLabel(c.status)}
                      </StatusPill>
                      {c.cancel_requested_at && <Tag>Cancel requested</Tag>}
                    </div>
                  </Td>
                  <Td
                    className={
                      c.assignment_state === "ASSIGNED" ? "" : "font-medium text-attention"
                    }
                  >
                    {c.assignment_state === "ASSIGNED" ? "Assigned" : "Unresolved"}
                  </Td>
                  <Td className="whitespace-nowrap text-ink-muted">
                    {c.sla_due_at ? utc(c.sla_due_at) : "Not set"}
                  </Td>
                  <Td className="whitespace-nowrap text-ink-secondary">
                    <time dateTime={c.created_at}>{utc(c.created_at)}</time>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </TableCard>
      )}
    </>
  );
}
