"use client";

import { FilePlus2, Send, Trash2, Undo2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { bffPost, useCsrf } from "@/components/csrf";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Callout } from "@/components/ui/feedback";
import { ValidationSummary } from "@/components/ui/validation-summary";
import { findingMessage, type Finding, type Names } from "@/lib/findings";
import { problemMessage } from "@/lib/problems";
import { useCompactScreen, useUnsaved } from "@/lib/unsaved";

const code = (data: Record<string, unknown>) =>
  typeof data.code === "string" ? data.code : undefined;

type Props = {
  programId: string;
  versionId: string;
  versionNo: number;
  state: string;
  rowVersion: number;
  canEdit: boolean;
  hasDraft: boolean;
  /**
   * The same actions serve every artefact type (program, survey, library module, conversation
   * style). Other types say where their version commands, new drafts and home page are.
   */
  target?: {
    base: string;
    draftPath: string;
    draftBody: Record<string, unknown>;
    draftHref: string;
    home: string;
    noun: string;
  };
  names?: Names;
  /**
   * Save unsaved changes before submitting (Survey Studio): the author chooses Submit for
   * approval once, the draft is saved, and the dialog opens on the saved version.
   */
  saveFirst?: () => Promise<boolean>;
};

// The version whose submit dialog should open once its saved copy has loaded.
let reopen: string | null = null;

function targetOf(p: Props) {
  return (
    p.target ?? {
      base: `/bff/program-versions/${p.versionId}`,
      draftPath: `/bff/programs/${p.programId}/versions`,
      draftBody: { based_on_version_id: p.versionId, carry_forward_rules: true },
      draftHref: `/setup/programs/${p.programId}/fields`,
      home: `/setup/programs/${p.programId}`,
      noun: "program",
    }
  );
}

/**
 * Author actions on a program version. Authors never manage states by hand: a draft can be
 * saved (in the editor), submitted for approval or discarded; a submission can be cancelled;
 * anything else is read-only and a new draft is created from it.
 */
export function VersionActions(p: Props) {
  const router = useRouter();
  const csrf = useCsrf();
  const unsaved = useUnsaved();
  // A small screen is read-only: no author actions are offered there (owner refinement F-7).
  const compact = useCompactScreen();
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const t = targetOf(p);

  async function createDraft() {
    setBusy(true);
    setError(null);
    const { status, data } = await bffPost(t.draftPath, csrf, t.draftBody);
    setBusy(false);
    if (status === 201) {
      router.push(t.draftHref);
      router.refresh();
      return;
    }
    setError(
      code(data) === "DRAFT_EXISTS"
        ? `This ${t.noun} already has a draft. Open the draft to continue.`
        : problemMessage(code(data)),
    );
  }

  if (!p.canEdit || compact) return null;
  return (
    <div className="flex flex-col items-end gap-2">
      {notice && <Callout kind="success">{notice}</Callout>}
      {error && <Callout kind="error">{error}</Callout>}
      <div className="flex flex-wrap items-center justify-end gap-2">
        {p.state === "DRAFT" && (
          <>
            <ConfirmAction
              label="Discard draft"
              icon={<Trash2 aria-hidden="true" />}
              title="Discard this draft?"
              description="The draft is archived and can no longer be edited. Live versions are not affected."
              confirm="Discard draft"
              path={`${t.base}/discard`}
              body={{ expected_row_version: p.rowVersion }}
              onDone={() => {
                setNotice("The draft was discarded.");
                router.push(t.home);
                router.refresh();
              }}
            />
            <SubmitForApproval {...p} unsaved={unsaved} onDone={setNotice} />
          </>
        )}
        {p.state === "PENDING_APPROVAL" && (
          <ConfirmAction
            label="Cancel submission"
            icon={<Undo2 aria-hidden="true" />}
            title="Cancel this submission?"
            description="The version is archived without a decision. To continue, create a new draft from it."
            confirm="Cancel submission"
            path={`${t.base}/cancel-submission`}
            body={{ expected_row_version: p.rowVersion }}
            commentLabel="Why are you cancelling it?"
            onDone={() => {
              setNotice("The submission was cancelled.");
              router.refresh();
            }}
          />
        )}
        {p.state !== "DRAFT" && !p.hasDraft && (
          <Button type="button" onClick={createDraft} disabled={busy}>
            <FilePlus2 aria-hidden="true" />
            {busy ? "Creating…" : "Create new draft from this version"}
          </Button>
        )}
      </div>
    </div>
  );
}

function ConfirmAction({
  label,
  icon,
  title,
  description,
  confirm,
  path,
  body,
  commentLabel,
  onDone,
}: {
  label: string;
  icon: React.ReactNode;
  title: string;
  description: string;
  confirm: string;
  path: string;
  body: Record<string, unknown>;
  commentLabel?: string;
  onDone: () => void;
}) {
  const csrf = useCsrf();
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const id = label.toLowerCase().replace(/\s+/g, "-");

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const comment = String(new FormData(ev.currentTarget).get("comment") ?? "").trim();
    if (commentLabel && !comment) return setError("Enter a reason.");
    setBusy(true);
    const { status, data } = await bffPost(path, csrf, commentLabel ? { ...body, comment } : body);
    setBusy(false);
    if (status === 200) {
      dialog.current?.close();
      onDone();
      return;
    }
    setError(problemMessage(code(data)));
  }

  return (
    <>
      <Button
        type="button"
        variant="secondary"
        onClick={() => {
          setError(null);
          dialog.current?.showModal();
        }}
      >
        {icon}
        {label}
      </Button>
      <Dialog
        dialogRef={dialog}
        titleId={`${id}-title`}
        title={title}
        description={description}
        error={error}
        onSubmit={onSubmit}
        actions={
          <>
            <Button type="button" variant="secondary" onClick={() => dialog.current?.close()}>
              Keep it
            </Button>
            <Button type="submit" variant="danger-solid" disabled={busy}>
              {busy ? "Working…" : confirm}
            </Button>
          </>
        }
      >
        {commentLabel && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-comment`} className="text-small font-medium text-ink-2">
              {commentLabel}
            </label>
            <textarea id={`${id}-comment`} name="comment" maxLength={1000} className="control" />
          </div>
        )}
      </Dialog>
    </>
  );
}

function SubmitForApproval({
  rowVersion,
  unsaved,
  onDone,
  names,
  ...rest
}: Props & { unsaved: boolean; onDone: (notice: string) => void }) {
  const t = targetOf({ rowVersion, names, ...rest });
  const router = useRouter();
  const csrf = useCsrf();
  const dialog = useRef<HTMLDialogElement>(null);
  const [findings, setFindings] = useState<Finding[] | null>(null);
  const [accepted, setAccepted] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = (f: Finding) => `${f.code}|${f.pointer}`;
  const errors = (findings ?? []).filter((f) => f.severity === "E");
  const warnings = (findings ?? []).filter((f) => f.severity === "W");

  const show = useCallback((status: number, data: Record<string, unknown>) => {
    if (status === 200 && Array.isArray(data.findings)) setFindings(data.findings as Finding[]);
    else setError(problemMessage(code(data)));
  }, []);

  async function open() {
    if (unsaved && rest.saveFirst) {
      reopen = t.base;
      if (!(await rest.saveFirst())) reopen = null;
      return;
    }
    setError(null);
    setFindings(null);
    setAccepted(new Set());
    dialog.current?.showModal();
    const { status, data } = await bffPost(`${t.base}/validate`, csrf, {});
    show(status, data);
  }

  useEffect(() => {
    // After "save, then submit": this is the saved version, so its dialog opens by itself.
    if (reopen !== t.base || unsaved) return;
    reopen = null;
    dialog.current?.showModal();
    void bffPost(`${t.base}/validate`, csrf, {}).then(({ status, data }) => show(status, data));
  }, [csrf, show, t.base, unsaved]);

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const note = String(new FormData(ev.currentTarget).get("change_note") ?? "").trim();
    if (!note) return setError("Describe what changed so the approver knows what to review.");
    if (warnings.some((w) => !accepted.has(key(w))))
      return setError("Accept each item that needs your acceptance, or fix it first.");
    setBusy(true);
    const { status, data } = await bffPost(`${t.base}/submit`, csrf, {
      expected_row_version: rowVersion,
      change_note: note,
      acknowledged_warnings: warnings.map((w) => ({ code: w.code, pointer: w.pointer })),
    });
    setBusy(false);
    if (status === 200) {
      dialog.current?.close();
      onDone("Sent for approval. Another person must review and approve it.");
      router.refresh();
      return;
    }
    setError(
      code(data) === "VALIDATION_BLOCKED"
        ? "Some checks failed. Close this window and fix the items marked “Must fix”."
        : code(data) === "CANDIDATE_EXISTS"
          ? `Another version of this ${t.noun} is already waiting for approval or waiting to go live. An approver must decide on it or publish it in Approvals first.`
          : problemMessage(code(data)),
    );
  }

  return (
    <>
      <Button
        type="button"
        onClick={open}
        disabled={unsaved && !rest.saveFirst}
        title={unsaved && !rest.saveFirst ? "Save your changes first" : undefined}
      >
        <Send aria-hidden="true" />
        Submit for approval
      </Button>
      <Dialog
        dialogRef={dialog}
        titleId="submit-title"
        title="Submit for approval?"
        description="The version is checked and locked. A different person reviews and approves it before it can go live."
        error={error}
        onSubmit={onSubmit}
        size="lg"
        actions={
          <>
            <Button type="button" variant="secondary" onClick={() => dialog.current?.close()}>
              Keep editing
            </Button>
            <Button type="submit" disabled={busy || findings === null || errors.length > 0}>
              {busy ? "Submitting…" : "Submit for approval"}
            </Button>
          </>
        }
      >
        {findings === null && !error && (
          <p className="m-0 text-body-sm text-ink-secondary" role="status">
            Checking this version…
          </p>
        )}
        {findings !== null && errors.length === 0 && warnings.length === 0 && (
          <Callout kind="success">All checks passed.</Callout>
        )}
        {errors.length > 0 && (
          <ValidationSummary findings={errors} title="Items to fix" names={names} />
        )}
        {warnings.length > 0 && (
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="p-0 pb-1 text-small font-medium text-ink-2">
              Items that need your acceptance (the approver will see them)
            </legend>
            {warnings.map((w) => (
              <label key={key(w)} className="flex items-start gap-2.5 text-body-sm leading-5">
                <input
                  type="checkbox"
                  className="check mt-0.5"
                  checked={accepted.has(key(w))}
                  onChange={(e) => {
                    const next = new Set(accepted);
                    if (e.target.checked) next.add(key(w));
                    else next.delete(key(w));
                    setAccepted(next);
                  }}
                />
                <span>
                  {findingMessage(w, undefined, names)}{" "}
                  <span className="whitespace-nowrap text-caption text-ink-muted">
                    Ref. {w.code}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
        )}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="submit-note" className="text-small font-medium text-ink-2">
            What changed?
          </label>
          <textarea id="submit-note" name="change_note" maxLength={1000} className="control" />
        </div>
      </Dialog>
    </>
  );
}
