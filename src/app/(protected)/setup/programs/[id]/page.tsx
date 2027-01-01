import { ProgramHeader } from "@/components/program/program-header";
import { ProgramOverviewForm } from "@/components/program/overview-form";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/feedback";
import { DetailItem, DetailList } from "@/components/ui/page";
import { ValidationSummary } from "@/components/ui/validation-summary";
import { utcMinute } from "@/lib/labels";
import { can } from "@/lib/permissions";
import { rows, type Node } from "@/lib/program-fields";
import { backend } from "@/server/backend";
import { loadProgramView } from "@/server/program-data";

export default async function ProgramOverviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ version?: string }>;
}) {
  const { id } = await params;
  const view = await loadProgramView(id, (await searchParams).version);
  const { version, me, findings } = view;
  if (!version) {
    return (
      <>
        <ProgramHeader view={view} tab="overview" />
        <EmptyState title="This program has no version yet." />
      </>
    );
  }
  const api = backend(view.accessToken);
  const list = await api.GET("/api/v1/program-versions/{version_id}/rule-sets", {
    params: { path: { version_id: version.version_id }, query: { limit: 25 } },
  });
  // The selection that goes with this version: its bundle, otherwise the live one.
  const chosen =
    list.data?.items.find((r) => r.version_id === version.bundled_rule_set?.version_id) ??
    list.data?.items.find((r) => r.state === "ACTIVE") ??
    list.data?.items[0];
  const rules = chosen
    ? await api.GET("/api/v1/rule-set-versions/{version_id}", {
        params: { path: { version_id: chosen.version_id } },
      })
    : null;
  const document = (rules?.data?.rule_document ?? {}) as Node;
  const allowed = Array.isArray(document.allowed_survey_codes)
    ? (document.allowed_survey_codes as string[])
    : [];
  const fields = rows(version.input_schema as Node);
  const editable = version.state === "DRAFT" && can(me, "program.edit");
  const other = findings.filter(
    (f) => f.document !== "input_schema" && !f.pointer.startsWith("/field_sharing_limits"),
  );
  return (
    <>
      <ProgramHeader view={view} tab="overview" />
      <ValidationSummary
        findings={other}
        title="Checks on this version"
        reader={!editable}
        note={
          editable
            ? "Fix the items marked “Must fix”. Items marked “Needs your acceptance” do not block you: you confirm them when you choose Submit for approval, and the approver sees them."
            : undefined
        }
      />
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card className="flex flex-col gap-4 p-5" aria-labelledby="po">
          <CardHeader id="po" title="Program details" />
          <ProgramOverviewForm
            key={`${version.version_id}:${version.row_version}`}
            version={{
              version_id: version.version_id,
              row_version: version.row_version,
              input_schema: version.input_schema as Node,
              program_document: version.program_document as Node,
              manual_intake_allowed: version.manual_intake_allowed,
            }}
            editable={editable}
          />
        </Card>
        <div className="flex min-w-0 flex-col gap-5">
          <Card className="flex flex-col gap-4 p-5" aria-labelledby="pv">
            <CardHeader id="pv" title="This version" />
            <DetailList>
              <DetailItem label="Customer fields">
                {fields.filter((f) => f.kind !== "GROUP" && f.kind !== "REPEATING_GROUP").length}
              </DetailItem>
              <DetailItem label="Last changed">{utcMinute(version.updated_at)}</DetailItem>
              <DetailItem label="Live since">{utcMinute(version.activated_at)}</DetailItem>
            </DetailList>
            {version.change_note && (
              <p className="m-0 text-body-sm">
                <span className="text-ink-muted">What changed: </span>
                {version.change_note}
              </p>
            )}
          </Card>
          <Card className="flex flex-col gap-3 p-5" aria-labelledby="ps">
            <CardHeader id="ps" title="Survey selection for this version" />
            {!rules?.data ? (
              <p className="m-0 text-body-sm text-ink-secondary">
                No survey selection is set for this version yet.
              </p>
            ) : (
              <>
                <DetailList>
                  <DetailItem label="Surveys this program may use">
                    {allowed.length ? (
                      <span className="font-mono text-small">{allowed.join(", ")}</span>
                    ) : (
                      "None yet"
                    )}
                  </DetailItem>
                  <DetailItem label="Default survey">
                    {typeof document.default_survey_code === "string" ? (
                      <span className="font-mono text-small">{document.default_survey_code}</span>
                    ) : (
                      "None: new cases wait for assignment"
                    )}
                  </DetailItem>
                </DetailList>
                <p className="m-0 text-body-sm text-ink-secondary">
                  {rules.data.bundled_with_program_version
                    ? "Carried forward with this version: it is reviewed and made live together with the customer fields."
                    : "Live for this program version."}
                </p>
              </>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
