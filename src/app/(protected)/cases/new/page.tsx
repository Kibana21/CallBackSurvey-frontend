import { IntakeForm, type IntakeProgram } from "@/components/intake-form";
import { Callout, EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { backend } from "@/server/backend";
import { handleStatus, requireSession } from "@/server/page-data";

export default async function NewIntakePage() {
  const session = await requireSession();
  const { data, response } = await backend(session.accessToken).GET(
    "/api/v1/manual-intake/programs",
  );
  handleStatus(response.status);
  return (
    <>
      <PageHeader
        title="New synthetic callback request"
        description="The form is generated from the selected program's versioned input schema."
      />
      {!data ? (
        <Callout kind="error">Intake programs are temporarily unavailable.</Callout>
      ) : data.items.length === 0 ? (
        <EmptyState title="No program in your scope accepts manual intake." />
      ) : (
        // input_schema is typed as a generic object at the generated-API boundary.
        <IntakeForm programs={data.items as unknown as IntakeProgram[]} />
      )}
    </>
  );
}
