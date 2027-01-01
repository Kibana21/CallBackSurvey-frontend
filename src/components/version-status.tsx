import { Lock } from "lucide-react";
import { Callout } from "@/components/ui/feedback";
import { StatusPill, Tag } from "@/components/ui/status";
import { isOnHold, isPublished, versionStatus } from "@/lib/labels";

/** Version status as text plus colour, in the author-facing vocabulary only. */
export function VersionStatusPill({
  state,
  availability,
}: {
  state: string;
  /** Surveys only. A hold does not change the version's status: it is shown beside it. */
  availability?: string | null;
}) {
  const s = versionStatus(state);
  if (!(isOnHold(availability) && isPublished(state)))
    return <StatusPill tone={s.tone}>{s.label}</StatusPill>;
  return (
    <>
      <StatusPill tone={s.tone}>{s.label}</StatusPill>
      <StatusPill tone="attention">On hold · not in use</StatusPill>
    </>
  );
}

export function TestOnlyTag() {
  return (
    <Tag>
      <Lock aria-hidden="true" className="size-3" />
      Test only
    </Tag>
  );
}

/** Banner on anything that is not a draft: it cannot be edited (FR-SUR-004). */
export function ReadOnlyBanner({
  state,
  versionNo,
  availability,
}: {
  state: string;
  versionNo: number;
  availability?: string | null;
}) {
  const held = isOnHold(availability) && isPublished(state);
  return (
    <Callout kind="info" role="note">
      <strong className="font-semibold">
        Version {versionNo} is {versionStatus(state).label.toLowerCase()}
        {held ? ", currently on hold," : ""} and cannot be edited.
      </strong>{" "}
      To change it, create a new draft from this version.
    </Callout>
  );
}

/** CP-03 approvals are approvals of synthetic, test-only configuration (AC-F004-070). */
export function SyntheticApprovalNotice() {
  return (
    <Callout kind="info" role="note">
      <strong className="font-semibold">Synthetic, test-only configuration.</strong> Approving or
      publishing here is not a production or compliance approval.
    </Callout>
  );
}
