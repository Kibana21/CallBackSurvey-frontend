import { Card, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page";
import { Table, TableCard, Td, Th, Tr } from "@/components/ui/table";
import { backend } from "@/server/backend";
import { handleStatus, requireSession } from "@/server/page-data";

const LEVEL: Record<string, string> = {
  O: "Organisation",
  S: "Assigned scope",
  T: "Assigned task",
};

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
    <>
      <PageHeader
        title="Roles & permissions"
        description="Read-only view of the approved role × permission × scope matrix. O = organisation, S = assigned scope, T = assigned task; ¹ = staging/test only."
      />
      <TableCard label="Permission matrix">
        <Table>
          <caption className="sr-only">Role permission matrix</caption>
          <thead>
            <tr>
              <Th className="sticky left-0 z-10">Permission</Th>
              {roles.data.roles.map((r) => (
                <Th key={r.code} className="text-center">
                  {r.code.replaceAll("_", " ")}
                </Th>
              ))}
            </tr>
          </thead>
          <tbody>
            {perms.data.items.map((p) => (
              <Tr key={p.code}>
                <th
                  scope="row"
                  className="sticky left-0 z-10 whitespace-nowrap border-b border-line-soft bg-surface px-4 py-2.5 text-left font-mono text-[12.5px] font-medium"
                >
                  {p.code}
                </th>
                {roles.data.roles.map((r) => {
                  const g = grantFor(r.code, p.code);
                  return (
                    <Td key={r.code} className="py-2.5 text-center">
                      {g ? (
                        <span
                          title={LEVEL[g.scope_level]}
                          className="inline-flex min-w-7 justify-center rounded-md bg-brand-soft px-1.5 py-0.5 text-[12px] font-semibold text-brand-strong"
                        >
                          {g.scope_level}
                          {g.staging_only ? "¹" : ""}
                        </span>
                      ) : (
                        <span aria-label="not granted" className="text-ink-muted">
                          —
                        </span>
                      )}
                    </Td>
                  );
                })}
              </Tr>
            ))}
          </tbody>
        </Table>
      </TableCard>
      <Card className="flex flex-col gap-3 p-5" aria-labelledby="sod">
        <CardHeader id="sod" title="Separation-of-duty rules" />
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {roles.data.sod_rules.map((s) => (
            <li key={s.id} className="flex gap-3 text-[13.5px]">
              <strong className="w-20 shrink-0 font-mono text-[12.5px]">{s.id}</strong>
              <span className="text-ink-secondary">{s.description}</span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
