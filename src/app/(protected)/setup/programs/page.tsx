import Link from "next/link";
import { NewProgramDialog } from "@/components/program/new-program-dialog";
import { buttonVariants } from "@/components/ui/button";
import { Callout, EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { Tag } from "@/components/ui/status";
import { Table, TableCard, Td, Th, Tr } from "@/components/ui/table";
import { TestOnlyTag, VersionStatusPill } from "@/components/version-status";
import { can } from "@/lib/permissions";
import { backend } from "@/server/backend";
import { handleStatus, loadMe, requireSession } from "@/server/page-data";

export default async function ProgramsPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string }>;
}) {
  const sp = await searchParams;
  const session = await requireSession();
  const me = await loadMe(session);
  const { data, response } = await backend(session.accessToken).GET("/api/v1/programs", {
    params: { query: { limit: 25, ...(sp.cursor ? { cursor: sp.cursor } : {}) } },
  });
  handleStatus(response.status);
  const markets = [
    ...new Set(
      me.effective_permissions
        .filter((p) => p.permission === "program.edit")
        .flatMap((p) => p.scopes.flatMap((s) => s.market_codes ?? [])),
    ),
  ].sort();
  return (
    <>
      <PageHeader
        title="Programs"
        description="Each program is a kind of callback: the customer fields a sending system provides and how they are protected. Changes are drafted, approved by another person, then made live."
      >
        {can(me, "program.edit") && <NewProgramDialog markets={markets} />}
      </PageHeader>
      {response.status === 422 ? (
        <Callout kind="error">The page link is invalid.</Callout>
      ) : !data ? (
        <Callout kind="error">Programs are temporarily unavailable.</Callout>
      ) : data.items.length === 0 ? (
        <EmptyState title="No programs are visible in your scope.">
          {can(me, "program.edit")
            ? "Create the first program to define its customer fields."
            : "Ask a program owner to set one up."}
        </EmptyState>
      ) : (
        <TableCard
          label="Programs table"
          footer={
            <>
              <span>Sorted by program code</span>
              {data.next_cursor && (
                <Link
                  className={buttonVariants({ variant: "secondary", size: "sm" })}
                  href={`?${new URLSearchParams({ cursor: data.next_cursor })}`}
                >
                  Next page
                </Link>
              )}
            </>
          }
        >
          <Table className="min-w-[760px]">
            <caption className="sr-only">Programs</caption>
            <thead>
              <tr>
                <Th>Program</Th>
                <Th>Market</Th>
                <Th>Live</Th>
                <Th>In progress</Th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((p) => (
                <Tr key={p.program_id}>
                  <Td>
                    <div className="flex flex-col items-start gap-1">
                      <Link
                        href={`/setup/programs/${p.program_id}`}
                        className="font-semibold no-underline hover:underline"
                      >
                        {p.title}
                      </Link>
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-caption text-ink-muted">
                          {p.program_code}
                        </span>
                        {p.test_only && <TestOnlyTag />}
                      </span>
                    </div>
                  </Td>
                  <Td>{p.market_code}</Td>
                  <Td>
                    {p.active_version ? (
                      <span className="flex flex-wrap items-center gap-1.5">
                        <VersionStatusPill state={p.active_version.state} />
                        <Tag>Version {p.active_version.version_no}</Tag>
                      </span>
                    ) : (
                      <span className="text-ink-muted">Not live yet</span>
                    )}
                  </Td>
                  <Td>
                    <div className="flex flex-col items-start gap-1.5">
                      {[p.candidate_version, p.draft_version].map(
                        (v) =>
                          v && (
                            <span
                              key={v.version_id}
                              className="flex flex-wrap items-center gap-1.5"
                            >
                              <VersionStatusPill state={v.state} />
                              <Tag>Version {v.version_no}</Tag>
                            </span>
                          ),
                      )}
                      {!p.candidate_version && !p.draft_version && (
                        <span className="text-ink-muted">Nothing in progress</span>
                      )}
                    </div>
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
