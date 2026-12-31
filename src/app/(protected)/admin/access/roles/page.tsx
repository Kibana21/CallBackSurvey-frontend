import { PageHeader } from "@/components/ui";
import { backend } from "@/server/backend";
import { handleStatus, requireSession } from "@/server/page-data";

export default async function RolesPage() {
  const session = await requireSession();
  const api = backend(session.accessToken);
  const [roles, perms] = await Promise.all([
    api.GET("/api/v1/access/roles"),
    api.GET("/api/v1/access/permissions"),
  ]);
  handleStatus(roles.response.status);
  handleStatus(perms.response.status);
  if (!roles.data || !perms.data) throw new Error("DEPENDENCY_UNAVAILABLE");
  const grantFor = (role: string, perm: string) =>
    roles.data.roles.find((r) => r.code === role)?.grants.find((g) => g.permission === perm);
  return (
    <section>
      <PageHeader title="Roles & permissions" />
      <p>
        Read-only view of the approved role × permission × scope matrix. O = organisation, S =
        assigned scope, T = assigned task; ¹ = staging/test only.
      </p>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Permission matrix">
        <table>
          <caption className="visually-hidden">Role permission matrix</caption>
          <thead>
            <tr>
              <th scope="col">Permission</th>
              {roles.data.roles.map((r) => (
                <th scope="col" key={r.code}>
                  {r.code}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {perms.data.items.map((p) => (
              <tr key={p.code}>
                <th scope="row">
                  <code>{p.code}</code>
                </th>
                {roles.data.roles.map((r) => {
                  const g = grantFor(r.code, p.code);
                  return (
                    <td key={r.code}>
                      {g ? (
                        `${g.scope_level}${g.staging_only ? "¹" : ""}`
                      ) : (
                        <span aria-label="not granted">—</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2>Separation-of-duty rules</h2>
      <ul>
        {roles.data.sod_rules.map((s) => (
          <li key={s.id}>
            <strong>{s.id}</strong>: {s.description}
          </li>
        ))}
      </ul>
    </section>
  );
}
