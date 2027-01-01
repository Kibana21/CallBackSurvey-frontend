import Link from "next/link";
import { UserPlus } from "lucide-react";
import { ScopeText } from "@/components/ui";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Callout, EmptyState } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page";
import { StatusPill, toneFor } from "@/components/ui/status";
import { Table, TableCard, Td, Th, Tr } from "@/components/ui/table";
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
    <>
      <PageHeader
        title="Role assignments"
        description="Who holds which role, in which scope. Assignments are revoked, never deleted."
      >
        {can(me, "access.admin") && (
          <Link className={buttonVariants()} href="/admin/access/assignments/new">
            <UserPlus aria-hidden="true" />
            Grant role
          </Link>
        )}
      </PageHeader>
      <Card>
        <form
          method="get"
          aria-label="Filter assignments"
          className="grid grid-cols-1 items-end gap-3 p-4 md:grid-cols-[2fr_1fr_1fr_auto]"
        >
          <Field id="principal_ref" label="Principal reference">
            <input
              id="principal_ref"
              name="principal_ref"
              className="control"
              defaultValue={sp.principal_ref ?? ""}
              maxLength={256}
            />
          </Field>
          <Field id="role_code" label="Role">
            <select
              id="role_code"
              name="role_code"
              className="control"
              defaultValue={sp.role_code ?? ""}
            >
              <option value="">Any</option>
              {ROLES.map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </Field>
          <Field id="status" label="Status">
            <select id="status" name="status" className="control" defaultValue={sp.status ?? ""}>
              <option value="">Any</option>
              <option>ACTIVE</option>
              <option>REVOKED</option>
              <option>EXPIRED</option>
            </select>
          </Field>
          <button type="submit" className={buttonVariants()}>
            Apply filters
          </button>
        </form>
      </Card>
      {response.status === 422 && <Callout kind="error">The filters are invalid.</Callout>}
      {!data ? (
        response.status !== 422 && (
          <Callout kind="error">Assignments are temporarily unavailable.</Callout>
        )
      ) : data.items.length === 0 ? (
        <EmptyState title="No assignments match.">Clear a filter to see more.</EmptyState>
      ) : (
        <TableCard
          label="Role assignments table"
          footer={
            <>
              <span>Newest first</span>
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
          <Table className="min-w-[900px]">
            <caption className="sr-only">Role assignments</caption>
            <thead>
              <tr>
                <Th>Principal</Th>
                <Th>Role</Th>
                <Th>Scope</Th>
                <Th>Status</Th>
                <Th>Granted</Th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((a) => (
                <Tr key={a.assignment_id}>
                  <Td>
                    <Link
                      href={`/admin/access/assignments/${a.assignment_id}`}
                      className="font-semibold no-underline hover:underline"
                    >
                      {a.principal_type}: {a.principal_ref}
                    </Link>
                  </Td>
                  <Td className="font-medium">{a.role_code}</Td>
                  <Td className="text-ink-secondary">
                    <ScopeText scope={a.scope} />
                  </Td>
                  <Td>
                    <StatusPill tone={toneFor(a.status)}>{a.status}</StatusPill>
                  </Td>
                  <Td className="whitespace-nowrap text-ink-secondary">
                    <time dateTime={a.granted_at}>
                      {new Date(a.granted_at).toISOString().slice(0, 16).replace("T", " ")} UTC
                    </time>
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
