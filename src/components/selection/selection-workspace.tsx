"use client";

import { CircleAlert, CircleCheck, Info, Play, Plus, Save, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { bffPost, useCsrf } from "@/components/csrf";
import { CustomerForm } from "@/components/customer-form";
import { VersionActions } from "@/components/program/version-actions";
import { PublishVersion } from "@/components/review-actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, SectionLabel } from "@/components/ui/card";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { ConditionBuilder } from "@/components/ui/condition-builder";
import { Dialog } from "@/components/ui/dialog";
import { DisclosureGroup } from "@/components/ui/disclosure-group";
import { Callout, EmptyState } from "@/components/ui/feedback";
import { MoveButtons } from "@/components/ui/move-buttons";
import { PageHeader } from "@/components/ui/page";
import { StatusPill, Tag } from "@/components/ui/status";
import { Table, TableCard, Td, Th, Tr } from "@/components/ui/table";
import { ValidationSummary } from "@/components/ui/validation-summary";
import { RetireVersion } from "@/components/version-governance";
import { ReadOnlyBanner, TestOnlyTag, VersionStatusPill } from "@/components/version-status";
import { defaultRow, fromGroup, sentence, suggestedField, type FieldInfo } from "@/lib/conditions";
import type { Doc } from "@/lib/customer";
import type { Finding, Names } from "@/lib/findings";
import { isReplaced } from "@/lib/labels";
import { problemMessage } from "@/lib/problems";
import {
  REFUSED,
  WAITS,
  availabilityWords,
  differenceWords,
  expectedChoice,
  expectedFromChoice,
  expectedWords,
  listableSurveys,
  offeredSurveys,
  selectionMessage,
  slug,
  surveyName,
  surveyStatusNote,
  toStored,
  type Expected,
  type Rule,
  type RuleDocument,
  type Scenario,
  type ScenarioResult,
  type SurveyChoice,
} from "@/lib/selection";
import { useCompactScreen, useUnsavedGuard } from "@/lib/unsaved";

export type SelectionProps = {
  programId: string;
  programTitle: string;
  programVersionId: string;
  version: {
    version_id: string;
    version_no: number;
    state: string;
    row_version: number;
    bundled: boolean;
  };
  hasDraft: boolean;
  document: RuleDocument;
  scenarios: Scenario[];
  results: ScenarioResult[];
  findings: Finding[];
  fields: FieldInfo[];
  sample: Doc;
  surveys: SurveyChoice[];
  access: { canEdit: boolean; canPublish: boolean; canSimulate: boolean };
};

/**
 * What the saved rules give for a synthetic customer, as a suggestion for a test example. It is
 * only a suggestion: the author decides what the example should give. A survey the rules select
 * but that cannot be used yet (not live, on hold) is still the survey the rules select.
 */
export function expectedFrom(result: Record<string, unknown>): Expected {
  const outcome = (result.outcome ?? {}) as Record<string, unknown>;
  const rules = (Array.isArray(result.rules) ? result.rules : []) as Record<string, unknown>[];
  const winner = rules.find((r) => r.winner === true && r.result === "MATCHED");
  const kind = String(outcome.kind) as Expected["outcome"];
  if (kind === "PENDING" && outcome.step === "TARGET_CHECK" && outcome.survey_code)
    return {
      outcome: "ASSIGNED",
      survey_code: String(outcome.survey_code),
      pending_reason: null,
      rule_id: winner ? String(winner.rule_id) : null,
    };
  return {
    outcome: kind,
    survey_code: kind === "ASSIGNED" ? String(outcome.survey_code) : null,
    pending_reason: typeof outcome.pending_reason === "string" ? outcome.pending_reason : null,
    rule_id: winner ? String(winner.rule_id) : null,
  };
}

/**
 * Survey selection for one program: the rules that decide which survey a new case receives.
 * Rules are numbered sentences checked from the top; the first that applies wins. Authors never
 * see the stored document, priorities or identifiers.
 */
export function SelectionWorkspace(p: SelectionProps) {
  const csrf = useCsrf();
  const router = useRouter();
  const compact = useCompactScreen();
  const [doc, setDoc] = useState<RuleDocument>(p.document);
  const [scenarios, setScenarios] = useState<Scenario[]>(p.scenarios);
  const [rowVersion, setRowVersion] = useState(p.version.row_version);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [showChecks, setShowChecks] = useState(false);
  useUnsavedGuard(dirty);
  const draft = p.version.state === "DRAFT";
  const editable = draft && p.access.canEdit && !compact;
  const base = `/bff/rule-set-versions/${p.version.version_id}`;
  const home = `/selection/${p.programId}`;
  const offered = offeredSurveys(p.surveys, doc.allowed_survey_codes);
  const names: Names = { message: (f) => selectionMessage(f, doc, p.fields, p.surveys) };
  const errors = p.findings.filter((f) => f.severity === "E");
  const warnings = p.findings.filter((f) => f.severity === "W");
  // Overlaps are information, not work: they are summed up in one line instead of one box each.
  const listed = p.findings.filter((f) => f.code !== "ASN-007");
  const number = (id: unknown) => doc.rules.findIndex((r) => r.rule_id === id) + 1;
  // Confirmed: a customer exists for whom both rules apply. Possible: the service cannot rule
  // it out (a calculated field or a grouped condition is involved) and does not claim it.
  const pairs = (exact: boolean) =>
    p.findings
      .filter((f) => f.code === "ASN-007" && (f.params.exact === true) === exact)
      .map((f) => `${number(f.params.first)} and ${number(f.params.second)}`);
  const confirmed = pairs(true);
  const possible = pairs(false);
  const overlaps = [...confirmed, ...possible];
  // What a test example may be expected to give: a survey this program can select, waiting,
  // or (only where sending systems may name a survey) a refused request.
  const outcomes = (current: Expected | null) => {
    const codes = toStored(doc).allowed_survey_codes;
    const extra =
      current?.outcome === "ASSIGNED" && current.survey_code && !codes.includes(current.survey_code)
        ? [current.survey_code]
        : [];
    return {
      surveys: [...codes, ...extra].map((code) => {
        const note = surveyStatusNote(p.surveys.find((x) => x.code === code));
        return { code, label: `${surveyName(code, p.surveys)}${note ? ` (${note})` : ""}` };
      }),
      refusal: doc.explicit_request === "ALLOW_LISTED" || current?.outcome === "REQUEST_REJECTED",
    };
  };

  function change(next: RuleDocument) {
    setDoc(next);
    setDirty(true);
    setNotice(null);
  }
  const setRule = (i: number, patch: Partial<Rule>) =>
    change({ ...doc, rules: doc.rules.map((r, n) => (n === i ? { ...r, ...patch } : r)) });

  async function save(nextScenarios: Scenario[] = scenarios): Promise<boolean> {
    setBusy(true);
    setError(null);
    const { status, data } = await bffPost(base, csrf, {
      expected_row_version: rowVersion,
      rule_document: toStored(doc),
      test_scenarios: nextScenarios,
    });
    setBusy(false);
    if (status === 200) {
      setRowVersion(Number(data.row_version));
      setDirty(false);
      setNotice("Draft saved.");
      router.refresh();
      return true;
    }
    setError(
      data.code === "VERSION_CONFLICT"
        ? "Someone else saved this draft while you were editing. Reload the page to see their version; your unsaved changes will be lost."
        : problemMessage(typeof data.code === "string" ? data.code : undefined),
    );
    return false;
  }

  function addRule() {
    const first = suggestedField(p.fields);
    const taken = new Set(doc.rules.map((r) => r.rule_id));
    const rule: Rule = {
      rule_id: slug(`rule-${doc.rules.length + 1}`, taken, "rule"),
      name: "",
      priority: (doc.rules.length + 1) * 10,
      enabled: true,
      when: first
        ? fromGroup({ join: "all", rows: [defaultRow(first)], groups: [] })
        : { always: true },
      then: {
        survey_code: doc.allowed_survey_codes[0] ?? offered[0]?.code ?? "",
      },
      on_unknown: "BLOCK",
    };
    change({ ...doc, rules: [...doc.rules, rule] });
    setOpen(rule.rule_id);
  }
  function move(i: number, direction: -1 | 1) {
    const rules = [...doc.rules];
    const [item] = rules.splice(i, 1);
    rules.splice(i + direction, 0, item!);
    change({ ...doc, rules });
  }
  const resultOf = (id: string) => p.results.find((r) => r.scenario_id === id);

  return (
    <div className="flex flex-col gap-4" data-dirty={dirty ? "true" : "false"}>
      <PageHeader
        title={`Survey selection · ${p.programTitle}`}
        meta={
          <>
            <VersionStatusPill state={p.version.state} />
            <Tag>Version {p.version.version_no}</Tag>
            <TestOnlyTag />
          </>
        }
        description="Decides which survey a new callback case receives. Rules are checked from the top; the first one that applies wins."
      >
        {editable && (
          <Button
            type="button"
            variant="ghost"
            aria-expanded={showChecks}
            onClick={() => setShowChecks((v) => !v)}
          >
            {errors.length > 0 ? (
              <CircleAlert aria-hidden="true" className="text-danger" />
            ) : (
              <CircleCheck aria-hidden="true" className="text-success" />
            )}
            {dirty
              ? "Save to re-check"
              : errors.length > 0
                ? `${errors.length} ${errors.length === 1 ? "thing" : "things"} to fix`
                : warnings.length > 0
                  ? `${warnings.length} to review`
                  : "All checks passed"}
          </Button>
        )}
        {p.access.canSimulate && (
          <Link
            className={buttonVariants({ variant: "secondary" })}
            href={`${home}/simulator?version=${p.version.version_id}`}
          >
            <Play aria-hidden="true" />
            Try an example
          </Link>
        )}
        {editable && (
          <Button
            type="button"
            variant="secondary"
            onClick={() => void save()}
            disabled={busy || !dirty}
          >
            <Save aria-hidden="true" />
            {busy ? "Saving…" : "Save draft"}
          </Button>
        )}
        {!p.version.bundled && (
          <VersionActions
            programId={p.programId}
            versionId={p.version.version_id}
            versionNo={p.version.version_no}
            state={p.version.state}
            rowVersion={rowVersion}
            canEdit={p.access.canEdit}
            hasDraft={p.hasDraft}
            names={names}
            saveFirst={() => save()}
            target={{
              base,
              draftPath: `/bff/program-versions/${p.programVersionId}/rule-sets`,
              draftBody: { based_on_version_id: p.version.version_id },
              draftHref: home,
              home,
              noun: "survey selection",
            }}
          />
        )}
        {p.version.state === "APPROVED" && p.access.canPublish && !p.version.bundled && (
          <PublishVersion versionId={p.version.version_id} rowVersion={rowVersion} base={base} />
        )}
        {isReplaced(p.version.state) && p.access.canPublish && !compact && (
          <RetireVersion base={base} rowVersion={rowVersion} noun="survey selection" />
        )}
      </PageHeader>
      {compact && draft && p.access.canEdit && (
        <Callout kind="info" role="note">
          Survey selection is shown read-only on a small screen. Use a wider screen to edit it.
        </Callout>
      )}
      {error && <Callout kind="error">{error}</Callout>}
      {notice && !dirty && <Callout kind="success">{notice}</Callout>}
      {!draft && <ReadOnlyBanner state={p.version.state} versionNo={p.version.version_no} />}
      {p.version.bundled && (
        <Callout kind="info" role="note">
          This program has never been live, so its survey selection is submitted and approved
          together with the program in{" "}
          <Link className="underline" href={`/setup/programs/${p.programId}`}>
            Program setup
          </Link>
          .
        </Callout>
      )}
      {showChecks && (
        <ValidationSummary
          findings={listed}
          names={names}
          title="Checks on this draft"
          note="Items marked “Needs your acceptance” do not block you: you confirm them when you choose Submit for approval."
        />
      )}
      {showChecks && listed.length === 0 && (
        <Callout kind="success">All checks passed. Nothing needs your attention.</Callout>
      )}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          {doc.rules.length === 0 && (
            <EmptyState title="No rules yet.">
              Every new case receives what “Otherwise” says below. Add a rule to give some customers
              a different survey.
            </EmptyState>
          )}
          <ol
            className="m-0 flex list-none flex-col gap-4 p-0"
            aria-label="Rules, in the order they are checked"
          >
            {doc.rules.map((rule, i) => (
              <li key={rule.rule_id}>
                <Card className="flex flex-col gap-3 p-5" aria-label={`Rule ${i + 1}`}>
                  <div className="flex flex-wrap items-center gap-3">
                    <Tag>{i + 1}</Tag>
                    {editable ? (
                      <input
                        aria-label={`Name of rule ${i + 1}`}
                        className="control min-w-0 flex-1 font-semibold"
                        maxLength={120}
                        placeholder="Name this rule"
                        value={rule.name}
                        onChange={(e) => setRule(i, { name: e.target.value })}
                      />
                    ) : (
                      <strong className="min-w-0 flex-1 font-semibold">{rule.name}</strong>
                    )}
                    <label className="flex items-center gap-2 text-body-sm">
                      <input
                        type="checkbox"
                        className="check"
                        checked={rule.enabled}
                        disabled={!editable}
                        onChange={(e) => setRule(i, { enabled: e.target.checked })}
                      />
                      {rule.enabled ? "On" : "Off"}
                    </label>
                  </div>
                  <p className="m-0 text-body-sm">
                    If {sentence(rule.when, p.fields)} <span aria-hidden="true">→</span> select{" "}
                    <strong className="font-semibold">
                      {surveyName(rule.then.survey_code, p.surveys)}
                    </strong>
                    .
                  </p>
                  {editable && (
                    <div className="flex flex-wrap items-end gap-3">
                      <label className="flex min-w-0 flex-col gap-1.5 text-small font-medium text-ink-2">
                        Survey to select
                        <select
                          className="control"
                          value={rule.then.survey_code}
                          onChange={(e) => setRule(i, { then: { survey_code: e.target.value } })}
                        >
                          {!p.surveys.some((s) => s.code === rule.then.survey_code) && (
                            <option value={rule.then.survey_code}>
                              {rule.then.survey_code || "Choose a survey"}
                            </option>
                          )}
                          <SurveyOptions
                            surveys={offeredSurveys(
                              p.surveys,
                              doc.allowed_survey_codes,
                              rule.then.survey_code,
                            )}
                            permitted={doc.allowed_survey_codes}
                          />
                        </select>
                      </label>
                      <label className="flex min-w-0 flex-col gap-1.5 text-small font-medium text-ink-2">
                        If information is missing
                        <select
                          className="control"
                          value={rule.on_unknown}
                          onChange={(e) =>
                            setRule(i, { on_unknown: e.target.value as Rule["on_unknown"] })
                          }
                        >
                          <option value="BLOCK">Wait for review</option>
                          <option value="SKIP">Skip this rule</option>
                        </select>
                      </label>
                      <Button
                        type="button"
                        variant="ghost"
                        aria-expanded={open === rule.rule_id}
                        onClick={() => setOpen(open === rule.rule_id ? null : rule.rule_id)}
                      >
                        {open === rule.rule_id ? "Done" : "Edit conditions"}
                      </Button>
                    </div>
                  )}
                  {editable && open === rule.rule_id && (
                    <>
                      <ConditionBuilder
                        condition={rule.when}
                        fields={p.fields}
                        lead="This rule applies when"
                        onChange={(next) => setRule(i, { when: next ?? { always: true } })}
                      />
                      <MoveButtons
                        noun={`Rule ${i + 1}`}
                        index={i}
                        count={doc.rules.length}
                        onMove={(d) => move(i, d)}
                        onRemove={() =>
                          change({ ...doc, rules: doc.rules.filter((_, n) => n !== i) })
                        }
                      />
                    </>
                  )}
                  {!editable && rule.on_unknown === "SKIP" && (
                    <p className="m-0 text-small text-ink-secondary">
                      Skipped when information it needs is missing.
                    </p>
                  )}
                </Card>
              </li>
            ))}
          </ol>
          {editable && (
            <div>
              <Button type="button" variant="secondary" onClick={addRule}>
                <Plus aria-hidden="true" />
                Add rule
              </Button>
            </div>
          )}
          <Card className="flex flex-col gap-3 border-dashed p-5" aria-labelledby="sel-otherwise">
            <SectionLabel id="sel-otherwise">Otherwise</SectionLabel>
            {editable ? (
              <>
                <ChoiceGroup
                  legend="When no rule applies"
                  name="otherwise"
                  value={doc.default.action}
                  onChange={(action) =>
                    change({
                      ...doc,
                      default:
                        action === "ASSIGN"
                          ? {
                              action: "ASSIGN",
                              survey_code: doc.allowed_survey_codes[0] ?? offered[0]?.code ?? "",
                            }
                          : { action: "PENDING" },
                    })
                  }
                  options={[
                    { value: "ASSIGN", label: "Select a default survey" },
                    { value: "PENDING", label: "Leave the case waiting for review" },
                  ]}
                />
                {doc.default.action === "ASSIGN" && (
                  <select
                    aria-label="Default survey"
                    className="control sm:max-w-md"
                    value={doc.default.survey_code}
                    onChange={(e) =>
                      change({ ...doc, default: { action: "ASSIGN", survey_code: e.target.value } })
                    }
                  >
                    <SurveyOptions
                      surveys={offeredSurveys(
                        p.surveys,
                        doc.allowed_survey_codes,
                        doc.default.survey_code,
                      )}
                      permitted={doc.allowed_survey_codes}
                    />
                  </select>
                )}
              </>
            ) : (
              <p className="m-0 text-body-sm">
                {doc.default.action === "ASSIGN" ? (
                  <>
                    Select{" "}
                    <strong className="font-semibold">
                      {surveyName(doc.default.survey_code, p.surveys)}
                    </strong>
                    .
                  </>
                ) : (
                  "The case is left waiting for a supervisor to assign a survey."
                )}
              </p>
            )}
          </Card>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="flex flex-col gap-3 p-5" aria-labelledby="sel-checks">
            <SectionLabel id="sel-checks">Checks</SectionLabel>
            {dirty ? (
              <p className="m-0 text-body-sm text-ink-secondary">
                Save the draft to check your latest changes.
              </p>
            ) : !draft && errors.length === 0 ? (
              <p className="m-0 flex items-start gap-2 text-body-sm">
                <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
                This version passed its checks when it was submitted, and every test example still
                passes.
              </p>
            ) : listed.length === 0 && overlaps.length === 0 ? (
              <p className="m-0 flex items-start gap-2 text-body-sm">
                <CircleCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
                Every rule can be reached, every selected survey is live and fits this program, and
                every test example passes.
              </p>
            ) : (
              <>
                <ValidationSummary
                  findings={draft ? listed : errors}
                  names={names}
                  reader={!editable}
                />
                {draft && overlaps.length > 0 && (
                  <p className="m-0 flex items-start gap-2 text-body-sm text-ink-secondary">
                    <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                    <span>
                      {confirmed.length > 0 && (
                        <>
                          <strong className="font-semibold">Can both apply:</strong> rules{" "}
                          {confirmed.join("; ")}. A test example must show which one wins.{" "}
                        </>
                      )}
                      {possible.length > 0 && (
                        <>
                          <strong className="font-semibold">May both apply:</strong> rules{" "}
                          {possible.join("; ")}. This could not be ruled out, so no test example is
                          required.{" "}
                        </>
                      )}
                      The rule higher in the list wins.
                    </span>
                  </p>
                )}
              </>
            )}
          </Card>
          <Card className="flex flex-col gap-3 p-5" aria-labelledby="sel-surveys">
            <SectionLabel id="sel-surveys">Surveys that can be selected</SectionLabel>
            <p className="m-0 flex flex-wrap gap-1.5">
              {toStored(doc).allowed_survey_codes.length === 0 && (
                <span className="text-body-sm text-ink-secondary">None yet.</span>
              )}
              {toStored(doc).allowed_survey_codes.map((code) => (
                <Tag key={code}>{surveyName(code, p.surveys)}</Tag>
              ))}
            </p>
            <DisclosureGroup title="More options" summary="Rarely needed">
              <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
                <legend className="p-0 pb-1 text-small font-medium text-ink-2">
                  Also allow a supervisor to choose
                </legend>
                {listableSurveys(p.surveys, doc.allowed_survey_codes).map((s) => {
                  const note = surveyStatusNote(s);
                  const used =
                    doc.rules.some((r) => r.then.survey_code === s.code) ||
                    (doc.default.action === "ASSIGN" && doc.default.survey_code === s.code);
                  return (
                    <label key={s.code} className="flex items-center gap-2 text-body-sm">
                      <input
                        type="checkbox"
                        className="check"
                        disabled={!editable || used}
                        checked={used || doc.allowed_survey_codes.includes(s.code)}
                        onChange={(e) =>
                          change({
                            ...doc,
                            allowed_survey_codes: e.target.checked
                              ? [...doc.allowed_survey_codes, s.code]
                              : doc.allowed_survey_codes.filter((c) => c !== s.code),
                          })
                        }
                      />
                      {s.title}
                      {note ? ` (${note})` : ""}
                      {used ? " (used by a rule)" : ""}
                    </label>
                  );
                })}
              </fieldset>
              <label className="flex items-start gap-2 text-body-sm">
                <input
                  type="checkbox"
                  className="check mt-0.5"
                  disabled={!editable}
                  checked={doc.explicit_request === "ALLOW_LISTED"}
                  onChange={(e) =>
                    change({
                      ...doc,
                      explicit_request: e.target.checked ? "ALLOW_LISTED" : "DISABLED",
                    })
                  }
                />
                <span>
                  <strong className="font-semibold">
                    Allow external systems to choose a survey
                  </strong>
                  <br />
                  Off is recommended. When on, a sending system may name one of the surveys above,
                  and the approver is asked to accept it.
                </span>
              </label>
            </DisclosureGroup>
          </Card>
          <CalculatedUsed doc={doc} fields={p.fields} programId={p.programId} />
        </div>
      </div>
      {/* Full width: each row shows a name, the expected result as a list, the outcome in words. */}
      <TableCard
        label="Test examples"
        footer={
          <>
            <span>
              Needed before you can submit: one example per rule, one for “Otherwise”, one with
              missing information where a rule uses optional information, and one for each pair of
              rules that can both apply.
            </span>
            {editable && (
              <AddExample
                fields={p.fields}
                sample={p.sample}
                taken={scenarios.map((s) => s.scenario_id)}
                words={(e) => expectedWords(e, doc, p.surveys)}
                outcomes={outcomes(null)}
                named={
                  // Only where sending systems may name a survey: an example can then say
                  // which survey was named, to show that one outside the list is refused.
                  doc.explicit_request === "ALLOW_LISTED"
                    ? p.surveys.map((x) => ({
                        code: x.code,
                        label: `${x.title}${
                          toStored(doc).allowed_survey_codes.includes(x.code)
                            ? ""
                            : " (not in this program’s list)"
                        }`,
                      }))
                    : null
                }
                simulate={async (variables, requested) => {
                  if (dirty && !(await save())) return null;
                  const { status, data } = await bffPost("/bff/assignment-simulations", csrf, {
                    program_version_id: p.programVersionId,
                    rule_set_version_id: p.version.version_id,
                    variables,
                    ...(requested ? { requested_survey_code: requested } : {}),
                  });
                  return status === 200 ? data : { problem: status };
                }}
                onAdd={async (scenario) => {
                  const next = [...scenarios, scenario];
                  setScenarios(next);
                  await save(next);
                }}
              />
            )}
          </>
        }
      >
        <Table className="min-w-[760px]">
          <caption className="sr-only">Test examples and their results</caption>
          <thead>
            <tr>
              <Th>Test example</Th>
              <Th>Should give</Th>
              <Th>Result</Th>
              {editable && <Th>Actions</Th>}
            </tr>
          </thead>
          <tbody>
            {scenarios.length === 0 && (
              <Tr>
                <Td colSpan={editable ? 4 : 3} className="text-ink-secondary">
                  No test examples yet. An example is a synthetic customer together with the survey
                  that customer should receive.
                </Td>
              </Tr>
            )}
            {scenarios.map((s) => {
              const result = resultOf(s.scenario_id);
              const choices = outcomes(s.expected);
              const note = result ? availabilityWords(result) : "";
              return (
                <Tr key={s.scenario_id}>
                  <Td>{s.name}</Td>
                  <Td>
                    {editable ? (
                      <span className="flex flex-col items-start gap-1">
                        <select
                          aria-label={`What “${s.name}” should give`}
                          className="control w-full min-w-72"
                          value={expectedChoice(s.expected)}
                          onChange={(e) => {
                            const next = expectedFromChoice(e.target.value);
                            if (!next) return;
                            // The author's own expectation: nothing is taken from a result.
                            setScenarios(
                              scenarios.map((x) =>
                                x.scenario_id === s.scenario_id ? { ...x, expected: next } : x,
                              ),
                            );
                            setDirty(true);
                            setNotice(null);
                          }}
                        >
                          <ExpectedOptions {...choices} />
                        </select>
                        {s.expected.outcome === "ASSIGNED" && s.expected.rule_id !== undefined && (
                          <span className="text-small text-ink-secondary">
                            {s.expected.rule_id === null
                              ? "by “Otherwise”"
                              : `by rule ${number(s.expected.rule_id) || "that was removed"}`}
                          </span>
                        )}
                      </span>
                    ) : (
                      expectedWords(s.expected, doc, p.surveys)
                    )}
                  </Td>
                  <Td>
                    {dirty || !result ? (
                      <span className="text-ink-muted">Save to check</span>
                    ) : (
                      <span className="flex flex-col items-start gap-1">
                        <StatusPill tone={result.passed ? "success" : "danger"}>
                          {result.passed ? "Passes" : "Fails"}
                        </StatusPill>
                        {!result.passed && (
                          <span className="text-small text-ink-secondary">
                            {differenceWords(result, doc, p.surveys)}
                          </span>
                        )}
                        {note && <span className="text-small text-ink-secondary">{note}</span>}
                      </span>
                    )}
                  </Td>
                  {editable && (
                    <Td>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove the test example “${s.name}”`}
                        onClick={() => {
                          setScenarios(scenarios.filter((x) => x.scenario_id !== s.scenario_id));
                          setDirty(true);
                        }}
                      >
                        <Trash2 aria-hidden="true" />
                        Remove
                      </Button>
                    </Td>
                  )}
                </Tr>
              );
            })}
          </tbody>
        </Table>
      </TableCard>
    </div>
  );
}

/** Surveys to choose from: those this program already uses first, then the others that fit.
 * Anything that cannot be used right now says why beside its name. */
function SurveyOptions({ surveys, permitted }: { surveys: SurveyChoice[]; permitted: string[] }) {
  const option = (s: SurveyChoice) => {
    const note = surveyStatusNote(s);
    return (
      <option key={s.code} value={s.code}>
        {s.title}
        {note ? ` (${note})` : ""}
      </option>
    );
  };
  const mine = surveys.filter((s) => permitted.includes(s.code));
  const others = surveys.filter((s) => !permitted.includes(s.code));
  if (mine.length === 0) return <>{others.map(option)}</>;
  return (
    <>
      <optgroup label="Already used by this program">{mine.map(option)}</optgroup>
      {others.length > 0 && (
        <optgroup label="Other surveys that fit this program">{others.map(option)}</optgroup>
      )}
    </>
  );
}

type Outcomes = { surveys: { code: string; label: string }[]; refusal: boolean };

/** What a test example can be expected to give. */
function ExpectedOptions({ surveys, refusal }: Outcomes) {
  return (
    <>
      <optgroup label="Select this survey">
        {surveys.map((s) => (
          <option key={s.code} value={s.code}>
            {s.label}
          </option>
        ))}
      </optgroup>
      <optgroup label="Or">
        <option value={WAITS}>The case waits for review</option>
        {refusal && <option value={REFUSED}>The request is refused</option>}
      </optgroup>
    </>
  );
}

function CalculatedUsed({
  doc,
  fields,
  programId,
}: {
  doc: RuleDocument;
  fields: FieldInfo[];
  programId: string;
}) {
  const used = fields.filter(
    (f) => f.fact.startsWith("derived:") && JSON.stringify(doc.rules).includes(`"${f.fact}"`),
  );
  const all = fields.filter((f) => f.fact.startsWith("derived:"));
  if (all.length === 0) return null;
  return (
    <Card className="flex flex-col gap-2 p-5" aria-labelledby="sel-calc">
      <SectionLabel id="sel-calc">
        Calculated fields {used.length > 0 ? "used" : "available"}
      </SectionLabel>
      {(used.length > 0 ? used : all).map((f) => (
        <p key={f.fact} className="m-0 text-body-sm">
          <strong className="font-semibold">{f.label}</strong> ·{" "}
          {f.options.map((o) => o.label).join(", ")}
        </p>
      ))}
      <p className="m-0 text-small text-ink-secondary">
        Worked out from the customer fields when a case arrives. Defined in{" "}
        <Link className="underline" href={`/setup/programs/${programId}/calculated`}>
          Program setup
        </Link>
        .
      </p>
    </Card>
  );
}

/**
 * Add a test example: name it, enter a synthetic customer and say what should happen. The
 * expected result is the author's own statement. "Suggest from the rules" shows what the saved
 * rules give at the moment and fills the choice in; the author keeps it or picks something
 * else. Nothing is ever filled in or changed without the author.
 */
function AddExample({
  fields,
  sample,
  taken,
  words,
  outcomes,
  named,
  simulate,
  onAdd,
}: {
  fields: FieldInfo[];
  sample: Doc;
  taken: string[];
  words: (e: Expected) => string;
  outcomes: Outcomes;
  named: { code: string; label: string }[] | null;
  simulate: (variables: Doc, requested: string | null) => Promise<Record<string, unknown> | null>;
  onAdd: (scenario: Scenario) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const [customer, setCustomer] = useState<Doc>(sample);
  const [expected, setExpected] = useState<Expected | null>(null);
  const [suggested, setSuggested] = useState<Expected | null>(null);
  const [requested, setRequested] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function suggest() {
    setBusy(true);
    setError(null);
    const result = await simulate(customer, requested || null);
    setBusy(false);
    if (!result) return setError("The draft could not be saved, so the example was not tried.");
    if ("problem" in result)
      return setError(
        result.problem === 422
          ? "This customer does not fit the program’s customer fields, or the rules are not complete yet. Check the values and the rules."
          : problemMessage(result.problem === 429 ? "RATE_LIMITED" : undefined),
      );
    const given = expectedFrom(result);
    setSuggested(given);
    setExpected(given);
  }
  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (!name.trim()) return setError("Give the example a name.");
    if (!expected) return setError("Choose what should happen to this customer.");
    setBusy(true);
    await onAdd({
      scenario_id: slug(name, new Set(taken), "example"),
      name: name.trim(),
      variables: customer,
      requested_survey_code: requested || null,
      expected,
    });
    setBusy(false);
    dialog.current?.close();
  }
  const differs =
    suggested !== null &&
    expected !== null &&
    expectedChoice(suggested) !== expectedChoice(expected);
  return (
    <>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={() => {
          setName("");
          setCustomer(sample);
          setExpected(null);
          setSuggested(null);
          setRequested("");
          setError(null);
          dialog.current?.showModal();
        }}
      >
        <Plus aria-hidden="true" />
        Add example
      </Button>
      <Dialog
        dialogRef={dialog}
        titleId="example-title"
        title="Add a test example"
        description="A synthetic customer and what should happen to that customer. Synthetic data only: do not enter real customer details."
        error={error}
        onSubmit={onSubmit}
        size="lg"
        actions={
          <>
            <Button type="button" variant="secondary" onClick={() => dialog.current?.close()}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !expected}>
              Add example
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ex-name" className="text-small font-medium text-ink-2">
            Name of the example
          </label>
          <input
            id="ex-name"
            className="control"
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <CustomerForm
          fields={fields}
          value={customer}
          onChange={(next) => {
            setCustomer(next);
            setSuggested(null);
          }}
          idPrefix="ex"
          wide
        />
        {named && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="ex-named" className="text-small font-medium text-ink-2">
              Survey named by the sending system
            </label>
            <select
              id="ex-named"
              className="control"
              value={requested}
              onChange={(e) => {
                setRequested(e.target.value);
                setSuggested(null);
              }}
            >
              <option value="">None: the rules decide</option>
              {named.map((n) => (
                <option key={n.code} value={n.code}>
                  {n.label}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="ex-expected" className="text-small font-medium text-ink-2">
            What should happen
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <select
              id="ex-expected"
              className="control min-w-0 flex-1"
              value={expectedChoice(expected)}
              onChange={(e) => setExpected(expectedFromChoice(e.target.value))}
            >
              <option value="">Choose what this customer should receive</option>
              <ExpectedOptions {...outcomes} />
            </select>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => void suggest()}>
              <Play aria-hidden="true" />
              Suggest from the rules
            </Button>
          </div>
          <p className="m-0 text-small text-ink-secondary">
            You decide the expected result. It is saved as you set it and is not changed when the
            rules change; if the rules later give something else, the example fails and says why.
          </p>
        </div>
        {suggested && (
          <Callout kind={differs ? "warning" : "info"} role="note">
            <strong className="font-semibold">The rules as saved give:</strong> {words(suggested)}.{" "}
            {differs
              ? "You have chosen something different, so this example will fail until the rules are changed."
              : "Keep this only if it is what should happen; otherwise choose the result you expect."}
          </Callout>
        )}
      </Dialog>
    </>
  );
}
