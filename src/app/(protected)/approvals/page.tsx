import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Callout, EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { Table, TableCard, Td, Th, Tr } from "@/components/ui/table";
import { LinkTabs } from "@/components/ui/tabs";
import { VersionStatusPill } from "@/components/version-status";
import type { components } from "@/lib/api/schema";
import { ARTEFACT_LABELS, personLabel, utcMinute } from "@/lib/labels";
import { can } from "@/lib/permissions";
import { backend } from "@/server/backend";
import { peopleNames } from "@/server/people";
import { handleStatus, loadMe, requireSession } from "@/server/page-data";

type Summary = components["schemas"]["ConfigurationReviewSummary"];

export default async function ApprovalsPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; cursor?: string }>;
}) {
  const sp = await searchParams;
  const decided = sp.view === "decided";
  const session = await requireSession();
  const me = await loadMe(session);
  const api = backend(session.accessToken);
  const page = (decision?: "PENDING" | "APPROVED") =>
    api.GET("/api/v1/configuration-reviews", {
      params: {
        query: {
          limit: 25,
          ...(decision ? { decision } : {}),
          ...(decided && sp.cursor ? { cursor: sp.cursor } : {}),
        },
      },
    });
  const first = await page(decided ? undefined : "PENDING");
  handleStatus(first.response.status);
  const approved = decided ? null : await page("APPROVED");
  const items: Summary[] = decided
    ? (first.data?.items ?? []).filter((i) => i.decision !== "PENDING")
    : [
        ...(first.data?.items ?? []),
        // Approved and not yet live: ready to be published.
        ...(approved?.data?.items ?? []).filter((i) => i.state === "APPROVED"),
      ];
  // Approved versions with no review record (set up before reviews existed) are still ready to
  // go live: list them so an approver can publish them.
  const ready =
    decided || !can(me, "program.read")
      ? null
      : await api.GET("/api/v1/programs", { params: { query: { limit: 100, state: "APPROVED" } } });
  const listed = new Set(items.map((i) => i.version_id));
  const unreviewed = (ready?.data?.items ?? []).filter(
    (p) => p.candidate_version?.state === "APPROVED" && !listed.has(p.candidate_version.version_id),
  );
  const names = peopleNames(items.map((i) => i.submitted_by));
  const failed = !first.data || (!decided && !approved?.data);
  return (
    <>
      <PageHeader
        title="Approvals"
        description="Versions waiting for review, and approved versions ready to go live. The person who edited a version cannot approve it."
      />
      <LinkTabs
        label="Approvals views"
        items={[
          { href: "/approvals", label: "To do", active: !decided },
          { href: "/approvals?view=decided", label: "Decided", active: decided },
        ]}
      />
      {first.response.status === 422 ? (
        <Callout kind="error">The page link is invalid.</Callout>
      ) : failed ? (
        <Callout kind="error">Approvals are temporarily unavailable.</Callout>
      ) : items.length + unreviewed.length === 0 ? (
        <EmptyState title={decided ? "Nothing has been decided yet." : "Nothing is waiting."}>
          {decided
            ? "Approved, returned and cancelled versions appear here."
            : "Versions appear here when an author submits them for approval."}
        </EmptyState>
      ) : (
        <TableCard
          label="Approvals table"
          footer={
            <>
              <span>Newest first</span>
              {decided && first.data?.next_cursor ? (
                <Link
                  className={buttonVariants({ variant: "secondary", size: "sm" })}
                  href={`?${new URLSearchParams({ view: "decided", cursor: first.data.next_cursor })}`}
                >
                  Next page
                </Link>
              ) : (
                <span>No more items</span>
              )}
            </>
          }
        >
          <Table className="min-w-[820px]">
            <caption className="sr-only">Approvals</caption>
            <thead>
              <tr>
                <Th>Item</Th>
                <Th>Type</Th>
                <Th>Status</Th>
                <Th>Sent</Th>
                <Th>
                  <span className="sr-only">Action</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <Tr key={i.review_id}>
                  <Td>
                    <div className="flex flex-col items-start gap-1">
                      <span className="font-semibold">{i.title}</span>
                      <span className="font-mono text-caption text-ink-muted">
                        {i.code} · version {i.version_no}
                      </span>
                    </div>
                  </Td>
                  <Td>
                    {i.artefact_type === "PROGRAM"
                      ? "Program release"
                      : (ARTEFACT_LABELS[i.artefact_type] ?? "Configuration")}
                  </Td>
                  <Td>
                    <VersionStatusPill state={i.state} />
                  </Td>
                  <Td>
                    <div className="flex flex-col">
                      <span>{personLabel(i.submitted_by, me.principal_id, names)}</span>
                      <span className="text-caption text-ink-muted">
                        {utcMinute(i.submitted_at)}
                      </span>
                    </div>
                  </Td>
                  <Td>
                    <Link href={`/approvals/${i.review_id}`}>
                      {i.state === "APPROVED"
                        ? "Publish"
                        : i.decision === "PENDING"
                          ? "Review"
                          : "Open"}
                      <span className="sr-only">
                        {" "}
                        {i.title} version {i.version_no}
                      </span>
                    </Link>
                  </Td>
                </Tr>
              ))}
              {unreviewed.map((p) => (
                <Tr key={p.program_id}>
                  <Td>
                    <div className="flex flex-col items-start gap-1">
                      <span className="font-semibold">{p.title}</span>
                      <span className="font-mono text-caption text-ink-muted">
                        {p.program_code} · version {p.candidate_version!.version_no}
                      </span>
                    </div>
                  </Td>
                  <Td>Program release</Td>
                  <Td>
                    <VersionStatusPill state="APPROVED" />
                  </Td>
                  <Td>
                    <span className="text-ink-muted">Approved at system setup</span>
                  </Td>
                  <Td>
                    <Link
                      href={`/setup/programs/${p.program_id}?version=${p.candidate_version!.version_id}`}
                    >
                      Publish
                      <span className="sr-only">
                        {" "}
                        {p.title} version {p.candidate_version!.version_no}
                      </span>
                    </Link>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </TableCard>
      )}
    </>
  );
}
