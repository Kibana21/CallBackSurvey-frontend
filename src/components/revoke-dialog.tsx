"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { problemMessage } from "@/lib/problems";
import { UserMinus } from "lucide-react";
import { bffPost, useCsrf } from "./csrf";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";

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
      <Dialog
        dialogRef={dialog}
        titleId="revoke-title"
        title="Revoke this assignment?"
        description="The record is kept and the revocation is audited."
        error={error}
        onSubmit={onSubmit}
        size="sm"
        actions={
          <>
            <Button type="button" variant="secondary" onClick={() => dialog.current?.close()}>
              Cancel
            </Button>
            <Button type="submit" variant="danger-solid" disabled={busy}>
              {busy ? "Revoking…" : "Confirm revoke"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="revoke-reason" className="text-small font-medium text-ink-2">
            Reason
          </label>
          <textarea id="revoke-reason" name="reason" maxLength={500} required className="control" />
        </div>
      </Dialog>
    </>
  );
}
