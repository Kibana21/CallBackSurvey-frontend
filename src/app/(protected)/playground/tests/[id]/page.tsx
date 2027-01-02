import Link from "next/link";
import { notFound } from "next/navigation";
import { AdvancedArea, type AdvancedQuery } from "@/components/playground/advanced";
import { Conversation } from "@/components/playground/conversation";
import { ConversationFlow } from "@/components/playground/conversation-flow";
import { TestSummary } from "@/components/playground/summary";
import { buttonVariants } from "@/components/ui/button";
import { Callout } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { StatusPill, Tag } from "@/components/ui/status";
import { LinkTabs } from "@/components/ui/tabs";
import { TestOnlyTag } from "@/components/version-status";
import { can } from "@/lib/permissions";
import { availabilityStatus, endingStatus, operationalNotice } from "@/lib/playground";
import { handleStatus, loadMe, requireSession } from "@/server/page-data";
import { getFlow, getSummary, getTest } from "@/server/playground-data";
import { UUID } from "@/server/studio-data";

/**
 * One test conversation: the conversation, its summary and the flow of the survey, as tabs of
 * the same page. The page is read from the service every time it is opened, so a reload or a
 * return later continues exactly where the conversation is.
 */
export default async function TestPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string } & AdvancedQuery>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  if (!UUID.test(id)) notFound();
  const session = await requireSession();
  const me = await loadMe(session);
  const token = session.accessToken;
  const found = await getTest(token, id);
  handleStatus(found.status);
  if (found.status === 404 || found.status === 422) notFound();
  if (!found.data) throw new Error("DEPENDENCY_UNAVAILABLE");
  const test = found.data;
  const canSeeFlow = can(me, "survey.read");
  const canAdvanced = can(me, "config.admin");
  const tab =
    sp.tab === "summary" ||
    (sp.tab === "flow" && canSeeFlow) ||
    (sp.tab === "advanced" && canAdvanced)
      ? sp.tab
      : "conversation";
  const availability = availabilityStatus(test.survey.operational_use);
  const base = `/playground/tests/${id}`;
  const ended = test.progress.status === "ENDED";
  const notice = operationalNotice(test.survey.operational_use);
  const status = endingStatus(test.how_it_ended);
  const [summary, flow] = await Promise.all([
    tab === "summary" ? getSummary(token, id) : Promise.resolve(null),
    tab === "flow" ? getFlow(token, test.survey.survey_version_id) : Promise.resolve(null),
  ]);
  return (
    <>
      <PageHeader
        title={test.survey.title}
        meta={
          <>
            <Tag>{test.survey.status_label}</Tag>
            <Tag>Version {test.survey.version_no}</Tag>
            <TestOnlyTag />
            {/* Beside the status, never instead of it: a published version can be on hold. */}
            {availability && (
              <StatusPill tone={availability.tone} className="whitespace-normal">
                {availability.label}
              </StatusPill>
            )}
            <StatusPill tone={status.tone} className="whitespace-normal">
              {status.label}
            </StatusPill>
          </>
        }
        description={`Test conversation · synthetic customer: ${test.customer.label}`}
      >
        <Link
          href={`/playground?version=${test.survey.survey_version_id}`}
          className={buttonVariants({ variant: "secondary" })}
        >
          Start a new test
        </Link>
      </PageHeader>
      {notice && (
        <Callout kind="error" role="note" title="Not for calls to customers.">
          {notice}
        </Callout>
      )}
      {test.version_unavailable_during_run && !notice && (
        <Callout kind="warning" role="note">
          This survey version was put on hold or withdrawn while the test was running. The test
          could continue; the version cannot be used for calls to customers.
        </Callout>
      )}
      <LinkTabs
        label="Parts of this test"
        items={[
          { href: base, label: "Conversation", active: tab === "conversation" },
          { href: `${base}?tab=summary`, label: "Summary", active: tab === "summary" },
          ...(canSeeFlow
            ? [{ href: `${base}?tab=flow`, label: "Conversation flow", active: tab === "flow" }]
            : []),
          // Only for the existing advanced permission; never opened unless chosen.
          ...(canAdvanced
            ? [
                {
                  href: `${base}?tab=advanced`,
                  label: "Advanced testing",
                  active: tab === "advanced",
                },
              ]
            : []),
        ]}
      />
      {tab === "conversation" && <Conversation key={test.turn_token} initial={test} />}
      {tab === "summary" &&
        (summary?.data ? (
          <TestSummary
            testId={id}
            summary={summary.data}
            survey={test.survey}
            canOpenStudio={canSeeFlow}
          />
        ) : (
          <Callout kind="error">
            The summary is temporarily unavailable. Reload the page to try again; the test itself is
            kept.
          </Callout>
        ))}
      {tab === "flow" &&
        (flow?.data ? (
          <ConversationFlow
            flow={flow.data}
            path={test.flow_path}
            ended={ended}
            ending={ended ? status.label : null}
          />
        ) : (
          <Callout kind="error">
            The conversation flow of this survey is temporarily unavailable. Reload the page to try
            again.
          </Callout>
        ))}
      {tab === "advanced" && canAdvanced && <AdvancedArea token={token} test={test} query={sp} />}
    </>
  );
}
