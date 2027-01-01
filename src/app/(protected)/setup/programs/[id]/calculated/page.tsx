import { CalculatedFieldsEditor } from "@/components/program/calculated-fields-editor";
import { ProgramHeader } from "@/components/program/program-header";
import { EmptyState } from "@/components/ui/feedback";
import { can } from "@/lib/permissions";
import { loadProgramView } from "@/server/program-data";

export default async function ProgramCalculatedFieldsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ version?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const view = await loadProgramView(id, sp.version);
  return (
    <>
      <ProgramHeader view={view} tab="calculated" />
      {!view.version ? (
        <EmptyState title="This program has no versions yet." />
      ) : (
        <CalculatedFieldsEditor
          key={`${view.version.version_id}:${view.version.row_version}`}
          version={view.version}
          editable={view.version.state === "DRAFT" && can(view.me, "program.edit")}
          findings={view.findings}
        />
      )}
    </>
  );
}
