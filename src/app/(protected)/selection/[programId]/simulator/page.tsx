import Link from "next/link";
import { Simulator } from "@/components/selection/simulator";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { calculatedFields, customerFields } from "@/lib/conditions";
import { versionStatus } from "@/lib/labels";
import { toEditable, type Scenario } from "@/lib/selection";
import { sampleCustomer } from "@/lib/studio";
import { loadSelection } from "@/server/selection-data";

/** Try an example: which survey a synthetic customer would receive, and why. */
export default async function SimulatorPage({
  params,
  searchParams,
}: {
  params: Promise<{ programId: string }>;
  searchParams: Promise<{ version?: string }>;
}) {
  const { programId } = await params;
  const view = await loadSelection(programId, (await searchParams).version);
  const { ruleSet, program, programVersion } = view;
  const back = `/selection/${program.program_id}`;
  return (
    <>
      <PageHeader
        title="Try an example"
        description={`See which survey a customer of ${program.title} would receive, and why.`}
      >
        <Link className={buttonVariants({ variant: "secondary" })} href={back}>
          Back to the rules
        </Link>
      </PageHeader>
      {!ruleSet ? (
        <EmptyState title="There are no rules to try yet.">
          Survey selection has not been set up for this program.
        </EmptyState>
      ) : (
        <Simulator
          key={ruleSet.version_id}
          base={`${back}/simulator`}
          programVersionId={programVersion.version_id}
          versionId={ruleSet.version_id}
          versions={view.versions
            .filter((v) => v.state !== "ARCHIVED" && v.state !== "REJECTED")
            .map((v) => ({
              id: v.version_id,
              label: `Version ${v.version_no} · ${versionStatus(v.state).label.toLowerCase()}`,
            }))}
          document={toEditable(ruleSet.rule_document)}
          scenarios={(ruleSet.test_scenarios ?? []) as unknown as Scenario[]}
          fields={[
            ...customerFields(programVersion.input_schema),
            ...calculatedFields(programVersion.program_document),
          ]}
          sample={sampleCustomer(programVersion.input_schema)}
          surveys={view.surveys}
        />
      )}
    </>
  );
}
