import Link from "next/link";
import { notFound } from "next/navigation";
import { ConversationFlow } from "@/components/playground/conversation-flow";
import { buttonVariants } from "@/components/ui/button";
import { Callout } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { Tag } from "@/components/ui/status";
import { TestOnlyTag } from "@/components/version-status";
import { can } from "@/lib/permissions";
import { testProblem } from "@/lib/playground";
import { handleStatus, loadMe, requireSession } from "@/server/page-data";
import { getFlow } from "@/server/playground-data";
import { UUID } from "@/server/studio-data";

/** The conversation flow of one survey version, for anyone who may read the survey. */
export default async function FlowPage({ params }: { params: Promise<{ versionId: string }> }) {
  const { versionId } = await params;
  if (!UUID.test(versionId)) notFound();
  const session = await requireSession();
  const me = await loadMe(session);
  const flow = await getFlow(session.accessToken, versionId);
  handleStatus(flow.status);
  if (flow.status === 404 || flow.status === 422) notFound();
  return (
    <>
      <PageHeader
        title={flow.data ? flow.data.survey.title : "Conversation flow"}
        meta={
          flow.data && (
            <>
              <Tag>Version {flow.data.survey.version_no}</Tag>
              <TestOnlyTag />
            </>
          )
        }
        description="The whole conversation of this survey: what is said, what is asked and when, and how it can end."
      >
        {can(me, "call.test") && (
          <Link
            href={`/playground?version=${versionId}`}
            className={buttonVariants({ variant: "primary" })}
          >
            Test this conversation
          </Link>
        )}
      </PageHeader>
      {flow.data ? (
        <ConversationFlow flow={flow.data} />
      ) : (
        <Callout kind="error">
          {flow.code === "SURVEY_NOT_TESTABLE"
            ? testProblem("SURVEY_NOT_TESTABLE")
            : "The conversation flow is temporarily unavailable. Reload the page to try again."}
        </Callout>
      )}
    </>
  );
}
