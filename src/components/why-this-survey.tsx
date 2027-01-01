"use client";

import { Lock, RefreshCw, Shuffle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { bffPost, useCsrf } from "@/components/csrf";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { Dialog } from "@/components/ui/dialog";
import { DisclosureGroup } from "@/components/ui/disclosure-group";
import { Callout } from "@/components/ui/feedback";
import { RuleTrace, type TraceRule } from "@/components/ui/rule-trace";
import { Tag } from "@/components/ui/status";
import type { FieldInfo } from "@/lib/conditions";
import {
  ASSIGNMENT_CHANGE_REASONS,
  pendingReasonLabel,
  personLabel,
  reasonLabel,
  utcMinute,
} from "@/lib/labels";
import { problemMessage } from "@/lib/problems";

export type Decision = {
  decision_id: string;
  sequence: number;
  trigger: "INTAKE" | "REEVALUATION" | "MANUAL_SELECTION";
  evaluated_at: string;
  rule_set_version_no: number | null;
  assignment_id: string | null;
  actor_ref: string | null;
  reason_code: string | null;
  outcome: {
    kind: string;
    basis: string | null;
    survey_code: string | null;
    survey_title?: string | null;
    survey_version_no: number | null;
    pending_reason: string | null;
    step: string;
  };
  rules: TraceRule[];
};
type Detail = {
  derived_facts: { name: string; title?: string | null; value: string }[];
  rules: TraceRule[];
  expected_sections: { alias: string; title: string; applicability: string }[];
};
export type WhyProps = {
  caseId: string;
  rowVersion: number;
  status: string;
  programTitle: string;
  assignmentId: string | null;
  decisions: Decision[];
  hasAttempt: boolean;
  selectable: { survey_code: string; title: string | null; selectable: boolean }[];
  fields: FieldInfo[];
  names: Record<string, string>;
  myPrincipalId: string;
  canReassign: boolean;
  canSeeDetail: boolean;
};

const WHEN: Record<Decision["trigger"], string> = {
  INTAKE: "Decided when the case arrived",
  REEVALUATION: "Re-checked by a supervisor",
  MANUAL_SELECTION: "Chosen by a supervisor",
};
const APPLICABILITY: Record<string, string> = {
  ALWAYS: "always asked",
  APPLIES: "expected to apply",
  DOES_NOT_APPLY: "not expected to apply",
  DEPENDS_ON_ANSWERS: "depends on what the customer says during the call",
  INFORMATION_MISSING: "cannot be decided: information is missing",
};

/** One decision as a sentence: which survey and why, or why the case is waiting. */
function explain(d: Decision, label: (fact: string) => string): string {
  const o = d.outcome;
  const winner = d.rules.findIndex((r) => r.winner);
  if (o.kind === "ASSIGNED") {
    if (o.basis === "MANUAL_SELECTION") return "Chosen by a supervisor.";
    if (o.basis === "REQUESTED_SURVEY") return "Requested by the sending system.";
    if (o.basis === "RULE_MATCH" && winner >= 0)
      return `Selected by rule ${winner + 1}, ${d.rules[winner]!.name}.`;
    return "No rule applied, so the program’s “Otherwise” survey was selected.";
  }
  if (o.pending_reason === "RULE_INPUT_UNKNOWN" && winner >= 0) {
    const missing = d.rules[winner]!.missing_fields.map(label).join(", ");
    return `Rule ${winner + 1}, ${d.rules[winner]!.name}, could not be decided because this information was not provided: ${missing}.`;
  }
  return `${pendingReasonLabel(o.pending_reason)}${
    o.survey_code ? ` (${o.survey_title ?? o.survey_code})` : ""
  }.`;
}

/**
 * Why this survey: the decision that gave the case its survey, in plain language, with the
 * history of earlier decisions. Customer values are never shown here. The condition-by-condition
 * detail is protected: it is fetched only on request, for people allowed to view case details,
 * and each view is recorded.
 */
export function WhyThisSurvey(p: WhyProps) {
  const csrf = useCsrf();
  const label = (fact: string) =>
    p.fields.find((f) => f.fact === fact)?.label ?? "a field of this program";
  const latest = p.decisions[0];
  const current =
    p.decisions.find((d) => d.assignment_id !== null && d.assignment_id === p.assignmentId) ??
    latest;
  const waiting = p.assignmentId === null;
  // The protected detail belongs to one decision: it is shown only for the decision it was
  // fetched for, never carried over to a later one (for example after a reassignment).
  const [fetched, setFetched] = useState<{ id: string; detail: Detail } | null>(null);
  const shown = waiting ? latest : current;
  const detail = fetched && shown && fetched.id === shown.decision_id ? fetched.detail : null;
  const [detailError, setDetailError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const who = (ref: string | null) => personLabel(ref, p.myPrincipalId, p.names);
  const canChange =
    p.canReassign && !p.hasAttempt && (p.status === "PENDING_ASSIGNMENT" || p.status === "READY");

  async function showDetail() {
    if (!shown) return;
    setBusy(true);
    setDetailError(null);
    const { status, data } = await bffPost(
      `/bff/cases/${p.caseId}/assignment-decisions/${shown.decision_id}`,
      csrf,
      {},
    );
    setBusy(false);
    if (status === 200) setFetched({ id: shown.decision_id, detail: data as unknown as Detail });
    else setDetailError(problemMessage(typeof data.code === "string" ? data.code : undefined));
  }

  return (
    <Card className="flex flex-col gap-3 p-5" aria-labelledby="why">
      <CardHeader
        id="why"
        title="Why this survey"
        actions={current && <Tag>{WHEN[current.trigger]}</Tag>}
      />
      {!current ? (
        <p className="m-0 text-body-sm text-ink-secondary">
          {waiting
            ? "No survey is assigned, and no decision was recorded for this case."
            : "This case was assigned before decisions were recorded. Its survey is shown under Survey assignment."}
        </p>
      ) : (
        <>
          {current.outcome.kind === "ASSIGNED" && !waiting ? (
            <p className="m-0 flex flex-col gap-0.5">
              <strong className="text-body font-semibold">
                {current.outcome.survey_title ?? current.outcome.survey_code}
              </strong>
              <span className="text-small text-ink-secondary">
                Version {current.outcome.survey_version_no} · this case keeps this version even if a
                newer one goes live
              </span>
            </p>
          ) : (
            <p className="m-0 text-body font-semibold">No survey is assigned yet</p>
          )}
          <p className="m-0 text-body-sm">{explain(waiting ? latest! : current, label)}</p>
          <dl className="m-0 grid grid-cols-2 gap-x-3 gap-y-1 text-small text-ink-secondary">
            <dt>Program</dt>
            <dd className="m-0">{p.programTitle}</dd>
            <dt>Rules used</dt>
            <dd className="m-0">
              {current.rule_set_version_no
                ? `Survey selection version ${current.rule_set_version_no}`
                : "None were live"}
            </dd>
            <dt>Decided</dt>
            <dd className="m-0">
              {utcMinute(shown!.evaluated_at)}
              {shown!.trigger !== "INTAKE" ? ` · ${who(shown!.actor_ref)}` : ""}
            </dd>
            {shown!.reason_code && (
              <>
                <dt>Reason given</dt>
                <dd className="m-0">
                  {reasonLabel(ASSIGNMENT_CHANGE_REASONS, shown!.reason_code)}
                </dd>
              </>
            )}
          </dl>
          {(detail?.rules ?? shown!.rules).length > 0 && (
            <RuleTrace rules={detail?.rules ?? shown!.rules} fields={p.fields} />
          )}
          {detail && (
            <>
              {detail.derived_facts.length > 0 && (
                <p className="m-0 text-body-sm">
                  Calculated:{" "}
                  {detail.derived_facts
                    .map(
                      (d) =>
                        `${d.title ?? label(`derived:${d.name}`)} = ${
                          d.value === "UNRESOLVED"
                            ? "could not be worked out"
                            : (p.fields
                                .find((f) => f.fact === `derived:${d.name}`)
                                ?.options.find((o) => o.value === d.value)?.label ?? d.value)
                        }`,
                    )
                    .join(" · ")}
                </p>
              )}
              {detail.expected_sections.some((s) => s.applicability !== "ALWAYS") && (
                <div className="flex flex-col gap-1">
                  <p className="m-0 text-small font-medium text-ink-2">
                    Sections expected for this customer, from what was known when the case arrived
                  </p>
                  <ul className="m-0 list-disc pl-5 text-body-sm">
                    {detail.expected_sections
                      .filter((s) => s.applicability !== "ALWAYS")
                      .map((s) => (
                        <li key={s.alias}>
                          {s.title}: {APPLICABILITY[s.applicability] ?? "not known"}
                        </li>
                      ))}
                  </ul>
                </div>
              )}
              <p className="m-0 text-caption text-ink-muted">
                This view was recorded in the audit log. Customer values are not shown here.
              </p>
            </>
          )}
          {detailError && <Callout kind="error">{detailError}</Callout>}
          {!detail &&
            (p.canSeeDetail ? (
              <div className="flex flex-col items-start gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="self-start"
                  disabled={busy}
                  onClick={() => void showDetail()}
                >
                  <Lock aria-hidden="true" />
                  {busy ? "Loading…" : "Show condition detail"}
                </Button>
                <span className="text-caption text-ink-muted">
                  Protected: each view is recorded in the audit log.
                </span>
              </div>
            ) : (
              <p className="m-0 flex items-start gap-2 text-small text-ink-secondary">
                <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                Condition-by-condition detail is protected. You need permission to view case
                details.
              </p>
            ))}
        </>
      )}
      {canChange && (
        <AssignDialog
          caseId={p.caseId}
          rowVersion={p.rowVersion}
          waiting={waiting}
          selectable={p.selectable}
          currentCode={waiting ? null : (current?.outcome.survey_code ?? null)}
        />
      )}
      {p.canReassign && p.hasAttempt && (
        <p className="m-0 text-small text-ink-secondary">
          A call attempt exists, so the survey can no longer be changed. To use another survey,
          cancel this case and submit the request again with a new reference.
        </p>
      )}
      {p.decisions.length > 1 && (
        <DisclosureGroup
          title="Assignment history"
          summary={`${p.decisions.length} decisions, newest first`}
        >
          <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {p.decisions.map((d) => (
              <li key={d.decision_id} className="flex flex-col gap-0.5 text-body-sm">
                <span>
                  <strong className="font-semibold">
                    {d.outcome.kind === "ASSIGNED"
                      ? (d.outcome.survey_title ?? d.outcome.survey_code)
                      : "Still waiting"}
                  </strong>{" "}
                  · {WHEN[d.trigger].toLowerCase()}
                </span>
                <span className="text-small text-ink-secondary">
                  {utcMinute(d.evaluated_at)}
                  {d.trigger !== "INTAKE" ? ` · ${who(d.actor_ref)}` : ""}
                  {d.reason_code
                    ? ` · ${reasonLabel(ASSIGNMENT_CHANGE_REASONS, d.reason_code)}`
                    : ""}
                  {d.outcome.kind !== "ASSIGNED"
                    ? ` · ${pendingReasonLabel(d.outcome.pending_reason)}`
                    : ""}
                </span>
              </li>
            ))}
          </ol>
        </DisclosureGroup>
      )}
    </Card>
  );
}

/** Assign a waiting case, or reassign a case that has not had a call attempt. */
function AssignDialog({
  caseId,
  rowVersion,
  waiting,
  selectable,
  currentCode,
}: {
  caseId: string;
  rowVersion: number;
  waiting: boolean;
  selectable: WhyProps["selectable"];
  currentCode: string | null;
}) {
  const csrf = useCsrf();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<"REEVALUATE" | "SELECT_SURVEY">("REEVALUATE");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "success" | "warning"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const choices = selectable.filter((s) => s.selectable && s.survey_code !== currentCode);

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = new FormData(ev.currentTarget);
    const reason = String(form.get("reason_code") ?? "");
    const survey = String(form.get("survey_code") ?? "");
    if (mode === "SELECT_SURVEY" && !survey) return setError("Choose a survey.");
    if (!reason) return setError("Choose a reason.");
    setBusy(true);
    const { status, data } = await bffPost(`/bff/cases/${caseId}/assignment`, csrf, {
      mode,
      reason_code: reason,
      expected_row_version: rowVersion,
      ...(mode === "SELECT_SURVEY" ? { survey_code: survey } : {}),
    });
    setBusy(false);
    if (status !== 200)
      return setError(
        data.code === "INVALID_STATE_TRANSITION"
          ? "This case can no longer be assigned: it has a call attempt or is closed. Reload the page."
          : Array.isArray(data.errors)
            ? "That survey cannot be used for this case: it is not live, is on hold or does not fit the case."
            : problemMessage(typeof data.code === "string" ? data.code : undefined),
      );
    const outcome = ((data.decision as Record<string, unknown>)?.outcome ?? {}) as Record<
      string,
      unknown
    >;
    dialog.current?.close();
    setNotice(
      outcome.kind === "ASSIGNED"
        ? {
            kind: "success",
            text: `The case now uses ${String(outcome.survey_title ?? outcome.survey_code)}.`,
          }
        : {
            kind: "warning",
            text: `The rules were re-checked and still select no survey (${pendingReasonLabel(
              typeof outcome.pending_reason === "string" ? outcome.pending_reason : null,
            ).toLowerCase()}). ${
              waiting ? "The case keeps waiting" : "The case keeps its survey"
            }; the re-check was recorded.`,
          },
    );
    router.refresh();
  }
  return (
    <>
      {notice && <Callout kind={notice.kind}>{notice.text}</Callout>}
      <Button
        // A different button once a survey is assigned: it is replaced, not restyled in place.
        key={waiting ? "assign" : "reassign"}
        type="button"
        variant={waiting ? "primary" : "secondary"}
        className="self-start"
        onClick={() => {
          setError(null);
          setMode("REEVALUATE");
          dialog.current?.showModal();
        }}
      >
        {waiting ? <RefreshCw aria-hidden="true" /> : <Shuffle aria-hidden="true" />}
        {waiting ? "Assign survey" : "Reassign survey"}
      </Button>
      <Dialog
        dialogRef={dialog}
        titleId="assign-title"
        title={waiting ? "Assign a survey to this case" : "Reassign this case"}
        description={
          waiting
            ? "The case keeps its program version and the customer information it arrived with."
            : "Possible because no call has been attempted. The earlier assignment is kept in the history."
        }
        error={error}
        onSubmit={onSubmit}
        actions={
          <>
            <Button type="button" variant="secondary" onClick={() => dialog.current?.close()}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy
                ? "Working…"
                : mode === "REEVALUATE"
                  ? "Re-check now"
                  : waiting
                    ? "Assign"
                    : "Reassign"}
            </Button>
          </>
        }
      >
        <ChoiceGroup
          legend="How"
          name="assign-mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: "REEVALUATE", label: "Re-check the rules" },
            { value: "SELECT_SURVEY", label: "Choose a survey" },
          ]}
        />
        {mode === "SELECT_SURVEY" && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="assign-survey" className="text-small font-medium text-ink-2">
              Survey
            </label>
            <select id="assign-survey" name="survey_code" defaultValue="" className="control">
              <option value="" disabled>
                {choices.length === 0 ? "No other survey can be used" : "Choose a survey"}
              </option>
              {choices.map((s) => (
                <option key={s.survey_code} value={s.survey_code}>
                  {s.title ?? s.survey_code}
                </option>
              ))}
            </select>
            <span className="text-caption text-ink-muted">
              Only surveys this program’s rules permit, that are live, not on hold and fit the case.
            </span>
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="assign-reason" className="text-small font-medium text-ink-2">
            Why you are doing this
          </label>
          <select id="assign-reason" name="reason_code" defaultValue="" className="control">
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
