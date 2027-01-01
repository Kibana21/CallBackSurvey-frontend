"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { bffPost, useCsrf } from "@/components/csrf";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { problemMessage } from "@/lib/problems";
import {
  code,
  emptySurvey,
  KIND_LABELS,
  type LibraryModule,
  type ModuleKind,
  type Style,
} from "@/lib/studio";

const MARKET = "SG"; // the application is Singapore-only at this stage (owner direction)
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * New survey: a name is all that is typed. The program and the conversation style are
 * preselected where there is only one choice, the survey code is generated from the name, and
 * the style's verification module is inserted when the style requires verification.
 */
export function NewSurveyDialog({
  programs,
  styles,
  library,
}: {
  programs: { versionId: string; title: string; fields: string[]; verificationRequired: boolean }[];
  styles: Style[];
  library: LibraryModule[];
}) {
  const csrf = useCsrf();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const live = styles.filter((s) => s.liveVersionNo === s.versionNo);

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = new FormData(ev.currentTarget);
    const title = String(form.get("title") ?? "").trim();
    const surveyCode = code(title);
    const style = live.find((s) => s.code === String(form.get("style") ?? ""));
    const program = String(form.get("program") ?? "") || null;
    if (!title || !surveyCode) return setError("Enter a name for the survey.");
    if (!style) return setError("Choose a conversation style.");
    setBusy(true);
    const created = await bffPost("/bff/studio/survey", csrf, {
      survey_code: surveyCode,
      market_code: MARKET,
      title,
    });
    const draft = isObj(created.data.draft_version) ? created.data.draft_version : null;
    if (created.status !== 201 || !draft) {
      setBusy(false);
      return setError(
        created.data.code === "CONFLICT"
          ? "A survey with this name already exists. Choose another name."
          : problemMessage(typeof created.data.code === "string" ? created.data.code : undefined),
      );
    }
    // The starting content: the chosen style, and its verification module when it requires one.
    const document = emptySurvey(title);
    document.profile = { profile_code: style.code, version_no: style.versionNo };
    // Verification is there from the start when the style or the program requires it: the
    // style's own module when this program has the customer fields it needs, otherwise the
    // first library verification module that fits the program.
    const chosen = programs.find((p) => p.versionId === program);
    const fits = (m: LibraryModule) =>
      m.kind === "IDENTITY" &&
      m.liveVersionNo === m.versionNo &&
      (!chosen || m.needs.every((f) => chosen.fields.includes(f)));
    const identity =
      library.find((m) => m.code === style.definition.default_identity_module_code && fits(m)) ??
      library.find(fits);
    const wanted =
      style.definition.identity_verification === "REQUIRED" ||
      (chosen?.verificationRequired ?? false);
    if (wanted && identity)
      document.sections = [
        {
          alias: "verification",
          module: { module_code: identity.code, version_no: identity.versionNo },
        },
      ];
    const saved = await bffPost(`/bff/studio-versions/survey/${String(draft.version_id)}`, csrf, {
      expected_row_version: Number(draft.row_version ?? 0),
      title,
      definition_document: document,
      reference_program_version_id: program,
    });
    setBusy(false);
    if (saved.status !== 200)
      return setError(
        problemMessage(typeof saved.data.code === "string" ? saved.data.code : undefined),
      );
    dialog.current?.close();
    router.push(`/studio/surveys/${String(created.data.survey_id)}`);
    router.refresh();
  }

  return (
    <>
      <Button
        type="button"
        onClick={() => {
          setError(null);
          dialog.current?.showModal();
        }}
      >
        <Plus aria-hidden="true" />
        New survey
      </Button>
      <Dialog
        dialogRef={dialog}
        titleId="new-survey-title"
        title="New survey"
        description="Give the survey a name. You can add questions straight away; greeting, disclosure and closing come from the conversation style."
        error={error}
        onSubmit={onSubmit}
        actions={
          <>
            <Button type="button" variant="secondary" onClick={() => dialog.current?.close()}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Creating…" : "Create survey"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ns-title" className="text-small font-medium text-ink-2">
            Survey name
          </label>
          <input id="ns-title" name="title" maxLength={120} required className="control" />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ns-program" className="text-small font-medium text-ink-2">
            Program
          </label>
          <select
            id="ns-program"
            name="program"
            className="control"
            defaultValue={programs[0]?.versionId ?? ""}
          >
            {programs.length === 0 && <option value="">No program available</option>}
            {programs.map((p) => (
              <option key={p.versionId} value={p.versionId}>
                {p.title}
              </option>
            ))}
          </select>
          <span className="text-caption text-ink-muted">
            The survey can use this program’s customer fields.
          </span>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ns-style" className="text-small font-medium text-ink-2">
            Conversation style
          </label>
          <select
            id="ns-style"
            name="style"
            className="control"
            defaultValue={live.length === 1 ? live[0]!.code : ""}
          >
            {live.length !== 1 && <option value="">Choose a style</option>}
            {live.map((s) => (
              <option key={s.code} value={s.code}>
                {s.title}
              </option>
            ))}
          </select>
        </div>
      </Dialog>
    </>
  );
}

/** New library module or conversation style: a name, and for a module what kind of section. */
export function NewItemDialog({ kind }: { kind: "module" | "style" }) {
  const csrf = useCsrf();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const noun = kind === "module" ? "library module" : "conversation style";

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = new FormData(ev.currentTarget);
    const title = String(form.get("title") ?? "").trim();
    const itemCode = code(title);
    if (!title || !itemCode) return setError(`Enter a name for the ${noun}.`);
    setBusy(true);
    const { status, data } = await bffPost(
      `/bff/studio/${kind}`,
      csrf,
      kind === "module"
        ? { module_code: itemCode, market_code: MARKET, title, kind: String(form.get("kind")) }
        : { profile_code: itemCode, market_code: MARKET, title },
    );
    setBusy(false);
    const id = kind === "module" ? data.module_id : data.profile_id;
    if (status === 201 && typeof id === "string") {
      dialog.current?.close();
      router.push(kind === "module" ? `/library/${id}` : `/studio/styles/${id}`);
      router.refresh();
      return;
    }
    setError(
      data.code === "CONFLICT"
        ? `A ${noun} with this name already exists. Choose another name.`
        : problemMessage(typeof data.code === "string" ? data.code : undefined),
    );
  }

  return (
    <>
      <Button
        type="button"
        onClick={() => {
          setError(null);
          dialog.current?.showModal();
        }}
      >
        <Plus aria-hidden="true" />
        {kind === "module" ? "New module" : "New style"}
      </Button>
      <Dialog
        dialogRef={dialog}
        titleId={`new-${kind}-title`}
        title={kind === "module" ? "New library module" : "New conversation style"}
        description={
          kind === "module"
            ? "A module is a group of questions that several surveys can use. It starts as a test-only draft."
            : "A style sets how the assistant opens, speaks and closes. It starts from working wording that you can change."
        }
        error={error}
        onSubmit={onSubmit}
        actions={
          <>
            <Button type="button" variant="secondary" onClick={() => dialog.current?.close()}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Creating…" : kind === "module" ? "Create module" : "Create style"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`ni-${kind}-title`} className="text-small font-medium text-ink-2">
            Name
          </label>
          <input
            id={`ni-${kind}-title`}
            name="title"
            maxLength={120}
            required
            className="control"
          />
        </div>
        {kind === "module" && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="ni-kind" className="text-small font-medium text-ink-2">
              Used as
            </label>
            <select id="ni-kind" name="kind" className="control" defaultValue="STANDARD">
              {(Object.keys(KIND_LABELS) as ModuleKind[]).map((k) => (
                <option key={k} value={k}>
                  {KIND_LABELS[k]}
                </option>
              ))}
            </select>
          </div>
        )}
      </Dialog>
    </>
  );
}
