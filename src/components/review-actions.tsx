"use client";

import { CircleCheck, Rocket, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { bffPost, useCsrf } from "@/components/csrf";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Callout } from "@/components/ui/feedback";
import { problemMessage } from "@/lib/problems";

const MESSAGES: Record<string, string> = {
  SOD_CONFLICT:
    "You edited this version, so you cannot approve it. Another approver must review it.",
  CONTENT_HASH_MISMATCH:
    "The content changed after you opened this review. Reload the page and review it again.",
  INVALID_STATE_TRANSITION: "This version has already been decided. Reload the page.",
  PUBLISH_BLOCKED:
    "This version cannot go live yet because a check failed. Ask the author to review it.",
  EVIDENCE_MISSING: "The review record is incomplete, so this version cannot be decided.",
};
const message = (data: Record<string, unknown>) =>
  (typeof data.code === "string" && MESSAGES[data.code]) ||
  problemMessage(typeof data.code === "string" ? data.code : undefined);

type Props = {
  /** Where this version's commands are sent (defaults to a program version). */
  base?: string;
  versionId: string;
  rowVersion: number;
  contentHash: string;
  state: string;
  canApprove: boolean;
  canPublish: boolean;
  acceptedItems: number;
};

/** Approver actions: approve, return to the author, and make an approved version live. */
export function ReviewActions(p: Props) {
  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);
  const done = (text: string) => {
    setNotice(text);
    router.refresh();
  };
  return (
    <div className="flex flex-col gap-3">
      {notice && <Callout kind="success">{notice}</Callout>}
      <div className="flex flex-wrap items-center gap-2">
        {p.state === "PENDING_APPROVAL" && p.canApprove && (
          <>
            <ReturnDialog {...p} onDone={() => done("Returned to the author.")} />
            <ApproveDialog
              {...p}
              onDone={() => done("Approved. It is not live yet: make it live when you are ready.")}
            />
          </>
        )}
        {p.state === "APPROVED" && p.canPublish && (
          <PublishDialog {...p} onDone={() => done("This version is now live.")} />
        )}
      </div>
    </div>
  );
}

function useAction(path: string, onDone: () => void) {
  const csrf = useCsrf();
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function run(body: Record<string, unknown>) {
    setBusy(true);
    const { status, data } = await bffPost(path, csrf, body);
    setBusy(false);
    if (status === 200) {
      dialog.current?.close();
      onDone();
    } else setError(message(data));
  }
  const open = () => {
    setError(null);
    dialog.current?.showModal();
  };
  return { dialog, error, setError, busy, run, open };
}

function ApproveDialog(p: Props & { onDone: () => void }) {
  const a = useAction(`${p.base ?? `/bff/program-versions/${p.versionId}`}/approve`, p.onDone);
  function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = new FormData(ev.currentTarget);
    if (form.get("reviewed") !== "on") return a.setError("Confirm that you reviewed the changes.");
    const comment = String(form.get("comment") ?? "").trim();
    void a.run({
      expected_row_version: p.rowVersion,
      expected_content_hash: p.contentHash,
      ...(comment ? { comment } : {}),
    });
  }
  return (
    <>
      <Button type="button" onClick={a.open}>
        <CircleCheck aria-hidden="true" />
        Approve
      </Button>
      <Dialog
        dialogRef={a.dialog}
        titleId="approve-title"
        title="Approve this version?"
        description="You are approving exactly the content you reviewed. Approving does not make it live."
        error={a.error}
        onSubmit={onSubmit}
        actions={
          <>
            <Button type="button" variant="secondary" onClick={() => a.dialog.current?.close()}>
              Keep reviewing
            </Button>
            <Button type="submit" disabled={a.busy}>
              {a.busy ? "Approving…" : "Approve version"}
            </Button>
          </>
        }
      >
        <label className="flex items-start gap-2.5 text-body-sm leading-5">
          <input type="checkbox" name="reviewed" className="check mt-0.5" />
          <span>
            I reviewed the changes
            {p.acceptedItems > 0
              ? ` and the ${p.acceptedItems} ${p.acceptedItems === 1 ? "item" : "items"} the author accepted.`
              : "."}
          </span>
        </label>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="approve-comment" className="text-small font-medium text-ink-2">
            Comment <span className="font-normal text-ink-muted">optional</span>
          </label>
          <textarea id="approve-comment" name="comment" maxLength={1000} className="control" />
        </div>
      </Dialog>
    </>
  );
}

function ReturnDialog(p: Props & { onDone: () => void }) {
  const a = useAction(`${p.base ?? `/bff/program-versions/${p.versionId}`}/reject`, p.onDone);
  function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const comment = String(new FormData(ev.currentTarget).get("comment") ?? "").trim();
    if (!comment) return a.setError("Enter a reason so the author knows what to change.");
    void a.run({ expected_row_version: p.rowVersion, comment });
  }
  return (
    <>
      <Button type="button" variant="danger" onClick={a.open}>
        <X aria-hidden="true" />
        Return to author
      </Button>
      <Dialog
        dialogRef={a.dialog}
        titleId="return-title"
        title="Return to the author?"
        description="This version is kept as Returned and cannot be edited. The author corrects it in a new version."
        error={a.error}
        onSubmit={onSubmit}
        actions={
          <>
            <Button type="button" variant="secondary" onClick={() => a.dialog.current?.close()}>
              Keep reviewing
            </Button>
            <Button type="submit" variant="danger-solid" disabled={a.busy}>
              {a.busy ? "Returning…" : "Return version"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="return-comment" className="text-small font-medium text-ink-2">
            What needs to change
          </label>
          <textarea id="return-comment" name="comment" maxLength={1000} className="control" />
        </div>
      </Dialog>
    </>
  );
}

function PublishDialog(
  p: Pick<Props, "versionId" | "rowVersion" | "base"> & { onDone: () => void },
) {
  const a = useAction(`${p.base ?? `/bff/program-versions/${p.versionId}`}/publish`, p.onDone);
  function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    void a.run({ expected_row_version: p.rowVersion });
  }
  return (
    <>
      <Button type="button" onClick={a.open}>
        <Rocket aria-hidden="true" />
        Publish
      </Button>
      <Dialog
        dialogRef={a.dialog}
        titleId="publish-title"
        title="Make this version live?"
        description="New callback requests will use this version straight away. Cases that already exist keep the version they were created with."
        error={a.error}
        onSubmit={onSubmit}
        actions={
          <>
            <Button type="button" variant="secondary" onClick={() => a.dialog.current?.close()}>
              Not now
            </Button>
            <Button type="submit" disabled={a.busy}>
              {a.busy ? "Publishing…" : "Make this version live"}
            </Button>
          </>
        }
      />
    </>
  );
}

/** Publish an approved version from its own page (for example one approved before reviews existed). */
export function PublishVersion({
  versionId,
  rowVersion,
  base,
}: {
  versionId: string;
  rowVersion: number;
  base?: string;
}) {
  const router = useRouter();
  const [notice, setNotice] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-2">
      {notice && <Callout kind="success">{notice}</Callout>}
      <PublishDialog
        base={base}
        versionId={versionId}
        rowVersion={rowVersion}
        onDone={() => {
          setNotice("This version is now live.");
          router.refresh();
        }}
      />
    </div>
  );
}
