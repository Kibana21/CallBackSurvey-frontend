import { CustomerFieldsEditor } from "@/components/program/customer-fields-editor";
import { ProgramHeader } from "@/components/program/program-header";
import { EmptyState } from "@/components/ui/feedback";
import { can } from "@/lib/permissions";
import type { Node } from "@/lib/program-fields";
import { loadProgramView } from "@/server/program-data";

export default async function ProgramFieldsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ version?: string }>;
}) {
  const { id } = await params;
  const view = await loadProgramView(id, (await searchParams).version);
  const { version, me, findings } = view;
  return (
    <>
      <ProgramHeader view={view} tab="fields" />
      {!version ? (
        <EmptyState title="This program has no version yet." />
      ) : (
        <CustomerFieldsEditor
          key={`${version.version_id}:${version.row_version}`}
          version={{
            version_id: version.version_id,
            row_version: version.row_version,
            input_schema: version.input_schema as Node,
            program_document: version.program_document as Node,
            manual_intake_allowed: version.manual_intake_allowed,
          }}
          editable={version.state === "DRAFT" && can(me, "program.edit")}
          findings={findings}
        />
      )}
    </>
  );
}
