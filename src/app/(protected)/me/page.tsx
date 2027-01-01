import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { StatusPill, Tag, toneFor } from "@/components/ui/status";
import { Table, TableCard, Td, Th, Tr } from "@/components/ui/table";
import { ScopeText } from "@/components/ui";
import { loadMe, requireSession } from "@/server/page-data";

export default async function MyAccess() {
  const me = await loadMe(await requireSession());
  return (
    <>
      <PageHeader
        title="My access"
        description="Your role assignments and the permissions they grant."
      />
      <section aria-labelledby="ra" className="flex flex-col gap-3">
        <h2 id="ra" className="m-0 text-heading font-semibold">
          Role assignments
        </h2>
        {me.role_assignments.length === 0 ? (
          <EmptyState title="You have no role assignments." />
        ) : (
          <TableCard label="Your role assignments table">
            <Table>
              <caption className="sr-only">Your role assignments</caption>
              <thead>
                <tr>
                  <Th>Role</Th>
                  <Th>Scope</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {me.role_assignments.map((a) => (
                  <Tr key={a.assignment_id}>
                    <Td className="font-semibold">{a.role_code}</Td>
                    <Td className="text-ink-secondary">
                      <ScopeText scope={a.scope} />
                    </Td>
                    <Td>
                      <StatusPill tone={toneFor(a.status)}>{a.status}</StatusPill>
                    </Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TableCard>
        )}
      </section>
      <Card className="flex flex-col gap-3 p-5" aria-labelledby="ep">
        <CardHeader id="ep" title="Effective permissions" />
        {me.effective_permissions.length === 0 ? (
          <EmptyState title="No permissions." />
        ) : (
          <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
            {me.effective_permissions.map((p) => (
              <li key={p.permission}>
                <Tag className="font-mono text-caption">
                  {p.permission} · {p.scope_level}
                </Tag>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
