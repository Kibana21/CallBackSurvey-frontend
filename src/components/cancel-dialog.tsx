"use client";

import { Ban } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { problemMessage } from "@/lib/problems";
import { bffPost, useCsrf } from "./csrf";
import { Button } from "./ui/button";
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
      <dialog
        ref={dialog}
        aria-labelledby="cancel-title"
        className="m-auto w-[min(92vw,460px)] rounded-[var(--radius-panel)] border border-line bg-surface p-0 text-ink shadow-[var(--shadow-overlay)]"
      >
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4 p-6">
          <h2 id="cancel-title" className="m-0 text-[16px] font-semibold">
            Cancel this case?
          </h2>
          <p className="m-0 text-[13.5px] text-ink-secondary">
            Cancellation is recorded with its reason and audited. It cannot be undone.
          </p>
          {error && (
            <p
              role="alert"
              className="m-0 rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-[13px] font-medium text-danger-deep"
            >
              {error}
            </p>
          )}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="cancel-reason" className="text-[12.5px] font-medium text-ink-2">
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
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => dialog.current?.close()}>
              Keep case
            </Button>
            <Button type="submit" variant="danger-solid" disabled={busy}>
              {busy ? "Cancelling…" : "Confirm cancellation"}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
