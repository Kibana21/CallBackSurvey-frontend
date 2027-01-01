import { ArtefactTable } from "@/components/studio/artefact-table";
import { NewItemDialog } from "@/components/studio/new-dialogs";
import { Callout, EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { can } from "@/lib/permissions";
import { handleStatus, loadMe, requireSession } from "@/server/page-data";
import { listArtefacts } from "@/server/studio-data";

/** Module library: reusable groups of questions with explicit versions. */
export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<{ unused?: string }>;
}) {
  const showUnused = (await searchParams).unused === "1";
  const session = await requireSession();
  const me = await loadMe(session);
  const { status, items } = await listArtefacts(session.accessToken, "module", showUnused);
  handleStatus(status);
  return (
    <>
      <PageHeader
        title="Module library"
        description="Reusable groups of questions. A survey pins the exact version it uses, so publishing a newer version changes no survey until its author updates it."
      >
        {can(me, "survey.edit") && <NewItemDialog kind="module" />}
      </PageHeader>
      {status !== 200 ? (
        <Callout kind="error">The module library is temporarily unavailable.</Callout>
      ) : items.length === 0 ? (
        <EmptyState title="The library has no modules yet.">
          Create a module for questions that several surveys ask in the same way.
        </EmptyState>
      ) : (
        <ArtefactTable
          label="Library modules"
          noun="Library module"
          items={items}
          href={(i) => `/library/${i.id}`}
          showKind
          unused={{ shown: showUnused, href: showUnused ? "/library" : "/library?unused=1" }}
        />
      )}
    </>
  );
}
