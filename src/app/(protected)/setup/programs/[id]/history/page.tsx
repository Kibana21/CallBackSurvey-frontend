import Link from "next/link";
import { ProgramHeader } from "@/components/program/program-header";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { DiffView, type DiffEntry } from "@/components/ui/diff-view";
import { DisclosureGroup } from "@/components/ui/disclosure-group";
import { Callout, EmptyState } from "@/components/ui/feedback";
import { Table, TableCard, Td, Th, Tr } from "@/components/ui/table";
import { VersionStatusPill } from "@/components/version-status";
import { LIFECYCLE_COMMAND_LABELS, personLabel, utcMinute } from "@/lib/labels";
import { backend } from "@/server/backend";
import { peopleNames } from "@/server/people";
import { loadProgramView } from "@/server/program-data";

const UUID = /^[0-9a-f-]{36}$/i;

export default async function ProgramHistoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ cursor?: string; show?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const view = await loadProgramView(id);
  const api = backend(view.accessToken);
  const base = `/setup/programs/${view.program.program_id}`;
  const { data, response } = await api.GET("/api/v1/programs/{program_id}/versions", {
    params: {
      path: { program_id: view.program.program_id },
      query: { limit: 25, ...(sp.cursor ? { cursor: sp.cursor } : {}) },
    },
  });
  const versions = data?.items ?? [];
  const shown = versions.find((v) => v.version_id === sp.show && UUID.test(sp.show ?? ""));
  const previous = shown
    ? versions.find((v) => v.version_no < shown.version_no && v.state !== "ARCHIVED")
    : undefined;
  const params2 = shown ? { path: { version_id: shown.version_id } } : null;
  const [diff, events] = params2
    ? await Promise.all([
        api.GET("/api/v1/program-versions/{version_id}/diff", {
          params: { ...params2, query: previous ? { against: previous.version_id } : {} },
        }),
        api.GET("/api/v1/program-versions/{version_id}/lifecycle-events", {
          params: { ...params2, query: { limit: 100 } },
        }),
      ])
    : [null, null];
  const names = peopleNames([
    ...versions.flatMap((v) => [...v.authors, v.created_by]),
    ...(events?.data?.items ?? []).map((e) => e.actor_ref),
  ]);
  return (
    <>
      <ProgramHeader view={view} tab="history" />
      {response.status === 422 ? (
        <Callout kind="error">The page link is invalid.</Callout>
      ) : !data ? (
        <Callout kind="error">The history is temporarily unavailable.</Callout>
      ) : versions.length === 0 ? (
        <EmptyState title="No versions yet." />
      ) : (
        <TableCard
          label="Version history table"
          footer={
            <>
              <span>Newest first</span>
              {data.next_cursor ? (
                <Link
                  className={buttonVariants({ variant: "secondary", size: "sm" })}
                  href={`?${new URLSearchParams({ cursor: data.next_cursor })}`}
                >
                  Older versions
                </Link>
              ) : (
                <span>No older versions</span>
              )}
            </>
          }
        >
          <Table className="min-w-[860px]">
            <caption className="sr-only">Version history</caption>
            <thead>
              <tr>
                <Th>Version</Th>
                <Th>Status</Th>
                <Th>Edited by</Th>
                <Th>Live from</Th>
                <Th>What changed</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {versions.map((v) => (
                <Tr key={v.version_id}>
                  <Td className="font-semibold">{v.version_no}</Td>
                  <Td>
                    <VersionStatusPill state={v.state} />
                  </Td>
                  <Td>
                    {v.authors.length
                      ? v.authors.map((a) => personLabel(a, view.me.principal_id, names)).join(", ")
                      : personLabel(v.created_by, view.me.principal_id, names)}
                  </Td>
                  <Td>
                    {v.activated_at
                      ? `${utcMinute(v.activated_at)}${v.superseded_at ? ` to ${utcMinute(v.superseded_at)}` : ""}`
                      : "—"}
                  </Td>
                  <Td className="max-w-80 whitespace-normal">{v.change_note ?? "—"}</Td>
                  <Td>
                    <span className="flex flex-wrap gap-3">
                      <Link href={`${base}?version=${v.version_id}`}>Open</Link>
                      <Link
                        href={`${base}/history?show=${v.version_id}`}
                        aria-current={shown?.version_id === v.version_id ? "true" : undefined}
                      >
                        Changes
                      </Link>
                    </span>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </TableCard>
      )}
      {shown && (
        <Card className="flex flex-col gap-4 p-5" aria-labelledby="hc">
          <CardHeader
            id="hc"
            title={
              previous
                ? `What changed · version ${previous.version_no} → version ${shown.version_no}`
                : `What version ${shown.version_no} contains`
            }
          />
          {!diff?.data ? (
            <Callout kind="error">The comparison is temporarily unavailable.</Callout>
          ) : (
            <DiffView
              entries={diff.data.entries as DiffEntry[]}
              summary={diff.data.summary}
              truncated={diff.data.truncated}
              beforeLabel={previous ? `Version ${previous.version_no}` : "Before"}
              afterLabel={`Version ${shown.version_no}`}
            />
          )}
          <DisclosureGroup
            title="Full history of this version"
            summary={`${events?.data?.items.length ?? 0} recorded steps`}
          >
            <ol className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Recorded steps">
              {(events?.data?.items ?? []).map((e) => (
                <li key={e.event_id} className="flex flex-col gap-0.5 text-body-sm">
                  <strong className="font-semibold">
                    {LIFECYCLE_COMMAND_LABELS[e.command] ?? "Recorded step"}
                  </strong>
                  <span className="text-caption text-ink-muted">
                    {personLabel(e.actor_ref, view.me.principal_id, names)} ·{" "}
                    {utcMinute(e.occurred_at)}
                    {e.comment ? ` · “${e.comment}”` : ""}
                  </span>
                </li>
              ))}
            </ol>
          </DisclosureGroup>
          <DisclosureGroup title="Technical details" summary="Identifiers for support and audit">
            <dl className="m-0 grid grid-cols-1 gap-2 font-mono text-caption text-ink-secondary">
              <div>
                <dt className="inline text-ink-muted">Version id: </dt>
                <dd className="m-0 inline break-all">{shown.version_id}</dd>
              </div>
              <div>
                <dt className="inline text-ink-muted">Content fingerprint: </dt>
                <dd className="m-0 inline break-all">{shown.content_hash ?? "not fixed yet"}</dd>
              </div>
            </dl>
          </DisclosureGroup>
        </Card>
      )}
    </>
  );
}
