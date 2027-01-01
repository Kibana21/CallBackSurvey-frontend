"use client";

import { Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { bffPost, useCsrf } from "@/components/csrf";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { problemMessage } from "@/lib/problems";
import type { Node } from "@/lib/program-fields";
import { useCompactScreen, useUnsavedGuard } from "@/lib/unsaved";
import type { EditableVersion } from "./customer-fields-editor";

const text = (doc: Node, key: string) => (typeof doc[key] === "string" ? (doc[key] as string) : "");

/** Program details: what the program is for, who owns it, and two program-wide rules. */
export function ProgramOverviewForm({
  version,
  editable,
}: {
  version: EditableVersion;
  editable: boolean;
}) {
  const csrf = useCsrf();
  const router = useRouter();
  const compact = useCompactScreen();
  const disabled = !editable || compact;
  const doc = version.program_document;
  const [description, setDescription] = useState(text(doc, "description"));
  const [owner, setOwner] = useState(text(doc, "owner_unit"));
  const [notes, setNotes] = useState(text(doc, "context_notes"));
  const [manual, setManual] = useState(version.manual_intake_allowed);
  const [verify, setVerify] = useState(doc.verification_required !== false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  useUnsavedGuard(dirty);
  const touch =
    <T,>(setter: (v: T) => void) =>
    (v: T) => {
      setter(v);
      setDirty(true);
      setNotice(null);
    };

  async function save() {
    setBusy(true);
    setError(null);
    const next: Node = { ...doc, verification_required: verify };
    for (const [key, value] of [
      ["description", description],
      ["owner_unit", owner],
      ["context_notes", notes],
    ] as const) {
      if (value.trim()) next[key] = value.trim();
      else delete next[key];
    }
    const { status, data } = await bffPost(`/bff/program-versions/${version.version_id}`, csrf, {
      expected_row_version: version.row_version,
      input_schema: version.input_schema,
      program_document: next,
      manual_intake_allowed: manual,
    });
    setBusy(false);
    if (status === 200) {
      setDirty(false);
      setNotice("Draft saved.");
      router.refresh();
      return;
    }
    setError(problemMessage(typeof data.code === "string" ? data.code : undefined));
  }

  return (
    <div className="flex flex-col gap-4">
      {compact && editable && (
        <Callout kind="info" role="note">
          Program details are shown read-only on a small screen. Use a wider screen to edit them.
        </Callout>
      )}
      {error && <Callout kind="error">{error}</Callout>}
      {notice && <Callout kind="success">{notice}</Callout>}
      <Field id="po-description" label="What this program is for">
        <textarea
          id="po-description"
          className="control"
          maxLength={2000}
          disabled={disabled}
          value={description}
          onChange={(e) => touch(setDescription)(e.target.value)}
        />
      </Field>
      <Field id="po-owner" label="Owning business unit">
        <input
          id="po-owner"
          className="control"
          maxLength={120}
          disabled={disabled}
          value={owner}
          onChange={(e) => touch(setOwner)(e.target.value)}
        />
      </Field>
      <Field
        id="po-notes"
        label="Notes for survey authors and approvers"
        hint="Do not paste customer data. Everything here is synthetic configuration."
      >
        <textarea
          id="po-notes"
          className="control"
          maxLength={4000}
          disabled={disabled}
          value={notes}
          onChange={(e) => touch(setNotes)(e.target.value)}
        />
      </Field>
      <label className="flex items-start gap-2.5 text-body-sm leading-5">
        <input
          type="checkbox"
          className="check mt-0.5"
          disabled={disabled}
          checked={verify}
          onChange={(e) => touch(setVerify)(e.target.checked)}
        />
        <span>
          <strong className="font-semibold">Customer verification is required.</strong> Surveys for
          this program must verify the customer before sharing protected details. A survey author
          cannot switch this off.
        </span>
      </label>
      <label className="flex items-start gap-2.5 text-body-sm leading-5">
        <input
          type="checkbox"
          className="check mt-0.5"
          disabled={disabled}
          checked={manual}
          onChange={(e) => touch(setManual)(e.target.checked)}
        />
        <span>
          <strong className="font-semibold">Staff may enter requests by hand.</strong> Operations
          staff can create a synthetic request for this program from “New synthetic intake”.
        </span>
      </label>
      {!disabled && (
        <div>
          <Button type="button" onClick={save} disabled={busy || !dirty}>
            <Save aria-hidden="true" />
            {busy ? "Saving…" : "Save draft"}
          </Button>
        </div>
      )}
    </div>
  );
}
