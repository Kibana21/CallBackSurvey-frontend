import Link from "next/link";
import { TestSetup, type SurveyOption } from "@/components/playground/test-setup";
import { Card, SectionLabel } from "@/components/ui/card";
import { Callout, EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { LocalTime } from "@/components/ui/local-time";
import { StatusPill } from "@/components/ui/status";
import { Table, TableCard, Td, Th, Tr } from "@/components/ui/table";
import { can } from "@/lib/permissions";
import {
  listedGroup,
  recentStatus,
  SURVEY_GROUP_ORDER,
  surveyGroup,
  testProblem,
} from "@/lib/playground";
import { handleStatus, loadMe, requireSession } from "@/server/page-data";
import { getCustomers, listTests } from "@/server/playground-data";
import { listArtefacts, loadProgramVersion, UUID } from "@/server/studio-data";

/**
 * Conversation Playground: try a survey as a conversation, playing the customer. The survey
 * list, the saved synthetic customers and every conversation come from the service.
 */
export default async function PlaygroundPage({
  searchParams,
}: {
  searchParams: Promise<{ version?: string }>;
}) {
  const sp = await searchParams;
  const session = await requireSession();
  const me = await loadMe(session);
  const token = session.accessToken;
  const canStart = can(me, "call.test");
  const canSeeFlow = can(me, "survey.read");
  if (!canStart && !canSeeFlow) handleStatus(403);
  const versionId = sp.version && UUID.test(sp.version) ? sp.version : null;
  const [{ status, items }, recent, customers] = await Promise.all([
    canSeeFlow ? listArtefacts(token, "survey") : Promise.resolve({ status: 200, items: [] }),
    canStart ? listTests(token) : Promise.resolve(null),
    versionId && canStart ? getCustomers(token, versionId) : Promise.resolve(null),
  ]);
  handleStatus(status);
  const surveys: SurveyOption[] = items
    .flatMap((s) =>
      [s.active_version, s.candidate_version, s.draft_version]
        .filter((v) => v !== null)
        .map((v) => ({
          versionId: v.version_id,
          label: `${s.title} · Version ${v.version_no}`,
          group: surveyGroup(v.state),
        })),
    )
    .sort(
      (a, b) =>
        SURVEY_GROUP_ORDER.indexOf(a.group) - SURVEY_GROUP_ORDER.indexOf(b.group) ||
        a.label.localeCompare(b.label),
    );
  // Opened from a survey (or for a version that is no longer current): it is listed too.
  if (versionId && customers?.data && !surveys.some((s) => s.versionId === versionId))
    surveys.unshift({
      versionId,
      label: `${customers.data.survey.title} · Version ${customers.data.survey.version_no}`,
      group: listedGroup(customers.data.survey),
    });
  const program = customers?.data
    ? await loadProgramVersion(token, customers.data.program.program_version_id)
    : null;
  // Why the chosen survey cannot be tested, in words and with what to do next.
  const problem =
    versionId && customers && !customers.data
      ? customers.status === 404
        ? "This survey version could not be found. Choose a survey from the list."
        : customers.status === 409 || customers.status === 422
          ? testProblem("SURVEY_NOT_TESTABLE")
          : "This survey is temporarily unavailable. Try again in a moment."
      : null;
  const tests = recent?.data?.items ?? [];
  return (
    <>
      <PageHeader
        title="Conversation Playground"
        description="Try a survey as a conversation before it is used with customers. You play the customer."
      />
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Card className="flex min-w-0 flex-col gap-4 p-5" aria-labelledby="pg-start">
          <SectionLabel id="pg-start">{canStart ? "Start a test" : "Choose a survey"}</SectionLabel>
          {status !== 200 ? (
            <Callout kind="error">
              Surveys are temporarily unavailable. Try again in a moment.
            </Callout>
          ) : surveys.length === 0 ? (
            <EmptyState
              title="There is no survey to test yet."
              action={canSeeFlow ? <Link href="/studio">Open Survey Studio</Link> : undefined}
            >
              Create a survey in Survey Studio first. It can be tested as soon as it has no items
              left to fix.
            </EmptyState>
          ) : (
            <TestSetup
              key={versionId ?? "none"}
              surveys={surveys}
              versionId={versionId}
              customers={customers?.data ?? null}
              problem={problem}
              programSchema={program?.input_schema ?? null}
              canStart={canStart}
              canSeeFlow={canSeeFlow}
              canAdvanced={canStart && can(me, "config.admin")}
            />
          )}
        </Card>
        {canStart && (
          <div className="flex min-w-0 flex-col gap-4">
            {recent && !recent.data ? (
              <Callout kind="error">Your recent tests are temporarily unavailable.</Callout>
            ) : tests.length === 0 ? (
              <EmptyState title="You have not run a test yet.">
                Choose a survey and a synthetic customer, then start the conversation. Your tests
                are listed here so you can come back to them.
              </EmptyState>
            ) : (
              <TableCard
                label="Your recent tests"
                footer={
                  <span>
                    Your {tests.length === 1 ? "latest test" : `latest ${tests.length} tests`}. Only
                    you see your tests.
                  </span>
                }
              >
                <Table>
                  <caption className="sr-only">Your recent tests</caption>
                  <thead>
                    <tr>
                      <Th>Your recent tests</Th>
                      <Th>Status</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {tests.map((t) => {
                      const s = recentStatus(t.ended, t.completed, t.how_it_ended_label);
                      return (
                        <Tr key={t.test_id}>
                          <Td>
                            <Link
                              href={`/playground/tests/${t.test_id}${t.ended ? "?tab=summary" : ""}`}
                            >
                              {t.survey.title}
                            </Link>
                            <span className="block text-small text-ink-secondary">
                              Version {t.survey.version_no} · Customer: {t.customer.label}
                            </span>
                            <span className="block text-small text-ink-muted">
                              Started <LocalTime value={t.started_at} />
                            </span>
                          </Td>
                          <Td>
                            <StatusPill tone={s.tone} className="whitespace-normal">
                              {s.label}
                            </StatusPill>
                            <span className="mt-1 block text-small text-ink-muted">
                              {t.ended ? "Open the summary" : "Continue the conversation"}
                            </span>
                          </Td>
                        </Tr>
                      );
                    })}
                  </tbody>
                </Table>
              </TableCard>
            )}
            <Callout kind="info" role="note">
              You can also open a test from a survey in Survey Studio with{" "}
              <strong className="font-semibold">Test conversation</strong>. The survey is then
              already chosen.
            </Callout>
          </div>
        )}
      </div>
    </>
  );
}
