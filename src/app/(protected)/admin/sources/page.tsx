import { Plus } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { Callout, EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { StatusPill, Tag } from "@/components/ui/status";
import { Table, TableCard, Td, Th, Tr } from "@/components/ui/table";
import { can } from "@/lib/permissions";
import { backend } from "@/server/backend";
import { handleStatus, loadMe, requireSession } from "@/server/page-data";

export default async function SourcesPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string }>;
}) {
  const sp = await searchParams;
  const session = await requireSession();
  const me = await loadMe(session);
  const { data, response } = await backend(session.accessToken).GET("/api/v1/sources", {
    params: { query: { limit: 25, ...(sp.cursor ? { cursor: sp.cursor } : {}) } },
  });
  handleStatus(response.status);
  return (
    <>
      <PageHeader
        title="Source systems"
        description="Systems allowed to submit callback requests, and the program/market pairs each may use. No secrets are stored."
      >
        {can(me, "source.admin") && (
          <Link className={buttonVariants()} href="/admin/sources/new">
            <Plus aria-hidden="true" />
            Register source
          </Link>
        )}
      </PageHeader>
      {!data ? (
        <Callout kind="error">Sources are temporarily unavailable.</Callout>
      ) : data.items.length === 0 ? (
        <EmptyState title="No sources are visible in your scope." />
      ) : (
        <TableCard
          label="Source systems table"
          footer={
            <>
              <span>Sorted by source code</span>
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
          <Table className="min-w-[860px]">
            <caption className="sr-only">Source systems</caption>
            <thead>
              <tr>
                <Th>Code</Th>
                <Th>Type</Th>
                <Th>Status</Th>
                <Th>Machine client</Th>
                <Th>Program grants</Th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((s) => (
                <Tr key={s.source_id}>
                  <Td>
                    <div className="flex flex-col items-start gap-1">
                      <Link
                        href={`/admin/sources/${s.source_id}`}
                        className="font-mono text-[12.5px] font-semibold no-underline hover:underline"
                      >
                        {s.source_code}
                      </Link>
                      {s.is_synthetic && <Tag>Synthetic</Tag>}
                    </div>
                  </Td>
                  <Td>
                    <Tag>{s.source_type === "API" ? "API" : "Manual"}</Tag>
                  </Td>
                  <Td>
                    <StatusPill tone={s.active ? "success" : "danger"}>
                      {s.active ? "Active" : "Disabled"}
                    </StatusPill>
                  </Td>
                  <Td className="font-mono text-[12px] text-ink-secondary">
                    {s.identity_binding?.client_id ?? "—"}
                  </Td>
                  <Td>
                    <div className="flex flex-wrap gap-1.5">
                      {s.program_grants.length === 0 ? (
                        <span className="text-ink-muted">None</span>
                      ) : (
                        s.program_grants.map((g) => (
                          <Tag key={`${g.program_code}/${g.market_code}`} className="font-mono">
                            {g.program_code}/{g.market_code}
                          </Tag>
                        ))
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
