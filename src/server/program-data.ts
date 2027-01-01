import "server-only";
import { notFound } from "next/navigation";
import type { components } from "@/lib/api/schema";
import type { Finding } from "@/lib/findings";
import { backend } from "./backend";
import { handleStatus, loadMe, requireSession, type Me } from "./page-data";

export type Program = components["schemas"]["Program"];
export type ProgramVersion = components["schemas"]["ProgramVersionDetail"];
export type ProgramView = {
  accessToken: string;
  me: Me;
  program: Program;
  version: ProgramVersion | null;
  findings: Finding[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Program and the version to show: the one asked for, otherwise the draft (a draft always opens
 * at its latest version), otherwise the version waiting for approval, otherwise the live one.
 */
export async function loadProgramView(programId: string, versionId?: string): Promise<ProgramView> {
  const session = await requireSession();
  const me = await loadMe(session);
  if (!UUID.test(programId)) notFound();
  const api = backend(session.accessToken);
  const { data: program, response } = await api.GET("/api/v1/programs/{program_id}", {
    params: { path: { program_id: programId } },
  });
  handleStatus(response.status);
  if (response.status === 404 || response.status === 422) notFound();
  if (!program) throw new Error("DEPENDENCY_UNAVAILABLE");
  const chosen =
    (versionId && UUID.test(versionId) ? versionId : undefined) ??
    program.draft_version?.version_id ??
    program.candidate_version?.version_id ??
    program.active_version?.version_id;
  if (!chosen)
    return { accessToken: session.accessToken, me, program, version: null, findings: [] };
  const params = { path: { version_id: chosen } };
  const detail = await api.GET("/api/v1/program-versions/{version_id}", { params });
  if (
    detail.response.status === 404 ||
    !detail.data ||
    detail.data.program_id !== program.program_id
  )
    notFound();
  // Validation is a read: it changes nothing and is not audited.
  const report = await api.POST("/api/v1/program-versions/{version_id}/validate", { params });
  return {
    accessToken: session.accessToken,
    me,
    program,
    version: detail.data,
    findings: (report.data?.findings ?? []) as Finding[],
  };
}
