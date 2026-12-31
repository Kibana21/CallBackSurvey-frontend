import Link from "next/link";
import { EmptyState, PageHeader, StatusMessage } from "@/components/ui";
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
    <section>
      <PageHeader title="Audit search" />
      <StatusMessage kind="info">Audit searches are themselves audited.</StatusMessage>
      <form method="get" className="filters" aria-label="Filter audit events">
        <label>
          Action{" "}
          <input name="action" defaultValue={sp.action ?? ""} placeholder="e.g. access.denied" />
        </label>
        <label>
          Outcome
          <select name="outcome" defaultValue={sp.outcome ?? ""}>
            <option value="">Any</option>
            <option>SUCCEEDED</option>
            <option>DENIED</option>
            <option>FAILED</option>
          </select>
        </label>
        <label>
          Correlation ID <input name="correlation_id" defaultValue={sp.correlation_id ?? ""} />
        </label>
        <label>
          From{" "}
          <input type="datetime-local" name="occurred_from" defaultValue={sp.occurred_from ?? ""} />
        </label>
        <label>
          To <input type="datetime-local" name="occurred_to" defaultValue={sp.occurred_to ?? ""} />
        </label>
        <button type="submit">Search</button>
      </form>
      {response.status === 503 && (
        <StatusMessage kind="error">
          Audit search is unavailable because the search could not be audited. No results are shown.
        </StatusMessage>
      )}
      {response.status === 422 && (
        <StatusMessage kind="error">The filters are invalid.</StatusMessage>
      )}
      {data &&
        (data.items.length === 0 ? (
          <EmptyState>No audit events match.</EmptyState>
        ) : (
          <table>
            <caption className="visually-hidden">Audit events</caption>
            <thead>
              <tr>
                <th scope="col">Sequence</th>
                <th scope="col">Occurred (UTC)</th>
                <th scope="col">Action</th>
                <th scope="col">Outcome</th>
                <th scope="col">Actor</th>
                <th scope="col">Correlation</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((e) => (
                <tr key={e.audit_event_id}>
                  <td>{e.sequence}</td>
                  <td>
                    <time dateTime={e.occurred_at}>
                      {e.occurred_at.slice(0, 19).replace("T", " ")}
                    </time>
                  </td>
                  <td>
                    <code>{e.action}</code>
                  </td>
                  <td>{e.outcome}</td>
                  <td>
                    {e.actor_type}
                    {e.actor_ref ? ` ${e.actor_ref}` : ""}
                  </td>
                  <td>{e.correlation_id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      {data?.next_cursor && (
        <nav aria-label="Pagination">
          <Link
            href={`?${new URLSearchParams({ ...sp, cursor: data.next_cursor } as Record<string, string>)}`}
          >
            Older events
          </Link>
        </nav>
      )}
    </section>
  );
}
