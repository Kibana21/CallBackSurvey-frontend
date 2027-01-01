import { notFound } from "next/navigation";
import { RevokeDialog } from "@/components/revoke-dialog";
import { ScopeText } from "@/components/ui";
import { Card, CardHeader } from "@/components/ui/card";
import { DetailItem, DetailList, PageHeader } from "@/components/ui/page";
import { StatusPill, toneFor } from "@/components/ui/status";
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
    <>
      <PageHeader
        title="Role assignment"
        meta={<StatusPill tone={toneFor(data.status)}>{data.status}</StatusPill>}
        description={`${data.principal_type}: ${data.principal_ref}`}
      >
        {data.status === "ACTIVE" && can(me, "access.admin") && (
          <RevokeDialog assignmentId={data.assignment_id} rowVersion={data.row_version} />
        )}
      </PageHeader>
      <Card className="flex flex-col gap-4 p-5" aria-labelledby="ad">
        <CardHeader id="ad" title="Assignment details" />
        <DetailList>
          <DetailItem label="Principal">
            {data.principal_type}: {data.principal_ref}
          </DetailItem>
          <DetailItem label="Role">{data.role_code}</DetailItem>
          <DetailItem label="Scope">
            <ScopeText scope={data.scope} />
          </DetailItem>
          <DetailItem label="Granted">
            {data.granted_at} by {data.granted_by}
          </DetailItem>
          <DetailItem label="Expires">{data.expires_at ?? "No expiry"}</DetailItem>
          {data.revoked_at && (
            <DetailItem label="Revoked">
              {data.revoked_at} by {data.revoked_by}
            </DetailItem>
          )}
        </DetailList>
      </Card>
    </>
  );
}
