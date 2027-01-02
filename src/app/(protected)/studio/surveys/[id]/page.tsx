import { SurveyWorkspace } from "@/components/studio/survey-workspace";
import { EmptyState } from "@/components/ui/feedback";
import type { Doc } from "@/lib/studio";
import { HOLD_REASONS, personLabel, reasonLabel, utcMinute } from "@/lib/labels";
import { can } from "@/lib/permissions";
import { peopleNames } from "@/server/people";
import {
  loadHistory,
  loadLibrary,
  loadPrograms,
  loadStyles,
  loadWorkspace,
  resolveProgram,
  type SurveyVersion,
} from "@/server/studio-data";

export default async function SurveyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ version?: string; tab?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const view = await loadWorkspace<SurveyVersion>("survey", id, sp.version);
  const { version, artefact, me } = view;
  if (!version || !version.definition_document || !("sections" in version.definition_document))
    return (
      <EmptyState title={`${artefact.title} has no questions.`}>
        This survey was set up before surveys could be written here. Create a new survey in Survey
        Studio instead.
      </EmptyState>
    );
  const token = view.accessToken;
  const pins = version.dependencies.map((d) => String(d.version_id));
  const [library, styles, programs] = await Promise.all([
    loadLibrary(token, pins),
    loadStyles(token, pins),
    can(me, "program.read") ? loadPrograms(token) : Promise.resolve([]),
  ]);
  const program = await resolveProgram(
    token,
    programs,
    version.reference_program_version_id,
    version.input_contract.map((c) => c.fact),
  );
  const history = await loadHistory(token, "survey", view.versions, version, me.principal_id);
  return (
    <SurveyWorkspace
      // A saved draft comes back with a new version counter: start again from what was saved.
      key={`${version.version_id}:${version.row_version}`}
      surveyId={artefact.id}
      surveyCode={artefact.code}
      version={{
        version_id: version.version_id,
        version_no: version.version_no,
        state: version.state,
        row_version: version.row_version,
        title: version.title,
        definition_document: version.definition_document as Doc,
        reference_program_version_id:
          version.reference_program_version_id ?? program?.version_id ?? null,
        availability: version.availability,
        hold: version.hold
          ? {
              reason: reasonLabel(HOLD_REASONS, version.hold.reason_code),
              comment: version.hold.comment,
              by: personLabel(
                version.hold.placed_by,
                me.principal_id,
                peopleNames([version.hold.placed_by]),
              ),
              at: utcMinute(version.hold.placed_at),
            }
          : null,
        reviewId: version.current_review_id,
      }}
      hasDraft={artefact.draft_version !== null}
      access={{
        canEdit: can(me, "survey.edit"),
        canPublish: can(me, "survey.activate"),
        canOpenStyles: can(me, "survey.read"),
        canTest: can(me, "call.test"),
      }}
      findings={view.findings}
      library={library}
      styles={styles}
      programs={programs}
      program={
        program
          ? {
              title:
                programs.find((p) => p.versionId === program.version_id)?.title ??
                program.program_code,
              input_schema: program.input_schema,
              program_document: program.program_document,
            }
          : null
      }
      history={history}
      initialTab={sp.tab}
    />
  );
}
