import { SelectionWorkspace } from "@/components/selection/selection-workspace";
import { EmptyState } from "@/components/ui/feedback";
import { calculatedFields, customerFields } from "@/lib/conditions";
import { can } from "@/lib/permissions";
import { toEditable, type Scenario } from "@/lib/selection";
import { sampleCustomer } from "@/lib/studio";
import { loadSelection } from "@/server/selection-data";

export default async function ProgramSelectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ programId: string }>;
  searchParams: Promise<{ version?: string }>;
}) {
  const { programId } = await params;
  const view = await loadSelection(programId, (await searchParams).version);
  const { ruleSet, program, programVersion, me } = view;
  if (!ruleSet)
    return (
      <EmptyState title={`${program.title} has no survey selection yet.`}>
        Create a draft of the program in Program setup; its survey selection is created with it.
      </EmptyState>
    );
  return (
    <SelectionWorkspace
      key={ruleSet.version_id}
      programId={program.program_id}
      programTitle={program.title}
      programVersionId={programVersion.version_id}
      version={{
        version_id: ruleSet.version_id,
        version_no: ruleSet.version_no,
        state: ruleSet.state,
        row_version: ruleSet.row_version,
        bundled: ruleSet.bundled_with_program_version,
      }}
      hasDraft={view.versions.some((v) => v.state === "DRAFT")}
      document={toEditable(ruleSet.rule_document)}
      scenarios={(ruleSet.test_scenarios ?? []) as unknown as Scenario[]}
      results={view.scenarioResults}
      findings={view.findings}
      fields={[
        ...customerFields(programVersion.input_schema),
        ...calculatedFields(programVersion.program_document),
      ]}
      sample={sampleCustomer(programVersion.input_schema)}
      surveys={view.surveys}
      access={{
        canEdit: can(me, "assignment.edit"),
        canPublish: can(me, "survey.activate"),
        canSimulate: can(me, "assignment.simulate"),
      }}
    />
  );
}
