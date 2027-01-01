"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { bffPost, useCsrf } from "@/components/csrf";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Callout } from "@/components/ui/feedback";
import { ASSIGNMENT_CHANGE_REASONS } from "@/lib/labels";
import { problemMessage } from "@/lib/problems";

/**
 * Re-check the waiting cases of one program against the rules that are live now. It is always
 * a deliberate action by a supervisor: publishing rules or surveys never assigns a case by
 * itself. At most 50 cases are re-checked at a time, each recorded on its own.
 */
export function RecheckDialog({ programs }: { programs: { id: string; title: string }[] }) {
  const csrf = useCsrf();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = new FormData(ev.currentTarget);
    const program = String(form.get("program") ?? "");
    const reason = String(form.get("reason_code") ?? "");
    if (!program) return setError("Choose a program.");
    if (!reason) return setError("Choose a reason.");
    setBusy(true);
    const { status, data } = await bffPost(
      `/bff/programs/${program}/pending-case-reevaluations`,
      csrf,
      { reason_code: reason, limit: 50 },
    );
    setBusy(false);
    if (status !== 200)
      return setError(problemMessage(typeof data.code === "string" ? data.code : undefined));
    dialog.current?.close();
    const n = Number(data.evaluated ?? 0);
    setNotice(
      n === 0
        ? "No case of this program is waiting for a survey."
        : `${n} waiting ${n === 1 ? "case was" : "cases were"} re-checked: ${Number(
            data.assigned ?? 0,
          )} now have a survey, ${Number(data.still_pending ?? 0)} still wait.${
            data.more_remaining ? " More cases are waiting: run the re-check again." : ""
          }`,
    );
    router.refresh();
  }
  return (
    <>
      {notice && <Callout kind="success">{notice}</Callout>}
      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          setError(null);
          dialog.current?.showModal();
        }}
      >
        <RefreshCw aria-hidden="true" />
        Re-check waiting cases
      </Button>
      <Dialog
        dialogRef={dialog}
        titleId="recheck-title"
        title="Re-check waiting cases"
        description="Each waiting case of the program is checked again against the survey selection rules that are live for its own program version. Cases that still get no survey keep waiting. Every re-check is recorded."
        error={error}
        onSubmit={onSubmit}
        actions={
          <>
            <Button type="button" variant="secondary" onClick={() => dialog.current?.close()}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Re-checking…" : "Re-check now"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="recheck-program" className="text-small font-medium text-ink-2">
            Program
          </label>
          <select
            id="recheck-program"
            name="program"
            className="control"
            defaultValue={programs.length === 1 ? programs[0]!.id : ""}
          >
            {programs.length !== 1 && (
              <option value="" disabled>
                Choose a program
              </option>
            )}
            {programs.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="recheck-reason" className="text-small font-medium text-ink-2">
            Reason
          </label>
          <select id="recheck-reason" name="reason_code" defaultValue="" className="control">
            <option value="" disabled>
              Choose a reason
            </option>
            {ASSIGNMENT_CHANGE_REASONS.map(([code, label]) => (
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
