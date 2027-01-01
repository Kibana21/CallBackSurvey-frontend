import { Search } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Callout, EmptyState } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page";
import { StatusPill, type Tone } from "@/components/ui/status";
import { Table, TableCard, Td, Th, Tr } from "@/components/ui/table";
import { cn } from "@/lib/cn";
import { backend } from "@/server/backend";
import { handleStatus, requireSession } from "@/server/page-data";

type Search = {
  cursor?: string;
  action?: string;
  outcome?: string;
  correlation_id?: string;
  occurred_from?: string;
  occurred_to?: string;
};
const OUTCOME: Record<string, Tone> = {
  SUCCEEDED: "success",
  DENIED: "danger",
  FAILED: "attention",
};

export default async function AuditPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const session = await requireSession();
  const query: Record<string, string | number> = { limit: 25 };
  for (const k of ["cursor", "action", "outcome", "correlation_id"] as const)
    if (sp[k]) query[k] = sp[k]!;
  let invalidDate = false;
  for (const k of ["occurred_from", "occurred_to"] as const) {
    if (!sp[k]) continue;
    const d = new Date(sp[k]!);
    if (Number.isNaN(d.getTime())) invalidDate = true;
    else query[k] = d.toISOString();
  }
  // Invalid client-side input is reported as a validation state, never a runtime error.
  const result = invalidDate
    ? null
    : await backend(session.accessToken).GET("/api/v1/audit-events", {
        params: { query: query as never },
      });
  if (result) handleStatus(result.response.status);
  const data = result?.data;
  const response = result?.response ?? { status: 422 };
  return (
    <>
      <PageHeader
        title="Audit search"
        description="Search the append-only, hash-chained audit log."
      />
      <Callout kind="info">Audit searches are themselves audited.</Callout>
      <Card>
        <form
          method="get"
          aria-label="Filter audit events"
          className="grid grid-cols-1 items-end gap-3 p-4 md:grid-cols-3 xl:grid-cols-6"
        >
          <Field id="action" label="Action">
            <input
              id="action"
              name="action"
              className="control"
              defaultValue={sp.action ?? ""}
              placeholder="e.g. access.denied"
            />
          </Field>
          <Field id="outcome" label="Outcome">
            <select id="outcome" name="outcome" className="control" defaultValue={sp.outcome ?? ""}>
              <option value="">Any</option>
              <option>SUCCEEDED</option>
              <option>DENIED</option>
              <option>FAILED</option>
            </select>
          </Field>
          <Field id="correlation_id" label="Correlation ID">
            <input
              id="correlation_id"
              name="correlation_id"
              className="control"
              defaultValue={sp.correlation_id ?? ""}
            />
          </Field>
          <Field id="occurred_from" label="From">
            <input
              id="occurred_from"
              type="datetime-local"
              name="occurred_from"
              className="control"
              defaultValue={sp.occurred_from ?? ""}
            />
          </Field>
          <Field id="occurred_to" label="To">
            <input
              id="occurred_to"
              type="datetime-local"
              name="occurred_to"
              className="control"
              defaultValue={sp.occurred_to ?? ""}
            />
          </Field>
          <button type="submit" className={cn(buttonVariants(), "w-full xl:w-auto")}>
            <Search aria-hidden="true" />
            Search
          </button>
        </form>
      </Card>
      {response.status === 503 && (
        <Callout kind="error">
          Audit search is unavailable because the search could not be audited. No results are shown.
        </Callout>
      )}
      {response.status === 422 && <Callout kind="error">The filters are invalid.</Callout>}
      {data &&
        (data.items.length === 0 ? (
          <EmptyState title="No audit events match.">
            Adjust the filters and search again.
          </EmptyState>
        ) : (
          <TableCard
            label="Audit events table"
            footer={
              <>
                <span>Newest first</span>
                {data.next_cursor && (
                  <Link
                    className={buttonVariants({ variant: "secondary", size: "sm" })}
                    href={`?${new URLSearchParams({ ...sp, cursor: data.next_cursor } as Record<string, string>)}`}
                  >
                    Older events
                  </Link>
                )}
              </>
            }
          >
            <Table className="min-w-[960px]">
              <caption className="sr-only">Audit events</caption>
              <thead>
                <tr>
                  <Th>Sequence</Th>
                  <Th>Occurred (UTC)</Th>
                  <Th>Action</Th>
                  <Th>Outcome</Th>
                  <Th>Actor</Th>
                  <Th>Correlation</Th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((e) => (
                  <Tr key={e.audit_event_id}>
                    <Td className="font-mono text-[12.5px]">{e.sequence}</Td>
                    <Td className="whitespace-nowrap text-ink-secondary">
                      <time dateTime={e.occurred_at}>
                        {e.occurred_at.slice(0, 19).replace("T", " ")}
                      </time>
                    </Td>
                    <Td className="font-mono text-[12.5px] font-medium">{e.action}</Td>
                    <Td>
                      <StatusPill tone={OUTCOME[e.outcome] ?? "neutral"}>{e.outcome}</StatusPill>
                    </Td>
                    <Td className="text-ink-secondary">
                      {e.actor_type}
                      {e.actor_ref ? ` ${e.actor_ref}` : ""}
                    </Td>
                    <Td className="font-mono text-[12px] text-ink-muted">{e.correlation_id}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TableCard>
        ))}
    </>
  );
}
