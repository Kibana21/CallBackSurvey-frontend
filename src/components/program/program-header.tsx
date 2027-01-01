import Link from "next/link";
import { VersionActions } from "@/components/program/version-actions";
import { PublishVersion } from "@/components/review-actions";
import { RetireVersion } from "@/components/version-governance";
import { Callout } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { Tag } from "@/components/ui/status";
import { LinkTabs } from "@/components/ui/tabs";
import { ReadOnlyBanner, TestOnlyTag, VersionStatusPill } from "@/components/version-status";
import { canBeRetired } from "@/lib/labels";
import { can } from "@/lib/permissions";
import type { ProgramView } from "@/server/program-data";

export type ProgramTab = "overview" | "fields" | "calculated" | "history";

/** Header shared by the Program setup tabs: status, version, author actions, tabs, banners. */
export function ProgramHeader({ view, tab }: { view: ProgramView; tab: ProgramTab }) {
  const { program, version, me } = view;
  const base = `/setup/programs/${program.program_id}`;
  const draft = program.draft_version;
  const candidate = program.candidate_version;
  const pinned = version && version.version_id !== draft?.version_id && tab !== "history";
  const query = pinned ? `?version=${version.version_id}` : "";
  return (
    <>
      <PageHeader
        title={program.title}
        meta={
          version && (
            <>
              <VersionStatusPill state={version.state} />
              <Tag>Version {version.version_no}</Tag>
              <TestOnlyTag />
            </>
          )
        }
        description={
          <span className="font-mono text-small">
            {program.program_code} · {program.market_code}
          </span>
        }
      >
        {version && (
          <VersionActions
            programId={program.program_id}
            versionId={version.version_id}
            versionNo={version.version_no}
            state={version.state}
            rowVersion={version.row_version}
            canEdit={can(me, "program.edit")}
            hasDraft={draft !== null}
          />
        )}
        {version && version.state === "APPROVED" && can(me, "survey.activate") && (
          <PublishVersion versionId={version.version_id} rowVersion={version.row_version} />
        )}
        {version && canBeRetired(version.state) && can(me, "survey.activate") && (
          <RetireVersion
            base={`/bff/program-versions/${version.version_id}`}
            rowVersion={version.row_version}
            noun="program"
          />
        )}
      </PageHeader>
      <LinkTabs
        label="Program setup sections"
        items={[
          { href: `${base}${query}`, label: "Overview", active: tab === "overview" },
          { href: `${base}/fields${query}`, label: "Customer fields", active: tab === "fields" },
          {
            href: `${base}/calculated${query}`,
            label: "Calculated fields",
            active: tab === "calculated",
          },
          { href: `${base}/history`, label: "History", active: tab === "history" },
        ]}
      />
      {version && version.state === "DRAFT" && !can(me, "program.edit") && tab !== "history" && (
        <Callout kind="info" role="note">
          <strong className="font-semibold">You can view this draft but not change it.</strong> Only
          a program author can edit it and submit it for approval.
          {can(me, "survey.approve")
            ? " As an approver you will find it in Approvals once the author has submitted it."
            : ""}
        </Callout>
      )}
      {version && version.state !== "DRAFT" && tab !== "history" && (
        <ReadOnlyBanner state={version.state} versionNo={version.version_no} />
      )}
      {version && candidate && version.version_id !== candidate.version_id && (
        <Callout kind="warning" role="note">
          <strong className="font-semibold">
            Version {candidate.version_no} is{" "}
            {candidate.state === "APPROVED"
              ? "approved and waiting to go live"
              : "waiting for approval"}
            .
          </strong>{" "}
          Another version cannot be submitted until an approver{" "}
          {candidate.state === "APPROVED" ? "publishes it" : "decides on it"} in Approvals.{" "}
          <Link href={`${base}?version=${candidate.version_id}`}>
            Open version {candidate.version_no}
          </Link>
        </Callout>
      )}
      {version && draft && version.version_id !== draft.version_id && tab !== "history" && (
        <Callout kind="info" role="note">
          A draft (version {draft.version_no}) is in progress.{" "}
          <Link href={tab === "fields" ? `${base}/fields` : base}>Open the draft</Link>
        </Callout>
      )}
    </>
  );
}
