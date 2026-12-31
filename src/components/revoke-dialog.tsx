"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { problemMessage } from "@/lib/problems";
import { bffPost, useCsrf } from "./csrf";

export function RevokeDialog({
  assignmentId,
  rowVersion,
}: {
  assignmentId: string;
  rowVersion: number;
}) {
  const csrf = useCsrf();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const reason = String(new FormData(ev.currentTarget).get("reason") ?? "").trim();
    if (!reason) return setError("Enter a reason for revoking.");
    setBusy(true);
    const { status, data } = await bffPost(`/bff/role-assignments/${assignmentId}/revoke`, csrf, {
      reason,
      expected_row_version: rowVersion,
    });
    setBusy(false);
    if (status === 200) {
      dialog.current?.close();
      router.refresh();
      return;
    }
    setError(problemMessage(typeof data.code === "string" ? data.code : undefined));
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          dialog.current?.showModal();
        }}
      >
        Revoke assignment
      </button>
      <dialog ref={dialog} aria-labelledby="revoke-title">
        <form onSubmit={onSubmit} noValidate>
          <h2 id="revoke-title">Revoke this assignment?</h2>
          <p>The record is kept and the revocation is audited.</p>
          {error && (
            <p role="alert" className="status status-error">
              {error}
            </p>
          )}
          <label htmlFor="revoke-reason">Reason</label>
          <textarea id="revoke-reason" name="reason" maxLength={500} required />
          <div className="actions">
            <button type="submit" disabled={busy}>
              {busy ? "Revoking…" : "Confirm revoke"}
            </button>
            <button type="button" onClick={() => dialog.current?.close()}>
              Cancel
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
