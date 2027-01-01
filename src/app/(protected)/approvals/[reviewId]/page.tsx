import Link from "next/link";
import { notFound } from "next/navigation";
import { ReviewActions } from "@/components/review-actions";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { DiffView, type DiffEntry } from "@/components/ui/diff-view";
import { DisclosureGroup } from "@/components/ui/disclosure-group";
import { Callout } from "@/components/ui/feedback";
import { DetailItem, DetailList, PageHeader } from "@/components/ui/page";
import { StatusPill, Tag } from "@/components/ui/status";
import { Table, TableCard, Td, Th, Tr } from "@/components/ui/table";
import { ValidationSummary } from "@/components/ui/validation-summary";
import {
  SyntheticApprovalNotice,
  TestOnlyTag,
  VersionStatusPill,
} from "@/components/version-status";
import { ReleaseHold, StopUsingVersion } from "@/components/version-governance";
import { calculatedFields, customerFields, sentence } from "@/lib/conditions";
import type { Finding } from "@/lib/findings";
import {
  ARTEFACT_LABELS,
  caseStatusLabel,
  HOLD_REASONS,
  isWithdrawn,
  wasPublished,
  personLabel,
  reasonLabel,
  utcMinute,
} from "@/lib/labels";
import {
  expectedWords,
  surveyName,
  surveyStatusNote,
  toEditable,
  type Expected,
  type SurveyChoice,
} from "@/lib/selection";
import { can } from "@/lib/permissions";
import { backend, backendJson } from "@/server/backend";
import { peopleNames } from "@/server/people";
import { handleStatus, loadMe, requireSession } from "@/server/page-data";
import { KIND_OF_TYPE, listArtefacts, loadProgramVersion, PATHS } from "@/server/studio-data";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ReviewPage({ params }: { params: Promise<{ reviewId: string }> }) {
  const { reviewId } = await params;
  const session = await requireSession();
  const me = await loadMe(session);
  if (!UUID.test(reviewId)) notFound();
  const api = backend(session.accessToken);
  const { data: review, response } = await api.GET("/api/v1/configuration-reviews/{review_id}", {
    params: { path: { review_id: reviewId } },
  });
  handleStatus(response.status);
  if (response.status === 404 || response.status === 422) notFound();
  if (!review) throw new Error("DEPENDENCY_UNAVAILABLE");
  const isProgram = review.artefact_type === "PROGRAM";
  // Every artefact type is reviewed on this one screen: the version and its differences come
  // from the operations of its own type.
  const kind = KIND_OF_TYPE[review.artefact_type];
  const isRules = review.artefact_type === "ASSIGNMENT_RULE_SET";
  const versionPath = isProgram
    ? "/api/v1/program-versions"
    : isRules
      ? "/api/v1/rule-set-versions"
      : kind
        ? PATHS[kind].versions
        : null;
  const against = review.evidence.diff_against_version_id;
  const [versionRes, diffRes] = versionPath
    ? await Promise.all([
        backendJson<Record<string, unknown> & { row_version: number }>(
          session.accessToken,
          "GET",
          `${versionPath}/${review.version_id}`,
        ),
        backendJson<{
          entries: DiffEntry[];
          summary: { added: number; changed: number; removed: number };
          truncated: boolean;
          against_version_id?: string | null;
        }>(
          session.accessToken,
          "GET",
          `${versionPath}/${review.version_id}/diff${against ? `?against=${against}` : ""}`,
        ),
      ])
    : [null, null];
  const version = versionRes?.status === 200 && versionRes.data ? { data: versionRes.data } : null;
  const diff = diffRes?.status === 200 && diffRes.data ? { data: diffRes.data } : null;
  const evidence = [review.evidence, ...review.bundle_evidence];
  const findings = evidence.flatMap((e) => e.validation_report.findings as Finding[]);
  const accepted = findings.filter((f) => f.severity === "W" && f.acknowledged);
  const iAmAuthor = evidence.some((e) => e.authors.includes(`principal:${me.principal_id}`));
  const summary = evidence.reduce(
    (acc, e) => ({
      added: acc.added + e.diff_summary.added,
      changed: acc.changed + e.diff_summary.changed,
      removed: acc.removed + e.diff_summary.removed,
    }),
    { added: 0, changed: 0, removed: 0 },
  );
  const owner = (name: string) =>
    typeof version?.data?.[name] === "string" ? String(version.data[name]) : null;
  // Survey selection: the rules in words, the program they belong to and the surveys by name.
  const rulesProgram = isRules
    ? (
        await backend(session.accessToken).GET("/api/v1/programs", {
          params: { query: { limit: 100 } },
        })
      ).data?.items.find((x) => x.program_code === owner("program_code"))
    : undefined;
  const rulesProgramId = rulesProgram?.program_id;
  const rulesVersion = isRules
    ? await loadProgramVersion(session.accessToken, owner("program_version_id"))
    : null;
  const ruleFields = rulesVersion
    ? [
        ...customerFields(rulesVersion.input_schema),
        ...calculatedFields(rulesVersion.program_document),
      ]
    : [];
  const ruleDoc = isRules && version?.data ? toEditable(version.data.rule_document) : null;
  const surveyChoices: SurveyChoice[] = isRules
    ? (await listArtefacts(session.accessToken, "survey")).items.map((s) => ({
        code: s.code,
        title: s.title,
        live: s.active_version !== null,
      }))
    : [];
  // A published survey version: whether it is on hold, and the open cases that use it.
  const published = kind === "survey" && wasPublished(review.state);
  const hold = (version?.data?.hold ?? null) as {
    reason_code: string;
    comment: string;
    placed_by: string;
    placed_at: string;
  } | null;
  const availability =
    typeof version?.data?.availability === "string" ? version.data.availability : null;
  type Affected = {
    case_id: string;
    status: string;
    program_code: string;
    assigned_at: string;
    has_attempt: boolean;
  };
  const affected =
    published && can(me, "case.read")
      ? await backendJson<{ items: Affected[]; next_cursor: string | null }>(
          session.accessToken,
          "GET",
          `/api/v1/survey-versions/${review.version_id}/affected-cases?limit=25`,
        )
      : null;
  const openHref = isProgram
    ? owner("program_id") && `/setup/programs/${owner("program_id")}?version=${review.version_id}`
    : isRules
      ? rulesProgramId && `/selection/${rulesProgramId}?version=${review.version_id}`
      : kind === "survey"
        ? owner("survey_id") && `/studio/surveys/${owner("survey_id")}?version=${review.version_id}`
        : kind === "module"
          ? owner("module_id") && `/library/${owner("module_id")}?version=${review.version_id}`
          : kind === "style"
            ? owner("profile_id") &&
              `/studio/styles/${owner("profile_id")}?version=${review.version_id}`
            : null;
  const pins = review.evidence.dependencies;
  // Library modules and styles by name (the evidence carries their codes).
  const pinKinds = [
    ...new Set(pins.map((d) => KIND_OF_TYPE[d.artefact_type]).filter((k) => k !== undefined)),
  ];
  const pinTitles = new Map(
    (await Promise.all(pinKinds.map((k) => listArtefacts(session.accessToken, k)))).flatMap(
      (list, i) => list.items.map((a) => [`${pinKinds[i]}:${a.code}`, a.title] as const),
    ),
  );
  const pinName = (d: (typeof pins)[number]) =>
    pinTitles.get(`${KIND_OF_TYPE[d.artefact_type]}:${d.code}`) ?? d.code;
  const first = diff?.data ? !diff.data.against_version_id : false;
  const paths = review.evidence.path_summary;
  const names = peopleNames([
    review.submitted_by,
    review.decided_by,
    hold?.placed_by,
    ...evidence.flatMap((e) => e.authors),
  ]);
  // Every part of the release must be synthetic and test-only for the notice to say so.
  const testOnly = evidence.every((e) => e.test_only);
  // A review that was decided is a record of the past: it is worded as such.
  const decided = review.decision !== "PENDING";
  return (
    <>
      <PageHeader
        title={`Review · ${review.title}`}
        meta={
          <>
            <VersionStatusPill state={review.state} availability={availability} />
            <Tag>
              {isProgram
                ? "Program release"
                : (ARTEFACT_LABELS[review.artefact_type] ?? "Configuration")}
            </Tag>
            {testOnly && <TestOnlyTag />}
          </>
        }
        description={`Version ${review.version_no} · sent by ${personLabel(review.submitted_by, me.principal_id, names)} ${utcMinute(review.submitted_at)} · “${review.change_note}”`}
      >
        {openHref && (
          <Link className={buttonVariants({ variant: "secondary" })} href={openHref}>
            Open read-only
          </Link>
        )}
      </PageHeader>
      <SyntheticApprovalNotice />
      {review.decision === "PENDING" && iAmAuthor && (
        <Callout kind="error" role="note">
          <strong className="font-semibold">
            You edited this version, so you cannot approve it.
          </strong>{" "}
          Another approver must review it. The system refuses your approval as well.
        </Callout>
      )}
      {review.decision !== "PENDING" && (
        <Callout kind={review.decision === "APPROVED" ? "success" : "info"} role="note">
          <strong className="font-semibold">
            {review.decision === "APPROVED"
              ? "Approved"
              : review.decision === "REJECTED"
                ? "Returned to the author"
                : "Cancelled by the author"}
          </strong>{" "}
          by {personLabel(review.decided_by, me.principal_id, names)} {utcMinute(review.decided_at)}
          {review.decision_comment ? ` · “${review.decision_comment}”` : ""}
          {published && (hold || isWithdrawn(availability))
            ? " This is the record of the review. Whether the version is in use now is shown below."
            : ""}
        </Callout>
      )}
      {version?.data && (
        <ReviewActions
          base={
            kind
              ? `/bff/studio-versions/${kind}/${review.version_id}`
              : isRules
                ? `/bff/rule-set-versions/${review.version_id}`
                : undefined
          }
          versionId={review.version_id}
          rowVersion={version.data.row_version}
          contentHash={review.content_hash}
          state={review.state}
          canApprove={review.can_decide}
          canPublish={can(me, "survey.activate")}
          acceptedItems={accepted.length}
        />
      )}
      {published && version?.data && (
        <section aria-label="Use of this version" className="flex flex-col gap-4">
          {hold && (
            <Callout kind="warning" role="note">
              <strong className="font-semibold">
                On hold since {utcMinute(hold.placed_at)} by{" "}
                {personLabel(hold.placed_by, me.principal_id, names)}
              </strong>{" "}
              · {reasonLabel(HOLD_REASONS, hold.reason_code)} · “{hold.comment}” New cases that
              would receive this survey wait for review. No call can start with this version.
            </Callout>
          )}
          {isWithdrawn(availability) && (
            <Callout kind="warning" role="note">
              <strong className="font-semibold">This version was withdrawn.</strong> It is never
              given to a new case and no call can start with it. Its content is kept for the record.
            </Callout>
          )}
          {can(me, "survey.activate") && !isWithdrawn(availability) && (
            <div className="flex flex-wrap items-center gap-2">
              {availability === "ON_HOLD" && (
                <ReleaseHold base={`/bff/studio-versions/survey/${review.version_id}`} />
              )}
              <StopUsingVersion
                base={`/bff/studio-versions/survey/${review.version_id}`}
                rowVersion={version.data.row_version}
              />
            </div>
          )}
          {!affected ? (
            <Callout kind="info" role="note">
              Open cases that use this version are listed for people who can see callback cases
              (supervisors and operations). Nothing happens to those cases automatically.
            </Callout>
          ) : affected.status !== 200 || !affected.data ? (
            <Callout kind="error">The cases that use this version could not be loaded.</Callout>
          ) : (
            <TableCard
              label="Open cases that use this version"
              footer={
                <>
                  <span>
                    Open cases that use this version. Nothing is reassigned automatically.
                  </span>
                  <span>{affected.data.next_cursor ? "More cases exist" : "No more cases"}</span>
                </>
              }
            >
              <Table className="min-w-[640px]">
                <caption className="sr-only">Open cases that use this version</caption>
                <thead>
                  <tr>
                    <Th>Case</Th>
                    <Th>Status</Th>
                    <Th>Call attempts</Th>
                    <Th>What can be done</Th>
                  </tr>
                </thead>
                <tbody>
                  {affected.data.items.length === 0 && (
                    <Tr>
                      <Td colSpan={4} className="text-ink-secondary">
                        No open case uses this version.
                      </Td>
                    </Tr>
                  )}
                  {affected.data.items.map((a) => (
                    <Tr key={a.case_id}>
                      <Td>
                        <Link href={`/cases/${a.case_id}`}>Open case</Link>
                        <span className="block font-mono text-caption text-ink-muted">
                          {a.program_code} · assigned {utcMinute(a.assigned_at)}
                        </span>
                      </Td>
                      <Td>{caseStatusLabel(a.status)}</Td>
                      <Td>{a.has_attempt ? "At least one" : "None"}</Td>
                      <Td>
                        {a.has_attempt
                          ? availability === "ON_HOLD"
                            ? "Wait for the hold to be released, or cancel and submit again"
                            : "Cancel and submit again with a new reference"
                          : availability === "AVAILABLE"
                            ? "Nothing needed"
                            : availability === "ON_HOLD"
                              ? "Reassign to another survey, or wait for release"
                              : "Reassign to another survey"}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </TableCard>
          )}
        </section>
      )}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card className="flex flex-col gap-4 p-5" aria-labelledby="rw">
            <CardHeader id="rw" title={decided ? "What was reviewed" : "What you are approving"} />
            <DetailList>
              <DetailItem label="Checks">
                Passed
                {accepted.length > 0
                  ? ` · ${accepted.length} ${accepted.length === 1 ? "item" : "items"} accepted by the author`
                  : ""}
              </DetailItem>
              <DetailItem
                label={
                  first
                    ? "Changes"
                    : decided
                      ? "Changes from the version that was live then"
                      : "Changes since the live version"
                }
              >
                {first
                  ? decided
                    ? "First version: nothing was live before it."
                    : "First version: nothing is live yet."
                  : `${summary.added} added · ${summary.changed} changed · ${summary.removed} removed`}
              </DetailItem>
              <DetailItem label="Test only">
                {testOnly
                  ? "Yes. Synthetic configuration; it cannot be used for real customers."
                  : "Not confirmed. Do not approve; contact support."}
              </DetailItem>
              {paths && (
                <DetailItem label="Ways through the conversation">
                  {paths.path_count} · {paths.shortest_path_steps} to {paths.longest_path_steps}{" "}
                  questions asked
                </DetailItem>
              )}
              {pins.length > 0 && (
                <DetailItem label="Library modules and style used">
                  {pins.map((d) => `${pinName(d)} (version ${d.version_no})`).join(", ")}
                </DetailItem>
              )}
              <DetailItem label="Edited by">
                {[...new Set(evidence.flatMap((e) => e.authors))]
                  .map((a) => personLabel(a, me.principal_id, names))
                  .join(", ")}
              </DetailItem>
            </DetailList>
            {accepted.length > 0 && (
              <ValidationSummary findings={accepted} title="Items accepted by the author" />
            )}
          </Card>
          {ruleDoc && (
            <Card className="flex flex-col gap-3 p-5" aria-labelledby="rr">
              <CardHeader
                id="rr"
                title={`Rules in this version${rulesProgram ? ` · ${rulesProgram.title}` : ""}`}
              />
              <ol className="m-0 flex list-decimal flex-col gap-2 pl-5 text-body-sm">
                {ruleDoc.rules.map((r) => (
                  <li key={r.rule_id}>
                    <strong className="font-semibold">{r.name}</strong>
                    {r.enabled ? "" : " (switched off)"}: if {sentence(r.when, ruleFields)} → select{" "}
                    {surveyName(r.then.survey_code, surveyChoices)}.{" "}
                    {r.on_unknown === "SKIP"
                      ? "Skipped when information is missing."
                      : "If information is missing, the case waits for review."}
                  </li>
                ))}
              </ol>
              {ruleDoc.rules.length === 0 && (
                <p className="m-0 text-body-sm text-ink-secondary">This version has no rules.</p>
              )}
              <p className="m-0 text-body-sm">
                <strong className="font-semibold">Otherwise:</strong>{" "}
                {ruleDoc.default.action === "ASSIGN"
                  ? `select ${surveyName(ruleDoc.default.survey_code, surveyChoices)}.`
                  : "the case waits for a supervisor to assign a survey."}
              </p>
              {review.evidence.scenario_results.length > 0 && (
                <Table>
                  <caption className="pb-2 text-left text-small font-medium text-ink-2">
                    Test examples run when this version was submitted: what each should give, as its
                    author set it, and what the rules gave
                  </caption>
                  <thead>
                    <tr>
                      <Th>Test example</Th>
                      <Th>Should give</Th>
                      <Th>Gave</Th>
                      <Th>Result</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {review.evidence.scenario_results.map((s) => (
                      <Tr key={s.scenario_id}>
                        <Td>{s.name}</Td>
                        <Td>{expectedWords(s.expected as Expected, ruleDoc, surveyChoices)}</Td>
                        <Td>
                          {expectedWords(
                            (s.logical ?? s.actual) as Expected,
                            ruleDoc,
                            surveyChoices,
                          )}
                          {s.survey_status && s.survey_status !== "AVAILABLE" && (
                            <span className="block text-small text-ink-secondary">
                              This survey is {surveyStatusNote(s.survey_status)}: such a case waits
                              for assignment.
                            </span>
                          )}
                        </Td>
                        <Td>
                          <StatusPill tone={s.passed ? "success" : "danger"}>
                            {s.passed ? "Passes" : "Fails"}
                          </StatusPill>
                        </Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              )}
            </Card>
          )}
          <Card className="flex flex-col gap-4 p-5" aria-labelledby="rc">
            <CardHeader
              id="rc"
              title={
                isProgram
                  ? "Changes to the customer fields and program details"
                  : first
                    ? "What this first version contains"
                    : "Changes since the live version"
              }
            />
            {!diff?.data ? (
              <p className="m-0 text-body-sm text-ink-secondary">
                The comparison is not available for this item.
              </p>
            ) : (
              <DiffView
                entries={diff.data.entries as DiffEntry[]}
                summary={diff.data.summary}
                truncated={diff.data.truncated}
                beforeLabel={first ? "Before" : "Live version"}
                afterLabel={`Version ${review.version_no}`}
              />
            )}
          </Card>
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          {review.bundle.length > 0 && (
            <TableCard label="Parts of this release">
              <Table>
                <caption className="sr-only">Parts reviewed and made live together</caption>
                <thead>
                  <tr>
                    <Th>Part</Th>
                    <Th>Version</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {review.bundle.map((m) => (
                    <Tr key={m.version_id}>
                      <Td>{ARTEFACT_LABELS[m.artefact_type] ?? "Configuration"}</Td>
                      <Td>{m.version_no}</Td>
                      <Td>
                        <VersionStatusPill state={m.state} />
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </TableCard>
          )}
          <DisclosureGroup title="Technical details" summary="Identifiers for support and audit">
            <dl className="m-0 grid grid-cols-1 gap-2 font-mono text-caption text-ink-secondary">
              <div>
                <dt className="inline text-ink-muted">Review id: </dt>
                <dd className="m-0 inline break-all">{review.review_id}</dd>
              </div>
              <div>
                <dt className="inline text-ink-muted">Version id: </dt>
                <dd className="m-0 inline break-all">{review.version_id}</dd>
              </div>
              <div>
                <dt className="inline text-ink-muted">Content fingerprint: </dt>
                <dd className="m-0 inline break-all">{review.content_hash}</dd>
              </div>
              <div>
                <dt className="inline text-ink-muted">Checks version: </dt>
                <dd className="m-0 inline">{review.evidence.validation_report.linter_version}</dd>
              </div>
            </dl>
          </DisclosureGroup>
        </div>
      </div>
    </>
  );
}
