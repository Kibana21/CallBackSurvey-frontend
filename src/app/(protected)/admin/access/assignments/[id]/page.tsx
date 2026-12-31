import { notFound } from "next/navigation";
import { RevokeDialog } from "@/components/revoke-dialog";
import { PageHeader, ScopeText } from "@/components/ui";
import { can } from "@/lib/permissions";
import { backend } from "@/server/backend";
import { handleStatus, loadMe, requireSession } from "@/server/page-data";

export default async function AssignmentDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireSession();
  const me = await loadMe(session);
  const { data, response } = await backend(session.accessToken).GET(
    "/api/v1/access/role-assignments/{assignment_id}",
    { params: { path: { assignment_id: id } } },
  );
  handleStatus(response.status);
  if (response.status === 404 || response.status === 422) notFound();
  if (!data) throw new Error("DEPENDENCY_UNAVAILABLE");
  return (
    <section>
      <PageHeader title="Role assignment" />
      <dl className="details">
        <dt>Principal</dt>
        <dd>
          {data.principal_type}: {data.principal_ref}
        </dd>
        <dt>Role</dt>
        <dd>{data.role_code}</dd>
        <dt>Scope</dt>
        <dd>
          <ScopeText scope={data.scope} />
        </dd>
        <dt>Status</dt>
        <dd>{data.status}</dd>
        <dt>Granted</dt>
        <dd>
          {data.granted_at} by {data.granted_by}
        </dd>
        <dt>Expires</dt>
        <dd>{data.expires_at ?? "No expiry"}</dd>
        {data.revoked_at && (
          <>
            <dt>Revoked</dt>
            <dd>
              {data.revoked_at} by {data.revoked_by}
            </dd>
          </>
        )}
      </dl>
      {data.status === "ACTIVE" && can(me, "access.admin") && (
        <RevokeDialog assignmentId={data.assignment_id} rowVersion={data.row_version} />
      )}
    </section>
  );
}
