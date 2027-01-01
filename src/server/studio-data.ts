import "server-only";
import { createHash } from "node:crypto";
import { cache } from "react";
import { notFound } from "next/navigation";
import type { components } from "@/lib/api/schema";
import { customerFields } from "@/lib/conditions";
import type { Finding } from "@/lib/findings";
import type { Doc, LibraryModule, ModuleDef, ModuleKind, Style } from "@/lib/studio";
import { backendJson } from "./backend";
import { handleStatus, loadMe, requireSession, type Me } from "./page-data";

type S = components["schemas"];
export type Kind = "survey" | "module" | "style";
export type Artefact = {
  id: string;
  code: string;
  title: string;
  market_code: string;
  kind?: ModuleKind;
  active_version: S["VersionRef"] | null;
  draft_version: S["VersionRef"] | null;
  candidate_version: S["VersionRef"] | null;
};
export type SurveyVersion = S["SurveyVersionDetail"];
export type ModuleVersion = S["ModuleVersionDetail"];
export type StyleVersion = S["ConversationProfileVersionDetail"];
export type ProgramVersion = S["ProgramVersionDetail"];
export type VersionSummary = S["VersionSummary"];
export type ProgramChoice = { versionId: string; title: string; code: string };

/** Contract paths per artefact type (04-contracts/openapi.yaml, CP-03 operations). */
export const PATHS: Record<
  Kind,
  { collection: string; versions: string; id: string; code: string }
> = {
  survey: {
    collection: "/api/v1/surveys",
    versions: "/api/v1/survey-versions",
    id: "survey_id",
    code: "survey_code",
  },
  module: {
    collection: "/api/v1/question-modules",
    versions: "/api/v1/question-module-versions",
    id: "module_id",
    code: "module_code",
  },
  style: {
    collection: "/api/v1/conversation-profiles",
    versions: "/api/v1/conversation-profile-versions",
    id: "profile_id",
    code: "profile_code",
  },
};
export const KIND_OF_TYPE: Record<string, Kind> = {
  SURVEY: "survey",
  QUESTION_MODULE: "module",
  CONVERSATION_PROFILE: "style",
};
export const isKind = (v: string): v is Kind => v === "survey" || v === "module" || v === "style";
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function artefact(kind: Kind, raw: Record<string, unknown>): Artefact {
  return {
    id: String(raw[PATHS[kind].id]),
    code: String(raw[PATHS[kind].code]),
    title: String(raw.title),
    market_code: String(raw.market_code),
    kind: raw.kind as ModuleKind | undefined,
    active_version: (raw.active_version as S["VersionRef"] | null) ?? null,
    draft_version: (raw.draft_version as S["VersionRef"] | null) ?? null,
    candidate_version: (raw.candidate_version as S["VersionRef"] | null) ?? null,
  };
}

// Several parts of one page ask for the same list or the same version (the library beside a
// survey, the review of a version, the picker in a dialog). Within one page load each is asked
// for once: React's per-request cache, which keeps nothing between page loads.
const listOnce = cache(
  async (
    token: string,
    kind: Kind,
    includeUnused: boolean,
  ): Promise<{ status: number; items: Artefact[] }> => {
    const { status, data } = await backendJson<{ items: Record<string, unknown>[] }>(
      token,
      "GET",
      `${PATHS[kind].collection}?limit=100${includeUnused ? "&include_unused=true" : ""}`,
    );
    return { status, items: (data?.items ?? []).map((i) => artefact(kind, i)) };
  },
);

/** Items of one type. Unused ones (every version discarded before any went live) are left out
 * unless asked for; nothing is ever deleted. */
export async function listArtefacts(
  token: string,
  kind: Kind,
  includeUnused = false,
): Promise<{ status: number; items: Artefact[] }> {
  return listOnce(token, kind, includeUnused);
}

const versionOnce = cache(async (token: string, kind: Kind, versionId: string) => {
  const { status, data } = await backendJson<unknown>(
    token,
    "GET",
    `${PATHS[kind].versions}/${versionId}`,
  );
  return status === 200 ? data : null;
});

async function getVersion<T>(token: string, kind: Kind, versionId: string): Promise<T | null> {
  return (await versionOnce(token, kind, versionId)) as T | null;
}

// The content of a version that is no longer a draft never changes, so the library and style
// content shown beside a survey is kept briefly instead of being fetched again on every page.
// Entries are per signed-in session (the key is a digest of the session's token), so nothing is
// shown to a person whose own request would not have returned it; the state of a version is
// never taken from here.
const FROZEN_TTL_MS = 60_000;
const FROZEN_MAX = 500;
const frozen = new Map<string, { at: number; value: unknown }>();

async function getFrozenVersion<T extends { state: string }>(
  token: string,
  kind: Kind,
  versionId: string,
): Promise<T | null> {
  const key = `${createHash("sha256").update(token).digest("base64url")}:${kind}:${versionId}`;
  const hit = frozen.get(key);
  if (hit && Date.now() - hit.at < FROZEN_TTL_MS) return hit.value as T;
  const value = await getVersion<T>(token, kind, versionId);
  if (value && value.state !== "DRAFT") {
    if (frozen.size >= FROZEN_MAX) frozen.clear();
    frozen.set(key, { at: Date.now(), value });
  }
  return value;
}

/** Library modules an author can insert (their live versions), plus any other version a survey
 * already pins, so its questions can be shown. */
export async function loadLibrary(
  token: string,
  alsoVersionIds: string[] = [],
): Promise<LibraryModule[]> {
  const { items } = await listArtefacts(token, "module");
  const wanted = new Set([
    ...items.map((m) => m.active_version?.version_id).filter((v): v is string => !!v),
    ...alsoVersionIds,
  ]);
  const versions = await Promise.all(
    [...wanted].map((id) => getFrozenVersion<ModuleVersion>(token, "module", id)),
  );
  const live = new Map(items.map((m) => [m.code, m.active_version?.version_no ?? null]));
  return versions
    .filter((v): v is ModuleVersion => v !== null)
    .map((v) => ({
      code: v.module_code,
      title: String((v.definition_document as Doc).title ?? v.module_code),
      kind: v.kind,
      versionNo: v.version_no,
      liveVersionNo: live.get(v.module_code) ?? null,
      definition: v.definition_document as unknown as ModuleDef,
      needs: v.input_contract.map((c) => c.fact),
    }))
    .sort((a, b) => a.title.localeCompare(b.title) || a.versionNo - b.versionNo);
}

export async function loadStyles(token: string, alsoVersionIds: string[] = []): Promise<Style[]> {
  const { items } = await listArtefacts(token, "style");
  const wanted = new Set([
    ...items.map((m) => m.active_version?.version_id).filter((v): v is string => !!v),
    ...alsoVersionIds,
  ]);
  const versions = await Promise.all(
    [...wanted].map((id) => getFrozenVersion<StyleVersion>(token, "style", id)),
  );
  const live = new Map(items.map((m) => [m.code, m.active_version?.version_no ?? null]));
  const titles = new Map(items.map((m) => [m.code, m.title]));
  return versions
    .filter((v): v is StyleVersion => v !== null)
    .map((v) => ({
      code: v.profile_code,
      title: titles.get(v.profile_code) ?? v.profile_code,
      versionNo: v.version_no,
      liveVersionNo: live.get(v.profile_code) ?? null,
      definition: v.definition_document as Doc,
    }));
}

/** Live program versions an author may write a survey or module for (needs program.read). */
const programsOnce = cache(async (token: string) => {
  const { data } = await backendJson<{ items: S["Program"][] }>(
    token,
    "GET",
    "/api/v1/programs?limit=100",
  );
  return data?.items ?? [];
});

export async function loadPrograms(token: string): Promise<ProgramChoice[]> {
  return (await programsOnce(token))
    .filter((p) => p.active_version)
    .map((p) => ({
      versionId: p.active_version!.version_id,
      title: p.title,
      code: p.program_code,
    }));
}

export type ProgramStart = ProgramChoice & { fields: string[]; verificationRequired: boolean };

/** Live programs with what a new survey needs to start well: the customer fields each has and
 * whether it requires customer verification. */
export async function loadProgramStarts(token: string): Promise<ProgramStart[]> {
  const programs = await loadPrograms(token);
  const versions = await Promise.all(programs.map((p) => loadProgramVersion(token, p.versionId)));
  return programs.map((p, i) => {
    const document = (versions[i]?.program_document ?? {}) as Doc;
    return {
      ...p,
      fields: customerFields(versions[i]?.input_schema).map((f) => f.fact),
      verificationRequired: document.verification_required !== false,
    };
  });
}

const programVersionOnce = cache(async (token: string, versionId: string) => {
  const { status, data } = await backendJson<ProgramVersion>(
    token,
    "GET",
    `/api/v1/program-versions/${versionId}`,
  );
  return status === 200 ? data : null;
});

export async function loadProgramVersion(
  token: string,
  versionId: string | null | undefined,
): Promise<ProgramVersion | null> {
  return versionId ? programVersionOnce(token, versionId) : null;
}

export type Workspace<V> = {
  accessToken: string;
  me: Me;
  artefact: Artefact;
  version: V | null;
  findings: Finding[];
  versions: VersionSummary[];
};

/**
 * An artefact and the version to show: the one asked for, otherwise the draft (a draft always
 * opens at its latest version), otherwise the version waiting for approval, otherwise the live
 * one, otherwise the newest.
 */
export async function loadWorkspace<V extends { version_id: string }>(
  kind: Kind,
  id: string,
  versionId?: string,
): Promise<Workspace<V>> {
  const session = await requireSession();
  const me = await loadMe(session);
  if (!UUID.test(id)) notFound();
  const token = session.accessToken;
  const found = await backendJson<Record<string, unknown>>(
    token,
    "GET",
    `${PATHS[kind].collection}/${id}`,
  );
  handleStatus(found.status);
  if (found.status === 404 || found.status === 422) notFound();
  if (!found.data) throw new Error("DEPENDENCY_UNAVAILABLE");
  const item = artefact(kind, found.data);
  const history = await backendJson<{ items: VersionSummary[] }>(
    token,
    "GET",
    `${PATHS[kind].collection}/${id}/versions?limit=50`,
  );
  const versions = history.data?.items ?? [];
  const chosen =
    (versionId && UUID.test(versionId) ? versionId : undefined) ??
    item.draft_version?.version_id ??
    item.candidate_version?.version_id ??
    item.active_version?.version_id ??
    versions[0]?.version_id;
  if (!chosen)
    return { accessToken: token, me, artefact: item, version: null, findings: [], versions };
  const version = await getVersion<V>(token, kind, chosen);
  if (!version || !versions.some((v) => v.version_id === chosen)) notFound();
  // Validation is a read: it changes nothing and is not audited. Only a draft is checked here:
  // the checks of a version that is no longer a draft were fixed when it was submitted and are
  // shown from its review record, so asking again would be a wasted request.
  const draft = (version as { state?: string }).state === "DRAFT";
  const report = draft
    ? await backendJson<{ findings: Finding[] }>(
        token,
        "POST",
        `${PATHS[kind].versions}/${chosen}/validate`,
      )
    : { data: { findings: [] as Finding[] } };
  return {
    accessToken: token,
    me,
    artefact: item,
    version,
    findings: report.data?.findings ?? [],
    versions,
  };
}

// --- history and the program a version is shown against ---------------------------------------

type DiffBody = {
  entries: {
    document: string;
    pointer: string;
    change: "ADDED" | "REMOVED" | "CHANGED";
    label: string | null;
    before?: unknown;
    after?: unknown;
  }[];
  summary: { added: number; changed: number; removed: number };
  truncated: boolean;
};
type EventBody = {
  items: {
    event_id: string;
    command: string;
    actor_ref: string;
    occurred_at: string;
    comment: string | null;
  }[];
};

/** Version list, what changed in the shown version, and its recorded steps (History tab). */
export async function loadHistory(
  token: string,
  kind: Kind,
  versions: VersionSummary[],
  shown: { version_id: string; version_no: number; content_hash: string | null } | null,
  myPrincipalId: string,
) {
  const previous = shown
    ? versions.find((v) => v.version_no < shown.version_no && v.state !== "ARCHIVED")
    : undefined;
  const [diff, events] = shown
    ? await Promise.all([
        backendJson<DiffBody>(
          token,
          "GET",
          `${PATHS[kind].versions}/${shown.version_id}/diff${previous ? `?against=${previous.version_id}` : ""}`,
        ),
        backendJson<EventBody>(
          token,
          "GET",
          `${PATHS[kind].versions}/${shown.version_id}/lifecycle-events?limit=100`,
        ),
      ])
    : [null, null];
  const items = events?.data?.items ?? [];
  const { peopleNames } = await import("./people");
  return {
    versions: versions.map((v) => ({
      version_id: v.version_id,
      version_no: v.version_no,
      state: v.state,
      authors: v.authors,
      created_by: v.created_by,
      activated_at: v.activated_at,
      change_note: v.change_note,
    })),
    shown: shown ? { versionNo: shown.version_no, againstNo: previous?.version_no ?? null } : null,
    diff: diff?.status === 200 && diff.data ? diff.data : null,
    events: items,
    names: peopleNames([
      ...versions.flatMap((v) => [...v.authors, v.created_by]),
      ...items.map((e) => e.actor_ref),
    ]),
    myPrincipalId,
    technical: shown ? { versionId: shown.version_id, contentHash: shown.content_hash } : null,
  };
}

/**
 * The program a version is shown against: the one its author chose while drafting, or, for a
 * published version (which no longer carries that choice), a live program that provides every
 * customer field the version reads.
 */
export async function resolveProgram(
  token: string,
  programs: ProgramChoice[],
  chosen: string | null | undefined,
  needs: string[],
): Promise<ProgramVersion | null> {
  if (chosen) return loadProgramVersion(token, chosen);
  if (needs.length === 0) return null;
  const { customerFields } = await import("@/lib/conditions");
  for (const p of programs) {
    const version = await loadProgramVersion(token, p.versionId);
    if (!version) continue;
    const facts = new Set(customerFields(version.input_schema).map((f) => f.fact));
    if (needs.filter((n) => n.startsWith("input:")).every((n) => facts.has(n))) return version;
  }
  return null;
}
