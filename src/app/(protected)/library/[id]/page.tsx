import { ModuleWorkspace } from "@/components/studio/module-workspace";
import type { Usage } from "@/components/studio/usage-list";
import { EmptyState } from "@/components/ui/feedback";
import type { ModuleDef } from "@/lib/studio";
import { can } from "@/lib/permissions";
import { backendJson } from "@/server/backend";
import {
  loadHistory,
  loadPrograms,
  loadWorkspace,
  PATHS,
  resolveProgram,
  type ModuleVersion,
} from "@/server/studio-data";

export default async function ModulePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ version?: string; tab?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const view = await loadWorkspace<ModuleVersion>("module", id, sp.version);
  const { version, artefact, me } = view;
  if (!version) return <EmptyState title={`${artefact.title} has no versions yet.`} />;
  const token = view.accessToken;
  const programs = can(me, "program.read") ? await loadPrograms(token) : [];
  const [program, usage, history] = await Promise.all([
    resolveProgram(
      token,
      programs,
      version.reference_program_version_id,
      version.input_contract.map((c) => c.fact),
    ),
    backendJson<{ items: Usage[] }>(
      token,
      "GET",
      `${PATHS.module.versions}/${version.version_id}/usage?limit=100`,
    ),
    loadHistory(token, "module", view.versions, version, me.principal_id),
  ]);
  return (
    <ModuleWorkspace
      key={`${version.version_id}:${version.row_version}`}
      moduleId={artefact.id}
      moduleCode={artefact.code}
      version={{
        version_id: version.version_id,
        version_no: version.version_no,
        state: version.state,
        row_version: version.row_version,
        definition_document: version.definition_document as unknown as ModuleDef,
        reference_program_version_id: version.reference_program_version_id ?? null,
      }}
      hasDraft={artefact.draft_version !== null}
      access={{ canEdit: can(me, "survey.edit"), canPublish: can(me, "survey.activate") }}
      findings={view.findings}
      programs={programs}
      program={program}
      usage={usage.data?.items ?? []}
      history={history}
      initialTab={sp.tab}
    />
  );
}
