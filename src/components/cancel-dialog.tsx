"use client";

import { Ban } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { problemMessage } from "@/lib/problems";
import { bffPost, useCsrf } from "./csrf";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Callout } from "./ui/feedback";

// Structured reason codes only (contract CancelReasonCode; no free text in CP-02).
export const CANCEL_REASONS = [
  ["SOURCE_WITHDRAWN", "Withdrawn by the source"],
  ["DUPLICATE_REQUEST", "Duplicate request"],
  ["DATA_CORRECTION_RESUBMITTED", "Data correction (resubmitted with a new reference)"],
  ["CUSTOMER_REQUEST", "Customer request"],
  ["OPERATIONAL_ERROR", "Operational error"],
  ["SYNTHETIC_TEST_CLEANUP", "Synthetic test clean-up"],
  ["OTHER", "Other"],
] as const;

export function CancelDialog({ caseId, rowVersion }: { caseId: string; rowVersion: number }) {
  const csrf = useCsrf();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const reason = String(new FormData(ev.currentTarget).get("reason_code") ?? "");
    if (!reason) return setError("Choose a reason.");
    setBusy(true);
    const { status, data } = await bffPost(`/bff/cases/${caseId}/cancel`, csrf, {
      reason_code: reason,
      expected_row_version: rowVersion,
    });
    setBusy(false);
    if (status === 200 || status === 202) {
      dialog.current?.close();
      setNotice(
        status === 202
          ? "Cancellation requested. It completes when the live attempt ends."
          : "The case was cancelled.",
      );
      router.refresh();
      return;
    }
    setError(problemMessage(typeof data.code === "string" ? data.code : undefined));
  }

  return (
    <>
      {notice && <Callout kind="success">{notice}</Callout>}
      <Button
        variant="danger"
        onClick={() => {
          setError(null);
          dialog.current?.showModal();
        }}
      >
        <Ban aria-hidden="true" />
        Cancel case
      </Button>
      <Dialog
        dialogRef={dialog}
        titleId="cancel-title"
        title="Cancel this case?"
        description="Cancellation is recorded with its reason and audited. It cannot be undone."
        error={error}
        onSubmit={onSubmit}
        actions={
          <>
            <Button type="button" variant="secondary" onClick={() => dialog.current?.close()}>
              Keep case
            </Button>
            <Button type="submit" variant="danger-solid" disabled={busy}>
              {busy ? "Cancelling…" : "Confirm cancellation"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="cancel-reason" className="text-small font-medium text-ink-2">
            Reason
          </label>
          <select
            id="cancel-reason"
            name="reason_code"
            defaultValue=""
            required
            className="control"
          >
            <option value="" disabled>
              Choose a reason
            </option>
            {CANCEL_REASONS.map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </Dialog>
    </>
  );
}
