import Link from "next/link";
import { Callout, EmptyState } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { Tag } from "@/components/ui/status";
import { Table, TableCard, Td, Th, Tr } from "@/components/ui/table";
import { TestOnlyTag, VersionStatusPill } from "@/components/version-status";
import { backend } from "@/server/backend";
import { handleStatus, loadMe, requireSession } from "@/server/page-data";

/** Survey selection home: one set of rules per program. */
export default async function SelectionPage() {
  const session = await requireSession();
  await loadMe(session);
  const { data, response } = await backend(session.accessToken).GET("/api/v1/programs", {
    params: { query: { limit: 100 } },
  });
  handleStatus(response.status);
  const items = data?.items ?? [];
  return (
    <>
      <PageHeader
        title="Survey selection"
        description="The rules that decide which survey a new callback case receives. Each program has its own rules."
      />
      {!data ? (
        <Callout kind="error">Survey selection is temporarily unavailable.</Callout>
      ) : items.length === 0 ? (
        <EmptyState title="No programs yet.">
          Survey selection belongs to a program. Create a program in Program setup first.
        </EmptyState>
      ) : (
        <TableCard label="Programs table" footer={<span>Sorted by name</span>}>
          <Table className="min-w-[640px]">
            <caption className="sr-only">Programs and their survey selection</caption>
            <thead>
              <tr>
                <Th>Program</Th>
                <Th>Program version in use</Th>
              </tr>
            </thead>
            <tbody>
              {items.map((p) => (
                <Tr key={p.program_id}>
                  <Td>
                    <div className="flex flex-col items-start gap-1">
                      <Link
                        href={`/selection/${p.program_id}`}
                        className="font-semibold no-underline hover:underline"
                      >
                        {p.title}
                      </Link>
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-caption text-ink-muted">
                          {p.program_code}
                        </span>
                        <TestOnlyTag />
                      </span>
                    </div>
                  </Td>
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
                </Tr>
              ))}
            </tbody>
          </Table>
        </TableCard>
      )}
    </>
  );
}
