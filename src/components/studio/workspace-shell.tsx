"use client";

import { CircleAlert, CircleCheck, Play, Save } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode, type RefObject } from "react";
import { bffPost, useCsrf } from "@/components/csrf";
import { VersionActions } from "@/components/program/version-actions";
import { PublishVersion } from "@/components/review-actions";
import { ReleaseHold, RetireVersion, StopUsingVersion } from "@/components/version-governance";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/feedback";
import { PageHeader } from "@/components/ui/page";
import { Tag } from "@/components/ui/status";
import { TabList } from "@/components/ui/tab-list";
import { ValidationSummary } from "@/components/ui/validation-summary";
import { ReadOnlyBanner, TestOnlyTag, VersionStatusPill } from "@/components/version-status";
import type { Finding, Names } from "@/lib/findings";
import { isPublished, isWithdrawn } from "@/lib/labels";
import { problemMessage } from "@/lib/problems";
import { useCompactScreen, useUnsavedGuard } from "@/lib/unsaved";

export type ShellVersion = {
  version_id: string;
  version_no: number;
  state: string;
  row_version: number;
  /** Surveys only: whether the version is on hold or withdrawn, and the hold in force. */
  availability?: string;
  hold?: { reason: string; comment: string; by: string; at: string } | null;
  reviewId?: string | null;
};
export type Access = { canEdit: boolean; canPublish: boolean };

// Saving reloads the workspace from what the server stored; the confirmation is carried across.
let justSaved: string | null = null;

/**
 * The frame every Studio workspace shares (survey, library module, conversation style): title
 * and status, the three author actions (Save draft, Preview, Submit for approval), the checks,
 * and the tabs. Authors never manage states by hand.
 */
export function WorkspaceShell<T extends string>({
  kind,
  noun,
  artefactId,
  title,
  subtitle,
  version,
  hasDraft,
  access,
  findings,
  names,
  onFinding,
  dirty,
  body,
  home,
  tabs,
  tab,
  onTab,
  previewTab,
  saverRef,
  extraActions,
  children,
}: {
  kind: "survey" | "module" | "style";
  noun: string;
  artefactId: string;
  title: string;
  subtitle: ReactNode;
  version: ShellVersion;
  hasDraft: boolean;
  access: Access;
  findings: Finding[];
  names?: Names;
  onFinding?: (f: Finding) => void;
  dirty: boolean;
  /** The save request for the current content (the draft is saved as a whole). */
  body: () => Record<string, unknown>;
  home: string;
  tabs: { id: T; label: string }[];
  tab: T;
  onTab: (id: T) => void;
  previewTab?: T;
  /** Lets a tab offer "Save and preview": it receives this workspace's own save. */
  saverRef?: RefObject<(() => Promise<boolean>) | null>;
  /** Optional links beside the author actions (for example "Test conversation"). */
  extraActions?: ReactNode;
  children: ReactNode;
}) {
  const csrf = useCsrf();
  const router = useRouter();
  const compact = useCompactScreen();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(() => {
    const saved = justSaved === version.version_id;
    justSaved = null;
    return saved ? "Draft saved." : null;
  });
  const [showChecks, setShowChecks] = useState(false);
  useUnsavedGuard(dirty);
  const draft = version.state === "DRAFT";
  const published = isPublished(version.state);
  const editable = draft && access.canEdit && !compact;
  const base = `/bff/studio-versions/${kind}/${version.version_id}`;
  const errors = findings.filter((f) => f.severity === "E");
  const warnings = findings.filter((f) => f.severity === "W");
  const listed = findings.filter((f) => f.code !== "SUR-027");

  async function save() {
    setBusy(true);
    setError(null);
    const { status, data } = await bffPost(base, csrf, body());
    setBusy(false);
    if (status === 200) {
      justSaved = version.version_id;
      setNotice("Draft saved.");
      router.refresh();
      return true;
    }
    setNotice(null);
    setError(
      data.code === "VERSION_CONFLICT"
        ? "Someone else saved this draft while you were editing. Reload the page to see their version; your unsaved changes will be lost."
        : status === 413
          ? "This draft is too large to save. Remove some content."
          : problemMessage(typeof data.code === "string" ? data.code : undefined),
    );
    return false;
  }
  useEffect(() => {
    if (saverRef) saverRef.current = save;
  });

  return (
    <>
      <PageHeader
        title={title}
        meta={
          <>
            <VersionStatusPill state={version.state} availability={version.availability} />
            <Tag>Version {version.version_no}</Tag>
            <TestOnlyTag />
          </>
        }
        description={subtitle}
      >
        {extraActions}
        {editable && (
          <>
            <Button
              type="button"
              variant="ghost"
              aria-expanded={showChecks}
              onClick={() => setShowChecks((v) => !v)}
            >
              {errors.length > 0 ? (
                <CircleAlert aria-hidden="true" className="text-danger" />
              ) : (
                <CircleCheck aria-hidden="true" className="text-success" />
              )}
              {dirty
                ? "Save to re-check"
                : errors.length > 0
                  ? `${errors.length} ${errors.length === 1 ? "thing" : "things"} to fix`
                  : warnings.length > 0
                    ? `${warnings.length} to review`
                    : "All checks passed"}
            </Button>
            {previewTab && (
              <Button type="button" variant="secondary" onClick={() => onTab(previewTab)}>
                <Play aria-hidden="true" />
                Preview
              </Button>
            )}
            <Button type="button" variant="secondary" onClick={save} disabled={busy || !dirty}>
              <Save aria-hidden="true" />
              {busy ? "Saving…" : "Save draft"}
            </Button>
          </>
        )}
        <VersionActions
          programId={artefactId}
          versionId={version.version_id}
          versionNo={version.version_no}
          state={version.state}
          rowVersion={version.row_version}
          canEdit={access.canEdit}
          hasDraft={hasDraft}
          names={names}
          saveFirst={save}
          target={{
            base,
            draftPath: `/bff/studio/${kind}/${artefactId}/versions`,
            draftBody: { based_on_version_id: version.version_id },
            draftHref: home,
            home,
            noun,
          }}
        />
        {version.state === "APPROVED" && access.canPublish && (
          <PublishVersion
            versionId={version.version_id}
            rowVersion={version.row_version}
            base={base}
          />
        )}
        {access.canPublish && !compact && kind === "survey" && published && (
          <>
            {version.availability === "ON_HOLD" ? (
              <ReleaseHold base={base} />
            ) : (
              <StopUsingVersion base={base} rowVersion={version.row_version} />
            )}
          </>
        )}
        {access.canPublish &&
          !compact &&
          (published || version.state === "APPROVED") &&
          version.availability !== "ON_HOLD" && (
            <RetireVersion base={base} rowVersion={version.row_version} noun={noun} />
          )}
      </PageHeader>
      {version.hold && (
        <Callout kind="warning" role="note">
          <strong className="font-semibold">
            On hold since {version.hold.at} by {version.hold.by}
          </strong>{" "}
          · {version.hold.reason} · “{version.hold.comment}” New cases that would receive this
          survey wait for review, and no call can start with this version.
          {version.reviewId && (
            <>
              {" "}
              <Link className="underline" href={`/approvals/${version.reviewId}`}>
                See the cases it affects
              </Link>
              .
            </>
          )}
        </Callout>
      )}
      {isWithdrawn(version.availability) && (
        <Callout kind="warning" role="note">
          <strong className="font-semibold">This version was withdrawn.</strong> It is never given
          to a new case and no call can start with it. Its content is kept for the record.
          {version.reviewId && (
            <>
              {" "}
              <Link className="underline" href={`/approvals/${version.reviewId}`}>
                See the cases it affects
              </Link>
              .
            </>
          )}
        </Callout>
      )}
      {compact && draft && access.canEdit && (
        <Callout kind="info" role="note">
          This {noun} is shown read-only on a small screen. Use a wider screen to edit it.
        </Callout>
      )}
      {error && <Callout kind="error">{error}</Callout>}
      {notice && !dirty && <Callout kind="success">{notice}</Callout>}
      {!draft && (
        <ReadOnlyBanner
          state={version.state}
          versionNo={version.version_no}
          availability={version.availability}
        />
      )}
      {draft && !access.canEdit && (
        <Callout kind="info" role="note">
          <strong className="font-semibold">You can view this draft but not change it.</strong> Only
          an author can edit it and submit it for approval.
        </Callout>
      )}
      {(showChecks || (!editable && draft)) && listed.length > 0 && (
        <ValidationSummary
          findings={listed}
          names={names}
          onActivate={onFinding}
          reader={!editable}
          title="Checks on this draft"
          note={
            editable
              ? "Choose an item to go to it. Items marked “Needs your acceptance” do not block you: you confirm them when you choose Submit for approval."
              : undefined
          }
        />
      )}
      {showChecks && listed.length === 0 && (
        <Callout kind="success">All checks passed. Nothing needs your attention.</Callout>
      )}
      <TabList
        label={`${title} sections`}
        idPrefix="ws"
        tabs={tabs}
        active={tab}
        onChange={onTab}
      />
      {children}
    </>
  );
}
