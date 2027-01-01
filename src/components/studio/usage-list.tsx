import Link from "next/link";
import { EmptyState } from "@/components/ui/feedback";
import { Tag } from "@/components/ui/status";
import { Table, TableCard, Td, Th, Tr } from "@/components/ui/table";
import { VersionStatusPill } from "@/components/version-status";

export type Usage = {
  survey_id: string;
  survey_code: string;
  survey_version_id: string;
  version_no: number;
  state: string;
  alias: string | null;
};

/** Where a module or conversation style version is used: the survey versions that pin it. */
export function UsageList({
  items,
  noun,
  versionNo,
}: {
  items: Usage[];
  noun: string;
  versionNo: number;
}) {
  if (items.length === 0)
    return (
      <EmptyState title={`No survey uses version ${versionNo} of this ${noun}.`}>
        A survey pins the exact version it uses. Publishing a newer version changes no survey: each
        survey is updated by its author when they choose.
      </EmptyState>
    );
  return (
    <TableCard label="Where used table" footer={<span>Surveys that use version {versionNo}</span>}>
      <Table className="min-w-[560px]">
        <caption className="sr-only">Surveys that use this version</caption>
        <thead>
          <tr>
            <Th>Survey</Th>
            <Th>Survey version</Th>
            <Th>Status</Th>
          </tr>
        </thead>
        <tbody>
          {items.map((u) => (
            <Tr key={`${u.survey_version_id}-${u.alias}`}>
              <Td>
                <Link
                  href={`/studio/surveys/${u.survey_id}?version=${u.survey_version_id}`}
                  className="font-mono text-small font-semibold no-underline hover:underline"
                >
                  {u.survey_code}
                </Link>
              </Td>
              <Td>
                <Tag>Version {u.version_no}</Tag>
              </Td>
              <Td>
                <VersionStatusPill state={u.state} />
              </Td>
            </Tr>
          ))}
        </tbody>
      </Table>
    </TableCard>
  );
}
