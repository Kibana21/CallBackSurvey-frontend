import Link from "next/link";
import { Tag } from "@/components/ui/status";
import { Table, TableCard, Td, Th, Tr } from "@/components/ui/table";
import { TestOnlyTag, VersionStatusPill } from "@/components/version-status";
import { KIND_LABELS } from "@/lib/studio";
import type { Artefact } from "@/server/studio-data";

/** The list every Studio workspace starts from: name, what is live, what is in progress. */
export function ArtefactTable({
  label,
  noun,
  items,
  href,
  showKind = false,
  unused,
}: {
  label: string;
  noun: string;
  items: Artefact[];
  href: (item: Artefact) => string;
  showKind?: boolean;
  /** Whether unused items are listed too, and the link that switches that. */
  unused?: { shown: boolean; href: string };
}) {
  return (
    <TableCard
      label={`${label} table`}
      footer={
        <>
          <span>
            Sorted by name
            {unused?.shown
              ? " · including unused items (every version discarded before going live)"
              : ""}
          </span>
          {unused && (
            <Link href={unused.href}>
              {unused.shown ? "Hide unused items" : "Show unused items"}
            </Link>
          )}
        </>
      }
    >
      <Table className="min-w-[760px]">
        <caption className="sr-only">{label}</caption>
        <thead>
          <tr>
            <Th>{noun}</Th>
            {showKind && <Th>Used as</Th>}
            <Th>Live</Th>
            <Th>In progress</Th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <Tr key={item.id}>
              <Td>
                <div className="flex flex-col items-start gap-1">
                  <Link href={href(item)} className="font-semibold no-underline hover:underline">
                    {item.title}
                  </Link>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-caption text-ink-muted">{item.code}</span>
                    <TestOnlyTag />
                  </span>
                </div>
              </Td>
              {showKind && <Td>{item.kind ? KIND_LABELS[item.kind] : "—"}</Td>}
              <Td>
                {item.active_version ? (
                  <span className="flex flex-wrap items-center gap-1.5">
                    <VersionStatusPill state={item.active_version.state} />
                    <Tag>Version {item.active_version.version_no}</Tag>
                  </span>
                ) : (
                  <span className="text-ink-muted">Not live yet</span>
                )}
              </Td>
              <Td>
                <div className="flex flex-col items-start gap-1.5">
                  {[item.candidate_version, item.draft_version].map(
                    (v) =>
                      v && (
                        <span key={v.version_id} className="flex flex-wrap items-center gap-1.5">
                          <VersionStatusPill state={v.state} />
                          <Tag>Version {v.version_no}</Tag>
                        </span>
                      ),
                  )}
                  {!item.candidate_version && !item.draft_version && (
                    <span className="text-ink-muted">
                      {item.active_version || !unused?.shown
                        ? "Nothing in progress"
                        : "Unused · draft discarded"}
                    </span>
                  )}
                </div>
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    </TableCard>
  );
}
