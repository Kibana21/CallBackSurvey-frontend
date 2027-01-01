import "server-only";
import { notFound } from "next/navigation";
import type { components } from "@/lib/api/schema";
import type { Finding } from "@/lib/findings";
import type { ScenarioResult, SurveyChoice } from "@/lib/selection";
import { backendJson } from "./backend";
import { handleStatus, loadMe, requireSession, type Me } from "./page-data";
import { listArtefacts, loadProgramVersion, UUID, type ProgramVersion } from "./studio-data";

type S = components["schemas"];
export type RuleSet = S["RuleSetVersionDetail"];
export type RuleSetRef = S["VersionSummary"];

export type SelectionView = {
  accessToken: string;
  me: Me;
  program: S["Program"];
  programVersion: ProgramVersion;
  versions: RuleSetRef[];
  ruleSet: RuleSet | null;
  findings: Finding[];
  scenarioResults: ScenarioResult[];
  surveys: SurveyChoice[];
};

/**
 * Survey selection of one program: the rules of its live program version (or of its first
 * draft, before the program has ever been live). The version shown is the one asked for,
 * otherwise the draft, otherwise the one waiting for approval, otherwise the live one.
 */
export async function loadSelection(programId: string, versionId?: string): Promise<SelectionView> {
  const session = await requireSession();
  const me = await loadMe(session);
  if (!UUID.test(programId)) notFound();
  const token = session.accessToken;
  const found = await backendJson<S["Program"]>(token, "GET", `/api/v1/programs/${programId}`);
  handleStatus(found.status);
  if (found.status === 404 || found.status === 422) notFound();
  if (!found.data) throw new Error("DEPENDENCY_UNAVAILABLE");
  const program = found.data;
  const pvId = program.active_version?.version_id ?? program.draft_version?.version_id;
  const programVersion = await loadProgramVersion(token, pvId);
  if (!programVersion) notFound();
  const [list, surveys] = await Promise.all([
    backendJson<{ items: RuleSetRef[] }>(
      token,
      "GET",
      `/api/v1/program-versions/${programVersion.version_id}/rule-sets?limit=50`,
    ),
    listArtefacts(token, "survey"),
  ]);
  const versions = list.data?.items ?? [];
  const by = (...states: string[]) => versions.find((v) => states.includes(v.state))?.version_id;
  const chosen =
    (versionId && versions.some((v) => v.version_id === versionId) ? versionId : undefined) ??
    by("DRAFT") ??
    by("PENDING_APPROVAL", "APPROVED") ??
    by("ACTIVE") ??
    versions[0]?.version_id;
  let ruleSet: RuleSet | null = null;
  let findings: Finding[] = [];
  let scenarioResults: ScenarioResult[] = [];
  if (chosen) {
    const [detail, report] = await Promise.all([
      backendJson<RuleSet>(token, "GET", `/api/v1/rule-set-versions/${chosen}`),
      // A read: it changes nothing. It also runs the saved test examples on the service.
      backendJson<{ findings: Finding[]; scenario_results: ScenarioResult[] }>(
        token,
        "POST",
        `/api/v1/rule-set-versions/${chosen}/validate`,
      ),
    ]);
    ruleSet = detail.status === 200 ? detail.data : null;
    findings = report.data?.findings ?? [];
    scenarioResults = report.data?.scenario_results ?? [];
  }
  return {
    accessToken: token,
    me,
    program,
    programVersion,
    versions,
    ruleSet,
    findings,
    scenarioResults,
    surveys: surveys.items.map((s) => ({
      code: s.code,
      title: s.title,
      live: s.active_version !== null,
    })),
  };
}
