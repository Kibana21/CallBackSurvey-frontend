import { EmptyState, PageHeader, ScopeText } from "@/components/ui";
import { loadMe, requireSession } from "@/server/page-data";

export default async function MyAccess() {
  const me = await loadMe(await requireSession());
  return (
    <section>
      <PageHeader title="My access" />
      <h2>Role assignments</h2>
      {me.role_assignments.length === 0 ? (
        <EmptyState>You have no role assignments.</EmptyState>
      ) : (
        <table>
          <caption className="visually-hidden">Your role assignments</caption>
          <thead>
            <tr>
              <th scope="col">Role</th>
              <th scope="col">Scope</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {me.role_assignments.map((a) => (
              <tr key={a.assignment_id}>
                <td>{a.role_code}</td>
                <td>
                  <ScopeText scope={a.scope} />
                </td>
                <td>{a.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <h2>Effective permissions</h2>
      {me.effective_permissions.length === 0 ? (
        <EmptyState>No permissions.</EmptyState>
      ) : (
        <ul>
          {me.effective_permissions.map((p) => (
            <li key={p.permission}>
              <code>{p.permission}</code> (scope level {p.scope_level})
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
