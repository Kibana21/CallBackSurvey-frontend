import Link from "next/link";
import { EmptyState, PageHeader, ScopeText } from "@/components/ui";
import { ROLES } from "@/lib/roles";
import { can } from "@/lib/permissions";
import { backend } from "@/server/backend";
import { handleStatus, loadMe, requireSession } from "@/server/page-data";

type Search = { cursor?: string; principal_ref?: string; role_code?: string; status?: string };

export default async function AssignmentsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const session = await requireSession();
  const me = await loadMe(session);
  const query = {
    limit: 25,
    ...(sp.cursor ? { cursor: sp.cursor } : {}),
    ...(sp.principal_ref ? { principal_ref: sp.principal_ref } : {}),
    ...(sp.role_code && (ROLES as readonly string[]).includes(sp.role_code)
      ? { role_code: sp.role_code as (typeof ROLES)[number] }
      : {}),
    ...(sp.status ? { status: sp.status as "ACTIVE" | "REVOKED" | "EXPIRED" } : {}),
  };
  const { data, response } = await backend(session.accessToken).GET(
    "/api/v1/access/role-assignments",
    { params: { query } },
  );
  handleStatus(response.status);
  return (
    <section>
      <PageHeader title="Role assignments">
        {can(me, "access.admin") && (
          <Link className="button" href="/admin/access/assignments/new">
            Grant role
          </Link>
        )}
      </PageHeader>
      <form method="get" className="filters" aria-label="Filter assignments">
        <label>
          Principal reference{" "}
          <input name="principal_ref" defaultValue={sp.principal_ref ?? ""} maxLength={256} />
        </label>
        <label>
          Role
          <select name="role_code" defaultValue={sp.role_code ?? ""}>
            <option value="">Any</option>
            {ROLES.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select name="status" defaultValue={sp.status ?? ""}>
            <option value="">Any</option>
            <option>ACTIVE</option>
            <option>REVOKED</option>
            <option>EXPIRED</option>
          </select>
        </label>
        <button type="submit">Apply filters</button>
      </form>
      {response.status === 422 && <p role="alert">The filters are invalid.</p>}
      {!data ? (
        <p role="alert">Assignments are temporarily unavailable.</p>
      ) : data.items.length === 0 ? (
        <EmptyState>No assignments match.</EmptyState>
      ) : (
        <table>
          <caption className="visually-hidden">Role assignments</caption>
          <thead>
            <tr>
              <th scope="col">Principal</th>
              <th scope="col">Role</th>
              <th scope="col">Scope</th>
              <th scope="col">Status</th>
              <th scope="col">Granted</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((a) => (
              <tr key={a.assignment_id}>
                <td>
                  <Link href={`/admin/access/assignments/${a.assignment_id}`}>
                    {a.principal_type}: {a.principal_ref}
                  </Link>
                </td>
                <td>{a.role_code}</td>
                <td>
                  <ScopeText scope={a.scope} />
                </td>
                <td>{a.status}</td>
                <td>
                  <time dateTime={a.granted_at}>
                    {new Date(a.granted_at).toISOString().slice(0, 16).replace("T", " ")} UTC
                  </time>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {data?.next_cursor && (
        <nav aria-label="Pagination">
          <Link
            href={`?${new URLSearchParams({ ...sp, cursor: data.next_cursor } as Record<string, string>)}`}
          >
            Next page
          </Link>
        </nav>
      )}
    </section>
  );
}
