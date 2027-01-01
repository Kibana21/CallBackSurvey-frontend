import { ArtefactTable } from "@/components/studio/artefact-table";
import { NewItemDialog, NewSurveyDialog } from "@/components/studio/new-dialogs";
import { Callout, EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { LinkTabs } from "@/components/ui/tabs";
import { can } from "@/lib/permissions";
import { handleStatus, loadMe, requireSession } from "@/server/page-data";
import { listArtefacts, loadLibrary, loadProgramStarts, loadStyles } from "@/server/studio-data";

/** Survey Studio home: the surveys, and the conversation styles they speak in. */
export default async function StudioPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; unused?: string }>;
}) {
  const sp = await searchParams;
  const session = await requireSession();
  const me = await loadMe(session);
  const token = session.accessToken;
  const styles = sp.tab === "styles";
  const showUnused = sp.unused === "1";
  const { status, items } = await listArtefacts(token, styles ? "style" : "survey", showUnused);
  const here = styles ? "/studio?tab=styles" : "/studio";
  handleStatus(status);
  const canEditSurveys = can(me, "survey.edit");
  const [programs, liveStyles, library] =
    !styles && canEditSurveys
      ? await Promise.all([
          can(me, "program.read") ? loadProgramStarts(token) : Promise.resolve([]),
          loadStyles(token),
          loadLibrary(token),
        ])
      : [[], [], []];
  return (
    <>
      <PageHeader
        title="Survey Studio"
        description="Write and maintain the surveys the assistant asks. Changes are drafted, approved by another person, then made live."
      >
        {!styles && canEditSurveys && (
          <NewSurveyDialog programs={programs} styles={liveStyles} library={library} />
        )}
        {styles && can(me, "profile.edit") && <NewItemDialog kind="style" />}
      </PageHeader>
      <LinkTabs
        label="Survey Studio sections"
        items={[
          { href: "/studio", label: "Surveys", active: !styles },
          { href: "/studio?tab=styles", label: "Conversation styles", active: styles },
        ]}
      />
      {status !== 200 ? (
        <Callout kind="error">
          {styles ? "Conversation styles" : "Surveys"} are temporarily unavailable.
        </Callout>
      ) : items.length === 0 ? (
        <EmptyState title={styles ? "No conversation styles yet." : "No surveys yet."}>
          {styles
            ? "Create a style to set how the assistant opens, speaks and closes."
            : "Create the first survey: give it a name and add its questions."}
        </EmptyState>
      ) : (
        <ArtefactTable
          label={styles ? "Conversation styles" : "Surveys"}
          noun={styles ? "Conversation style" : "Survey"}
          items={items}
          href={(i) => (styles ? `/studio/styles/${i.id}` : `/studio/surveys/${i.id}`)}
          unused={{
            shown: showUnused,
            href: showUnused ? here : `${here}${styles ? "&" : "?"}unused=1`,
          }}
        />
      )}
    </>
  );
}
