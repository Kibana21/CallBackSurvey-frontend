"use client";

import { Plus, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { ConditionBuilder } from "@/components/ui/condition-builder";
import { DisclosureGroup } from "@/components/ui/disclosure-group";
import { Field } from "@/components/ui/field";
import { MoveButtons } from "@/components/ui/move-buttons";
import { WordingInput } from "@/components/ui/wording-input";
import {
  defaultRow,
  fieldGroups,
  suggestedField,
  isAlways,
  leafSentence,
  sentence,
  type Condition,
  type FieldInfo,
} from "@/lib/conditions";
import {
  addOption,
  ANSWER_TYPES,
  DECLINE_LABELS,
  destinationValue,
  FLAG_LABELS,
  options,
  removeOption,
  setOptionLabel,
  setRequired,
  setType,
  setWording,
  text,
  toText,
  type Destination,
  type Doc,
  type Step,
  type StepType,
} from "@/lib/studio";

export type QuestionContext = {
  /** Customer fields and calculated fields of the program. */
  fields: FieldInfo[];
  /** Answers given before this question. */
  earlier: FieldInfo[];
  /** This question's own answer, for "what happens next". */
  own: FieldInfo | null;
  destinations: Destination[];
  takenKeys: string[];
  indicators: { tag: string; title: string }[];
  clarifications: number;
};

const COMPARE: Record<string, string> = {
  CASE_INSENSITIVE: "The same text (capital letters do not matter)",
  EXACT: "Exactly the same",
  NUMERIC_TOLERANCE: "The same number, within a small difference",
  DATE: "The same date",
};
const isObj = (v: unknown): v is Doc => typeof v === "object" && v !== null && !Array.isArray(v);
const lines = (v: unknown): string[] => (Array.isArray(v) ? (v as string[]) : []);
const spoken = (fields: FieldInfo[]) =>
  fields.filter(
    (f) => f.fact.startsWith("input:") && f.kind !== "array" && f.kind !== "object_array",
  );

/**
 * The question editor. Simple by default: wording, answer type, options where the type has
 * them, mandatory or optional, and when to ask. Everything else is under one collapsed
 * "More options" section, each group collapsed with a one-line summary.
 */
export function QuestionEditor({
  step,
  context,
  disabled,
  position,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
  wordingRef,
  onMoreOptions,
}: {
  step: Step;
  context: QuestionContext;
  disabled: boolean;
  position: { index: number; count: number };
  onChange: (next: Step) => void;
  onMove: (direction: -1 | 1) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  wordingRef?: React.RefObject<HTMLTextAreaElement | null>;
  /** Called when "More options" is opened (journeys record that simple ones never need it). */
  onMoreOptions?: () => void;
}) {
  // "More options" and its first group can be opened together by the shortcut under
  // "When to ask", so changing what happens next is one step away without being in the way.
  const [more, setMore] = useState(false);
  const [next, setNext] = useState(false);
  const statement = step.type === "STATEMENT";
  const choice = step.type === "SINGLE_CHOICE" || step.type === "MULTI_SELECT";
  const conditionFields = [...context.fields, ...context.earlier];
  const set = (name: string, value: unknown) => {
    const next: Doc = { ...step };
    if (value === undefined || value === "" || (Array.isArray(value) && value.length === 0))
      delete next[name];
    else next[name] = value;
    onChange(next as Step);
  };
  const when = step.applicable_if;
  const conditional = !isAlways(when);
  const routes = Array.isArray(step.routes) ? (step.routes as Doc[]) : [];
  const rubric = isObj(step.rubric) ? step.rubric : {};
  const clarification = isObj(step.clarification) ? step.clarification : { max: 1 };
  const expected = isObj(step.expected) ? step.expected : null;
  const examples = Array.isArray(step.examples) ? (step.examples as Doc[]) : [];
  const opts = options(step);
  const rubricSet = ["satisfactory_when", "concern_when", "red_flag_when"].some((k) => rubric[k]);
  const flags = [
    step.yes_candidate_flag,
    step.no_candidate_flag,
    ...opts.map((o) => o.candidate_flag),
  ].filter((f) => f && f !== "OK").length;
  const tags = lines(rubric.indicator_tags);
  const comparable = context.fields.filter(
    (f) => f.fact.startsWith("input:") && f.kind !== "array" && f.kind !== "object_array",
  );

  return (
    <div className="flex flex-col gap-4">
      <Field id="q-wording" label={statement ? "What the assistant says" : "Question wording"}>
        <WordingInput
          id="q-wording"
          inputRef={wordingRef}
          value={text(step.prompt)}
          fields={spoken(context.fields)}
          disabled={disabled}
          placeholder={statement ? "Type what is said…" : "Type the question…"}
          onChange={(value) => onChange(setWording(step, value, context.takenKeys))}
        />
      </Field>
      <ChoiceGroup
        legend="Answer type"
        name="q-type"
        columns
        disabled={disabled}
        value={step.type}
        options={ANSWER_TYPES}
        onChange={(type: StepType) => onChange(setType(step, type, context.clarifications))}
      />
      {choice && (
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="p-0 pb-1.5 text-small font-medium text-ink-2">Answer options</legend>
          {opts.map((o, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <input
                aria-label={`Option ${i + 1}`}
                className="control"
                maxLength={200}
                disabled={disabled}
                placeholder={`Option ${i + 1}`}
                value={text(o.label)}
                onChange={(e) => onChange(setOptionLabel(step, i, e.target.value))}
              />
              {!disabled && opts.length > 2 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove option ${i + 1}`}
                  onClick={() => onChange(removeOption(step, i))}
                >
                  <X aria-hidden="true" />
                </Button>
              )}
            </div>
          ))}
          {!disabled && opts.length < 20 && (
            <div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onChange(addOption(step))}
              >
                <Plus aria-hidden="true" />
                Add option
              </Button>
            </div>
          )}
        </fieldset>
      )}
      {step.type === "NUMBER" && (
        <div className="grid grid-cols-2 gap-3">
          <Field id="q-min" label="Smallest answer">
            <input
              id="q-min"
              className="control"
              inputMode="decimal"
              disabled={disabled}
              value={String(step.minimum ?? "")}
              onChange={(e) => set("minimum", e.target.value.trim())}
            />
          </Field>
          <Field id="q-max" label="Largest answer">
            <input
              id="q-max"
              className="control"
              inputMode="decimal"
              disabled={disabled}
              value={String(step.maximum ?? "")}
              onChange={(e) => set("maximum", e.target.value.trim())}
            />
          </Field>
        </div>
      )}
      {!statement && (
        <ChoiceGroup
          legend="Is an answer required?"
          name="q-required"
          disabled={disabled}
          value={step.required === false ? "optional" : "mandatory"}
          options={[
            { value: "mandatory", label: "Mandatory" },
            { value: "optional", label: "Optional" },
          ]}
          onChange={(v) => onChange(setRequired(step, v === "mandatory"))}
        />
      )}
      <Field id="q-when" label="When to ask">
        <select
          id="q-when"
          className="control"
          disabled={disabled}
          value={conditional ? "when" : "always"}
          onChange={(e) => {
            if (e.target.value === "always") return set("applicable_if", undefined);
            const first = suggestedField(conditionFields);
            if (first) set("applicable_if", defaultRow(first));
          }}
        >
          <option value="always">Always</option>
          <option value="when" disabled={conditionFields.length === 0}>
            Only when…
          </option>
        </select>
      </Field>
      {conditional && (
        <>
          <ConditionBuilder
            lead="Ask when"
            condition={when}
            fields={conditionFields}
            disabled={disabled}
            allowGroups={false}
            onChange={(next) => set("applicable_if", next)}
          />
          <p className="m-0 text-small text-ink-secondary">
            Otherwise the question is skipped and recorded as not applicable.
          </p>
        </>
      )}

      {!statement && (
        <p className="m-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-ink-secondary">
          <span>
            What happens next:{" "}
            {routes.length === 0
              ? "the next question that applies."
              : `${routes.length} ${routes.length === 1 ? "rule" : "rules"} by answer, otherwise the next question.`}
          </span>
          {!disabled && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                if (!more) onMoreOptions?.();
                setMore(true);
                setNext(true);
              }}
            >
              Change what happens next
            </Button>
          )}
        </p>
      )}
      <DisclosureGroup
        title="More options"
        summary="Routing by answer, guidance, answer on file and more"
        open={more}
        onOpenChange={(open) => {
          if (open) onMoreOptions?.();
          setMore(open);
        }}
      >
        <div className="flex flex-col gap-2">
          {!statement && (
            <DisclosureGroup
              title="What happens next"
              open={next}
              onOpenChange={setNext}
              summary={
                routes.length === 0
                  ? "Continue to the next question that applies"
                  : `${routes.length} ${routes.length === 1 ? "rule" : "rules"}`
              }
            >
              <Routes
                routes={routes}
                context={context}
                disabled={disabled}
                onChange={(next) => set("routes", next)}
              />
            </DisclosureGroup>
          )}
          <DisclosureGroup
            title="More conditions"
            summary={conditional ? sentence(when, conditionFields) : "None"}
          >
            <p className="m-0 pb-2 text-body-sm text-ink-secondary">
              Combine conditions, including “any of” groups, for when this is asked.
            </p>
            <ConditionBuilder
              lead="Ask when"
              condition={when}
              fields={conditionFields}
              disabled={disabled}
              onChange={(next) => set("applicable_if", next)}
            />
          </DisclosureGroup>
          {!statement && (
            <>
              <DisclosureGroup
                title="Clarification"
                summary={
                  Number(clarification.max) === 0
                    ? "Do not ask again"
                    : `Ask again up to ${String(clarification.max)} ${Number(clarification.max) === 1 ? "time" : "times"}`
                }
              >
                <div className="flex flex-col gap-3">
                  <Field id="q-clar-max" label="If the answer is unclear, ask again">
                    <select
                      id="q-clar-max"
                      className="control"
                      disabled={disabled}
                      value={String(clarification.max ?? 1)}
                      onChange={(e) =>
                        set("clarification", { ...clarification, max: Number(e.target.value) })
                      }
                    >
                      <option value="0">Never</option>
                      <option value="1">Once</option>
                      <option value="2">Twice</option>
                      <option value="3">Three times</option>
                    </select>
                  </Field>
                  <Field id="q-clar-text" label="How to ask again" hint="Optional.">
                    <input
                      id="q-clar-text"
                      className="control"
                      maxLength={1000}
                      disabled={disabled}
                      value={text(clarification.prompt)}
                      onChange={(e) => {
                        const next: Doc = { ...clarification };
                        if (e.target.value) next.prompt = toText(e.target.value);
                        else delete next.prompt;
                        set("clarification", next);
                      }}
                    />
                  </Field>
                </div>
              </DisclosureGroup>
              <DisclosureGroup
                title="Answer recognition"
                summary={
                  choice
                    ? opts.some((o) => o.aliases?.length)
                      ? "Other wordings added"
                      : "Default"
                    : "Default"
                }
              >
                {choice ? (
                  <div className="flex flex-col gap-3">
                    <p className="m-0 text-body-sm text-ink-secondary">
                      Other ways a customer may say each option, separated by commas. They help the
                      assistant recognise the answer; they are not spoken.
                    </p>
                    {opts.map((o, i) => (
                      <Field key={i} id={`q-alias-${i}`} label={text(o.label) || `Option ${i + 1}`}>
                        <input
                          id={`q-alias-${i}`}
                          className="control"
                          disabled={disabled}
                          value={(o.aliases ?? []).join(", ")}
                          onChange={(e) => {
                            const aliases = e.target.value
                              .split(",")
                              .map((a) => a.trim())
                              .filter(Boolean)
                              .slice(0, 10);
                            onChange({
                              ...step,
                              options: opts.map((x, j) => {
                                if (j !== i) return x;
                                const next = { ...x };
                                if (aliases.length) next.aliases = aliases;
                                else delete next.aliases;
                                return next;
                              }),
                            });
                          }}
                        />
                      </Field>
                    ))}
                  </div>
                ) : (
                  <p className="m-0 text-body-sm text-ink-secondary">
                    Nothing to set for this answer type.
                  </p>
                )}
              </DisclosureGroup>
              <DisclosureGroup
                title="Response handling"
                summary={`If declined: ${(DECLINE_LABELS[String(step.on_decline)] ?? "continue").toLowerCase()}`}
              >
                <div className="flex flex-col gap-3">
                  <Field id="q-decline" label="If the customer declines to answer">
                    <select
                      id="q-decline"
                      className="control"
                      disabled={disabled}
                      value={String(step.on_decline ?? "CONTINUE")}
                      onChange={(e) => set("on_decline", e.target.value)}
                    >
                      {Object.entries(DECLINE_LABELS).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <label className="flex items-start gap-2 text-body-sm">
                    <input
                      type="checkbox"
                      className="check mt-0.5"
                      disabled={disabled}
                      checked={step.confirm_low_confidence === true}
                      onChange={(e) => set("confirm_low_confidence", e.target.checked || undefined)}
                    />
                    Confirm the answer with the customer when the assistant is not sure
                  </label>
                  <label className="flex items-start gap-2 text-body-sm">
                    <input
                      type="checkbox"
                      className="check mt-0.5"
                      disabled={disabled}
                      checked={step.evidence_required === true}
                      onChange={(e) => set("evidence_required", e.target.checked || undefined)}
                    />
                    Keep the customer’s own words as evidence for this answer
                  </label>
                </div>
              </DisclosureGroup>
              <DisclosureGroup
                title="Answer on file (checked privately)"
                summary={
                  expected
                    ? `Checked against ${context.fields.find((f) => f.fact === expected.fact)?.label ?? "a customer field"}`
                    : "Not used"
                }
              >
                <div className="flex flex-col gap-3">
                  <p className="m-0 text-body-sm text-ink-secondary">
                    The platform compares the answer with a customer field without ever sharing that
                    field with the assistant or saying it to the customer.
                  </p>
                  <Field id="q-expected" label="Compare the answer with">
                    <select
                      id="q-expected"
                      className="control"
                      disabled={disabled}
                      value={expected ? String(expected.fact) : ""}
                      onChange={(e) => {
                        const field = comparable.find((f) => f.fact === e.target.value);
                        if (!field) return set("expected", undefined);
                        set("expected", {
                          fact: field.fact,
                          match:
                            field.kind === "integer" || field.kind === "decimal"
                              ? "EXACT"
                              : field.kind === "date"
                                ? "DATE"
                                : field.kind === "enum"
                                  ? "EXACT"
                                  : "CASE_INSENSITIVE",
                        });
                      }}
                    >
                      <option value="">Nothing (not used)</option>
                      {fieldGroups(comparable).map(([group, items]) => (
                        <optgroup key={group} label={group}>
                          {items.map((f) => (
                            <option key={f.fact} value={f.fact}>
                              {f.label}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </Field>
                  {expected && (
                    <Field id="q-match" label="They match when they are">
                      <select
                        id="q-match"
                        className="control"
                        disabled={disabled}
                        value={String(expected.match)}
                        onChange={(e) => {
                          const next: Doc = { fact: expected.fact, match: e.target.value };
                          if (e.target.value === "NUMERIC_TOLERANCE") next.tolerance = "1";
                          set("expected", next);
                        }}
                      >
                        {Object.entries(COMPARE).map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </Field>
                  )}
                </div>
              </DisclosureGroup>
            </>
          )}
          <DisclosureGroup
            title="Assistant instructions"
            summary={
              [
                step.wording_mode === "EXACT" ? "Exact wording" : "",
                lines(step.agent_instructions).length
                  ? `${lines(step.agent_instructions).length} instructions`
                  : "",
              ]
                .filter(Boolean)
                .join(" · ") || "None"
            }
          >
            <div className="flex flex-col gap-3">
              {!statement && (
                <label className="flex items-start gap-2 text-body-sm">
                  <input
                    type="checkbox"
                    className="check mt-0.5"
                    disabled={disabled}
                    checked={step.wording_mode === "EXACT"}
                    onChange={(e) => set("wording_mode", e.target.checked ? "EXACT" : "PARAPHRASE")}
                  />
                  Say the wording exactly as written (otherwise natural wording is allowed)
                </label>
              )}
              <Field
                id="q-instructions"
                label="Instructions for the assistant on this question"
                hint="One instruction per line."
              >
                <textarea
                  id="q-instructions"
                  className="control"
                  disabled={disabled}
                  value={lines(step.agent_instructions).join("\n")}
                  onChange={(e) =>
                    set(
                      "agent_instructions",
                      e.target.value.split("\n").map((l) => l.slice(0, 500)),
                    )
                  }
                  onBlur={(e) =>
                    set(
                      "agent_instructions",
                      e.target.value
                        .split("\n")
                        .map((l) => l.trim())
                        .filter(Boolean)
                        .slice(0, 20),
                    )
                  }
                />
              </Field>
            </div>
          </DisclosureGroup>
          <DisclosureGroup
            title="Conversation examples"
            summary={examples.length ? `${examples.length} added` : "None"}
          >
            <div className="flex flex-col gap-3">
              {examples.map((ex, i) => (
                <div key={i} className="flex flex-col gap-2 rounded-inner border border-line p-2.5">
                  <Field id={`q-ex-c-${i}`} label="The customer says">
                    <input
                      id={`q-ex-c-${i}`}
                      className="control"
                      maxLength={500}
                      disabled={disabled}
                      value={String(ex.customer ?? "")}
                      onChange={(e) =>
                        set(
                          "examples",
                          examples.map((x, j) =>
                            j === i ? { ...x, customer: e.target.value } : x,
                          ),
                        )
                      }
                    />
                  </Field>
                  <Field id={`q-ex-a-${i}`} label="The assistant replies">
                    <input
                      id={`q-ex-a-${i}`}
                      className="control"
                      maxLength={500}
                      disabled={disabled}
                      value={String(ex.agent ?? "")}
                      onChange={(e) =>
                        set(
                          "examples",
                          examples.map((x, j) => (j === i ? { ...x, agent: e.target.value } : x)),
                        )
                      }
                    />
                  </Field>
                  {!disabled && (
                    <div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() =>
                          set(
                            "examples",
                            examples.filter((_, j) => j !== i),
                          )
                        }
                      >
                        <X aria-hidden="true" />
                        Remove example
                      </Button>
                    </div>
                  )}
                </div>
              ))}
              {!disabled && examples.length < 10 && (
                <div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => set("examples", [...examples, { customer: "", agent: "" }])}
                  >
                    <Plus aria-hidden="true" />
                    Add an example
                  </Button>
                </div>
              )}
            </div>
          </DisclosureGroup>
          {!statement && (
            <>
              <DisclosureGroup title="Things to listen for" summary={rubricSet ? "Set" : "Not set"}>
                <div className="flex flex-col gap-3">
                  {(
                    [
                      ["satisfactory_when", "A satisfactory answer"],
                      ["concern_when", "A concern"],
                      ["red_flag_when", "A red flag"],
                    ] as const
                  ).map(([key, label]) => (
                    <Field key={key} id={`q-${key}`} label={label}>
                      <input
                        id={`q-${key}`}
                        className="control"
                        maxLength={500}
                        disabled={disabled}
                        value={String(rubric[key] ?? "")}
                        onChange={(e) => {
                          const next: Doc = { ...rubric };
                          if (e.target.value) next[key] = e.target.value;
                          else delete next[key];
                          set("rubric", Object.keys(next).length ? next : undefined);
                        }}
                      />
                    </Field>
                  ))}
                </div>
              </DisclosureGroup>
              <DisclosureGroup
                title="Indicators"
                summary={
                  [
                    flags ? `${flags} answers marked` : "",
                    tags.length ? `${tags.length} indicators` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ") || "None"
                }
              >
                <div className="flex flex-col gap-3">
                  <p className="m-0 text-body-sm text-ink-secondary">
                    Mark which answers may point to a problem. A person decides; nothing here scores
                    the customer.
                  </p>
                  {step.type === "YES_NO" &&
                    (
                      [
                        ["yes_candidate_flag", "When the answer is Yes, it is"],
                        ["no_candidate_flag", "When the answer is No, it is"],
                      ] as const
                    ).map(([key, label]) => (
                      <Field key={key} id={`q-${key}`} label={label}>
                        <select
                          id={`q-${key}`}
                          className="control"
                          disabled={disabled}
                          value={String(step[key] ?? "")}
                          onChange={(e) => set(key, e.target.value)}
                        >
                          <option value="">Not marked</option>
                          {Object.entries(FLAG_LABELS).map(([value, text_]) => (
                            <option key={value} value={value}>
                              {text_}
                            </option>
                          ))}
                        </select>
                      </Field>
                    ))}
                  {choice &&
                    opts.map((o, i) => (
                      <Field
                        key={i}
                        id={`q-flag-${i}`}
                        label={`“${text(o.label) || `Option ${i + 1}`}” is`}
                      >
                        <select
                          id={`q-flag-${i}`}
                          className="control"
                          disabled={disabled}
                          value={o.candidate_flag ?? ""}
                          onChange={(e) =>
                            onChange({
                              ...step,
                              options: opts.map((x, j) => {
                                if (j !== i) return x;
                                const next = { ...x };
                                if (e.target.value) next.candidate_flag = e.target.value;
                                else delete next.candidate_flag;
                                return next;
                              }),
                            })
                          }
                        >
                          <option value="">Not marked</option>
                          {Object.entries(FLAG_LABELS).map(([value, text_]) => (
                            <option key={value} value={value}>
                              {text_}
                            </option>
                          ))}
                        </select>
                      </Field>
                    ))}
                  {context.indicators.length > 0 ? (
                    <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
                      <legend className="p-0 pb-1 text-small font-medium text-ink-2">
                        This question relates to
                      </legend>
                      {context.indicators.map((t) => (
                        <label key={t.tag} className="flex items-center gap-2 text-body-sm">
                          <input
                            type="checkbox"
                            className="check"
                            disabled={disabled}
                            checked={tags.includes(t.tag)}
                            onChange={(e) => {
                              const list = e.target.checked
                                ? [...tags, t.tag]
                                : tags.filter((x) => x !== t.tag);
                              const next: Doc = { ...rubric };
                              if (list.length) next.indicator_tags = list;
                              else delete next.indicator_tags;
                              set("rubric", Object.keys(next).length ? next : undefined);
                            }}
                          />
                          {t.title}
                        </label>
                      ))}
                    </fieldset>
                  ) : (
                    <p className="m-0 text-small text-ink-muted">
                      Indicators are listed on the Evaluation tab of the survey.
                    </p>
                  )}
                </div>
              </DisclosureGroup>
            </>
          )}
          <DisclosureGroup title="Answer name" summary={step.title}>
            <div className="flex flex-col gap-3">
              <Field
                id="q-title"
                label="Short name"
                hint="How this question is listed in conditions, previews and reports."
              >
                <input
                  id="q-title"
                  className="control"
                  maxLength={120}
                  disabled={disabled}
                  value={step.title}
                  onChange={(e) => onChange({ ...step, title: e.target.value })}
                />
              </Field>
              <Field
                id="q-key"
                label="Name used in reports"
                hint="Created for you. Lower-case letters, numbers and underscores; keep it the same across versions so answers can be compared."
              >
                <input
                  id="q-key"
                  className="control font-mono"
                  maxLength={64}
                  disabled={disabled}
                  value={step.key}
                  onChange={(e) =>
                    onChange({
                      ...step,
                      key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, "_"),
                    })
                  }
                />
              </Field>
            </div>
          </DisclosureGroup>
        </div>
      </DisclosureGroup>

      {!disabled && (
        <MoveButtons
          noun="question"
          index={position.index}
          count={position.count}
          onMove={onMove}
          onDuplicate={onDuplicate}
          onRemove={onRemove}
        />
      )}
    </div>
  );
}

function Routes({
  routes,
  context,
  disabled,
  onChange,
}: {
  routes: Doc[];
  context: QuestionContext;
  disabled: boolean;
  onChange: (next: Doc[]) => void;
}) {
  const own = context.own;
  const all = [...(own ? [own] : []), ...context.fields, ...context.earlier];
  const simple = (when: unknown) =>
    own !== null &&
    isObj(when) &&
    when.fact === own.fact &&
    ["is_true", "is_false", "eq"].includes(String(when.op));
  const answers: { value: string; label: string; when: Condition }[] = !own
    ? []
    : own.kind === "boolean"
      ? [
          { value: "yes", label: "Yes", when: { fact: own.fact, op: "is_true" } },
          { value: "no", label: "No", when: { fact: own.fact, op: "is_false" } },
        ]
      : own.kind === "enum"
        ? own.options.map((o) => ({
            value: o.value,
            label: o.label,
            when: { fact: own.fact, op: "eq", value: o.value },
          }))
        : [];
  const answerValue = (when: Doc) =>
    when.op === "is_true" ? "yes" : when.op === "is_false" ? "no" : String(when.value);
  const update = (i: number, next: Doc) => onChange(routes.map((r, j) => (j === i ? next : r)));
  const firstDestination = context.destinations[0];
  return (
    <div className="flex flex-col gap-3">
      <p className="m-0 text-body-sm text-ink-secondary">
        Without a rule the conversation continues with the next question that applies. A rule can
        only send the conversation forwards.
      </p>
      {routes.map((route, i) => (
        <div key={i} className="flex flex-col gap-2 rounded-inner border border-line p-2.5">
          {simple(route.when) ? (
            <Field id={`q-route-a-${i}`} label="If the answer is">
              <select
                id={`q-route-a-${i}`}
                className="control"
                disabled={disabled}
                value={answerValue(route.when as Doc)}
                onChange={(e) => {
                  const chosen = answers.find((a) => a.value === e.target.value);
                  if (chosen) update(i, { ...route, when: chosen.when });
                }}
              >
                {answers.map((a) => (
                  <option key={a.value} value={a.value}>
                    {a.label}
                  </option>
                ))}
              </select>
            </Field>
          ) : (
            <ConditionBuilder
              lead="When"
              condition={route.when}
              fields={all}
              disabled={disabled}
              onChange={(next) => update(i, { ...route, when: next ?? { always: true } })}
            />
          )}
          <Field id={`q-route-d-${i}`} label="Then">
            <select
              id={`q-route-d-${i}`}
              className="control"
              disabled={disabled}
              value={destinationValue(route.go_to)}
              onChange={(e) => {
                const chosen = context.destinations.find((d) => d.value === e.target.value);
                if (chosen) update(i, { ...route, go_to: chosen.go_to });
              }}
            >
              {!context.destinations.some((d) => d.value === destinationValue(route.go_to)) && (
                <option value={destinationValue(route.go_to)}>
                  A place that is no longer available
                </option>
              )}
              {context.destinations.map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </select>
          </Field>
          {!disabled && (
            <div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onChange(routes.filter((_, j) => j !== i))}
              >
                <X aria-hidden="true" />
                Remove rule
                <span className="sr-only">
                  {isObj(route.when) && typeof route.when.fact === "string"
                    ? ` for ${leafSentence(route.when, all)}`
                    : ""}
                </span>
              </Button>
            </div>
          )}
        </div>
      ))}
      {!disabled && routes.length < 10 && firstDestination && (
        <div className="flex flex-wrap gap-1">
          {answers.length > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                onChange([
                  ...routes,
                  {
                    when: (
                      answers.find(
                        (a) =>
                          !routes.some((r) => JSON.stringify(r.when) === JSON.stringify(a.when)),
                      ) ?? answers[0]!
                    ).when,
                    go_to: firstDestination.go_to,
                  },
                ])
              }
            >
              <Plus aria-hidden="true" />
              Add a rule for an answer
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={all.length === 0}
            onClick={() => {
              const first = all[0];
              if (first)
                onChange([
                  ...routes,
                  { when: { all: [defaultRow(first)] }, go_to: firstDestination.go_to },
                ]);
            }}
          >
            <Plus aria-hidden="true" />
            Add a rule with conditions
          </Button>
        </div>
      )}
    </div>
  );
}
