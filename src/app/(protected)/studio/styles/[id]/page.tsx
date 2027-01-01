import { StyleWorkspace } from "@/components/studio/style-workspace";
import type { Usage } from "@/components/studio/usage-list";
import { EmptyState } from "@/components/ui/feedback";
import type { Doc } from "@/lib/studio";
import { can } from "@/lib/permissions";
import { backendJson } from "@/server/backend";
import {
  listArtefacts,
  loadHistory,
  loadWorkspace,
  PATHS,
  type StyleVersion,
} from "@/server/studio-data";

export default async function StylePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ version?: string; tab?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const view = await loadWorkspace<StyleVersion>("style", id, sp.version);
  const { version, artefact, me } = view;
  if (!version) return <EmptyState title={`${artefact.title} has no versions yet.`} />;
  const token = view.accessToken;
  const [modules, usage, history] = await Promise.all([
    listArtefacts(token, "module"),
    backendJson<{ items: Usage[] }>(
      token,
      "GET",
      `${PATHS.style.versions}/${version.version_id}/usage?limit=100`,
    ),
    loadHistory(token, "style", view.versions, version, me.principal_id),
  ]);
  return (
    <StyleWorkspace
      key={`${version.version_id}:${version.row_version}`}
      styleId={artefact.id}
      styleCode={artefact.code}
      version={{
        version_id: version.version_id,
        version_no: version.version_no,
        state: version.state,
        row_version: version.row_version,
        definition_document: version.definition_document as Doc,
      }}
      hasDraft={artefact.draft_version !== null}
      access={{ canEdit: can(me, "profile.edit"), canPublish: can(me, "survey.activate") }}
      findings={view.findings}
      identityModules={modules.items
        .filter((m) => m.kind === "IDENTITY" && m.active_version)
        .map((m) => ({ code: m.code, title: m.title }))}
      usage={usage.data?.items ?? []}
      history={history}
      initialTab={sp.tab}
    />
  );
}
