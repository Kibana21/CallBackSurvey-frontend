"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { problemMessage } from "@/lib/problems";
import { UserMinus } from "lucide-react";
import { bffPost, useCsrf } from "./csrf";
import { Button } from "./ui/button";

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
      <Button
        variant="danger"
        onClick={() => {
          setError(null);
          dialog.current?.showModal();
        }}
      >
        <UserMinus aria-hidden="true" />
        Revoke assignment
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby="revoke-title"
        className="m-auto w-[min(92vw,440px)] rounded-[var(--radius-panel)] border border-line bg-surface p-0 text-ink shadow-[var(--shadow-overlay)]"
      >
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4 p-6">
          <h2 id="revoke-title" className="m-0 text-[16px] font-semibold">
            Revoke this assignment?
          </h2>
          <p className="m-0 text-[13.5px] text-ink-secondary">
            The record is kept and the revocation is audited.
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
            <label htmlFor="revoke-reason" className="text-[12.5px] font-medium text-ink-2">
              Reason
            </label>
            <textarea
              id="revoke-reason"
              name="reason"
              maxLength={500}
              required
              className="control"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => dialog.current?.close()}>
              Cancel
            </Button>
            <Button type="submit" variant="danger-solid" disabled={busy}>
              {busy ? "Revoking…" : "Confirm revoke"}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
