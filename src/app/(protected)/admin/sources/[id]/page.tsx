import { notFound } from "next/navigation";
import { SourceGrantsForm, SourceStatusForm } from "@/components/source-forms";
import { Card, CardHeader } from "@/components/ui/card";
import { DetailItem, DetailList, PageHeader } from "@/components/ui/page";
import { StatusPill, Tag } from "@/components/ui/status";
import { can } from "@/lib/permissions";
import { backend } from "@/server/backend";
import { handleStatus, loadMe, requireSession } from "@/server/page-data";

export default async function SourceDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireSession();
  const me = await loadMe(session);
  const { data, response } = await backend(session.accessToken).GET("/api/v1/sources/{source_id}", {
    params: { path: { source_id: id } },
  });
  handleStatus(response.status);
  if (response.status === 404 || response.status === 422) notFound();
  if (!data) throw new Error("DEPENDENCY_UNAVAILABLE");
  return (
    <>
      <PageHeader
        title={`Source ${data.source_code}`}
        meta={
          <>
            <StatusPill tone={data.active ? "success" : "danger"}>
              {data.active ? "Active" : "Disabled"}
            </StatusPill>
            {data.is_synthetic && <Tag>Synthetic</Tag>}
          </>
        }
        description={`${data.source_type === "API" ? "API source (machine credential)" : "Manual source (staff intake)"} · version ${data.row_version}`}
      />
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card className="flex flex-col gap-4 p-5" aria-labelledby="sd">
          <CardHeader id="sd" title="Source details" />
          <DetailList>
            <DetailItem label="Type">{data.source_type}</DetailItem>
            <DetailItem label="Synthetic">{data.is_synthetic ? "Yes" : "No"}</DetailItem>
            <DetailItem label="Version">{data.row_version}</DetailItem>
            <DetailItem label="Machine client">
              {data.identity_binding ? (
                <span className="font-mono text-[12.5px]">{data.identity_binding.client_id}</span>
              ) : (
                "None (manual source)"
              )}
            </DetailItem>
            <DetailItem label="Issuer">
              {data.identity_binding ? (
                <span className="font-mono text-[12.5px]">{data.identity_binding.issuer}</span>
              ) : (
                "—"
              )}
            </DetailItem>
            <DetailItem label="Program grants">
              <span className="flex flex-wrap gap-1.5">
                {data.program_grants.length === 0
                  ? "None"
                  : data.program_grants.map((g) => (
                      <Tag key={`${g.program_code}/${g.market_code}`} className="font-mono">
                        {g.program_code}/{g.market_code}
                      </Tag>
                    ))}
              </span>
            </DetailItem>
          </DetailList>
        </Card>
        {can(me, "source.admin") && (
          <div className="flex flex-col gap-5">
            <Card className="flex flex-col gap-3 p-5" aria-labelledby="cg">
              <CardHeader id="cg" title="Change program grants" />
              <SourceGrantsForm
                sourceId={data.source_id}
                grants={data.program_grants}
                rowVersion={data.row_version}
              />
            </Card>
            <Card className="flex flex-col gap-3 p-5" aria-labelledby="ss">
              <CardHeader id="ss" title={data.active ? "Disable source" : "Enable source"} />
              <p className="m-0 text-[13px] text-ink-secondary">
                Takes effect on the very next request, including replays. Audited.
              </p>
              <SourceStatusForm
                sourceId={data.source_id}
                active={data.active}
                rowVersion={data.row_version}
              />
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
