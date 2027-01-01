import Link from "next/link";
import { notFound } from "next/navigation";
import { ContextFields } from "@/components/context-fields";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Callout } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { backend } from "@/server/backend";
import { handleStatus, requireSession } from "@/server/page-data";

export const dynamic = "force-dynamic";

/** Unmasked context: fetched server-side only on explicit request; audited by the backend. */
export default async function CaseContextPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireSession();
  const { data, response } = await backend(session.accessToken).GET(
    "/api/v1/callback-cases/{case_id}/context",
    { params: { path: { case_id: id } } },
  );
  handleStatus(response.status);
  if (response.status === 404 || response.status === 422) notFound();
  if (!data) throw new Error("DEPENDENCY_UNAVAILABLE");
  return (
    <>
      <PageHeader
        title="Full case context"
        description="Unmasked business context, rendered from the case's pinned program schema."
      >
        <Link href={`/cases/${id}`} className={buttonVariants({ variant: "secondary" })}>
          Back to case
        </Link>
      </PageHeader>
      <Callout kind="info" role="note">
        Your access to this context has been recorded in the audit log.
      </Callout>
      <Card className="pb-3 pt-5">
        <ContextFields fields={data.fields} caption="Business context (unmasked)" />
      </Card>
    </>
  );
}
