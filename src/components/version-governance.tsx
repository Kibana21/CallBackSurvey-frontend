"use client";

import { Archive, CirclePause, CirclePlay } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { bffPost, useCsrf } from "@/components/csrf";
import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Dialog } from "@/components/ui/dialog";
import { Callout } from "@/components/ui/feedback";
import { HOLD_REASONS, RETIRE_REASONS } from "@/lib/labels";
import { problemMessage } from "@/lib/problems";

// Why a version cannot be retired yet, in the words of the person who has to act on it.
const IN_USE: Record<string, string> = {
  ACTIVE_SOURCE_GRANT:
    "a source system is still allowed to send requests for this program (remove the program from the source first)",
  UNRESOLVED_CASES: "open cases still depend on it (close or cancel them first)",
  LIVE_PROGRAM_VERSION: "the program version it belongs to is live",
  SELECTED_BY_LIVE_SURVEY_SELECTION:
    "live survey selection rules can still select this survey (change the rules first)",
};

function failure(data: Record<string, unknown>): string {
  if (data.code === "IN_USE") {
    const reasons = String(data.detail ?? "")
      .split(" ")
      .map((c) => IN_USE[c])
      .filter(Boolean);
    return reasons.length > 0
      ? `This version cannot be retired yet: ${reasons.join("; ")}.`
      : "This version is still in use and cannot be retired yet.";
  }
  if (data.code === "HOLD_EXISTS") return "This version is already on hold. Reload the page.";
  if (data.code === "NO_ACTIVE_HOLD") return "This version is not on hold. Reload the page.";
  return problemMessage(typeof data.code === "string" ? data.code : undefined);
}

function useCommand(path: string, done: string) {
  const csrf = useCsrf();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function run(body: Record<string, unknown>, to = path, said = done) {
    setBusy(true);
    const { status, data } = await bffPost(to, csrf, body);
    setBusy(false);
    if (status === 200) {
      dialog.current?.close();
      setNotice(said);
      router.refresh();
    } else setError(failure(data));
  }
  const open = () => {
    setError(null);
    dialog.current?.showModal();
  };
  return { dialog, error, setError, notice, busy, run, open };
}

/**
 * Retire a version that is no longer needed. Nothing is deleted: the version, its history and
 * every case that used it stay exactly as they are. The service refuses while something still
 * depends on the version, and says what.
 */
export function RetireVersion({
  base,
  rowVersion,
  noun,
}: {
  base: string;
  rowVersion: number;
  noun: string;
}) {
  const a = useCommand(`${base}/retire`, "This version is retired. It stays in the history.");
  function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const reason = String(new FormData(ev.currentTarget).get("reason_code") ?? "");
    if (!reason) return a.setError("Choose a reason.");
    void a.run({ expected_row_version: rowVersion, reason_code: reason });
  }
  return (
    <>
      {a.notice && <Callout kind="success">{a.notice}</Callout>}
      <Button type="button" variant="ghost" onClick={a.open}>
        <Archive aria-hidden="true" />
        Retire
      </Button>
      <Dialog
        dialogRef={a.dialog}
        titleId="retire-title"
        title={`Retire this ${noun} version?`}
        description="A retired version can no longer be used for new work. Nothing is deleted: it stays in the history, and cases that already used it keep it. This cannot be undone."
        error={a.error}
        onSubmit={onSubmit}
        actions={
          <>
            <Button type="button" variant="secondary" onClick={() => a.dialog.current?.close()}>
              Keep version
            </Button>
            <Button type="submit" variant="danger-solid" disabled={a.busy}>
              {a.busy ? "Retiring…" : "Retire version"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="retire-reason" className="text-small font-medium text-ink-2">
            Reason
          </label>
          <select id="retire-reason" name="reason_code" defaultValue="" className="control">
            <option value="" disabled>
              Choose a reason
            </option>
            {RETIRE_REASONS.map(([code, label]) => (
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

/**
 * Stop using a published survey version that turned out to be wrong: put it on hold (can be
 * released) or withdraw it for good. Its content is never changed or deleted, and no case is
 * changed: a supervisor decides what to do with each affected case.
 */
export function StopUsingVersion({ base, rowVersion }: { base: string; rowVersion: number }) {
  const [mode, setMode] = useState<"hold" | "withdraw">("hold");
  const a = useCommand(`${base}/hold`, "This version is on hold.");
  function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = new FormData(ev.currentTarget);
    const reason = String(form.get("reason_code") ?? "");
    const comment = String(form.get("comment") ?? "").trim();
    if (!reason) return a.setError("Choose a reason.");
    if (!comment) return a.setError("Explain the reason for the record.");
    if (mode === "hold") void a.run({ reason_code: reason, comment });
    else
      void a.run(
        { expected_row_version: rowVersion, reason_code: reason, comment },
        `${base}/withdraw`,
        "This version is withdrawn. It is kept in the history.",
      );
  }
  return (
    <>
      {a.notice && <Callout kind="success">{a.notice}</Callout>}
      <Button type="button" variant="danger" onClick={a.open}>
        <CirclePause aria-hidden="true" />
        Stop using this version
      </Button>
      <Dialog
        dialogRef={a.dialog}
        titleId="stop-title"
        title="Stop using this version"
        error={a.error}
        onSubmit={onSubmit}
        actions={
          <>
            <Button type="button" variant="secondary" onClick={() => a.dialog.current?.close()}>
              Cancel
            </Button>
            <Button type="submit" variant="danger-solid" disabled={a.busy}>
              {a.busy ? "Working…" : mode === "hold" ? "Put on hold" : "Withdraw permanently"}
            </Button>
          </>
        }
      >
        <ChoiceGroup
          legend="What to do"
          name="stop-mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: "hold", label: "Put on hold" },
            { value: "withdraw", label: "Withdraw permanently" },
          ]}
        />
        <p className="m-0 text-small text-ink-secondary">
          {mode === "hold"
            ? "A hold can be released later."
            : "Withdrawal is permanent: a corrected version must be published, and the earlier version does not come back."}
        </p>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="stop-reason" className="text-small font-medium text-ink-2">
            Reason
          </label>
          <select id="stop-reason" name="reason_code" defaultValue="" className="control">
            <option value="" disabled>
              Choose a reason
            </option>
            {HOLD_REASONS.map(([code, label]) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="stop-comment" className="text-small font-medium text-ink-2">
            Explain for the record
          </label>
          <textarea id="stop-comment" name="comment" maxLength={1000} className="control" />
          <span className="text-caption text-ink-muted">Do not include customer details.</span>
        </div>
        <p className="m-0 text-small text-ink-secondary">
          The content of this version is not changed or deleted. New cases will not receive it and
          no call can start with it. Existing cases are not changed; a supervisor decides what to do
          with each.
        </p>
      </Dialog>
    </>
  );
}

/** Release the hold on a survey version so that it can be assigned and used again. */
export function ReleaseHold({ base }: { base: string }) {
  const a = useCommand(`${base}/release-hold`, "The hold is released.");
  function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const comment = String(new FormData(ev.currentTarget).get("comment") ?? "").trim();
    if (!comment) return a.setError("Say why the hold is released, for the record.");
    void a.run({ comment });
  }
  return (
    <>
      {a.notice && <Callout kind="success">{a.notice}</Callout>}
      <Button type="button" variant="secondary" onClick={a.open}>
        <CirclePlay aria-hidden="true" />
        Release hold
      </Button>
      <Dialog
        dialogRef={a.dialog}
        titleId="release-title"
        title="Release the hold?"
        description="New cases can receive this version again. Cases that were left waiting are not assigned automatically: a supervisor re-checks them."
        error={a.error}
        onSubmit={onSubmit}
        actions={
          <>
            <Button type="button" variant="secondary" onClick={() => a.dialog.current?.close()}>
              Keep on hold
            </Button>
            <Button type="submit" disabled={a.busy}>
              {a.busy ? "Releasing…" : "Release hold"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="release-comment" className="text-small font-medium text-ink-2">
            Why it is released
          </label>
          <textarea id="release-comment" name="comment" maxLength={1000} className="control" />
        </div>
      </Dialog>
    </>
  );
}
