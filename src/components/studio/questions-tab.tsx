"use client";

import { Library, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { QuestionEditor, type QuestionContext } from "@/components/studio/question-editor";
import { Button } from "@/components/ui/button";
import { Card, SectionLabel } from "@/components/ui/card";
import { ConditionBuilder } from "@/components/ui/condition-builder";
import { DisclosureGroup } from "@/components/ui/disclosure-group";
import { Callout, EmptyState } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { ListRowButton } from "@/components/ui/list-row";
import { MoveButtons } from "@/components/ui/move-buttons";
import { Tag } from "@/components/ui/status";
import { defaultRow, isAlways, sentence, suggestedField, type FieldInfo } from "@/lib/conditions";
import {
  addInlineSection,
  addQuestion,
  answerSummary,
  bodyEnd,
  destinations,
  duplicateSection,
  duplicateStep,
  earlierAnswers,
  insertModule,
  KIND_LABELS,
  move,
  moduleOf,
  readable,
  renameSection,
  sectionKind,
  sections,
  sectionSteps,
  sectionTitle,
  setSection,
  changeModuleVersion,
  type VersionChange,
  setStep,
  steps,
  text,
  withSections,
  withSteps,
  type Doc,
  type LibraryModule,
  type ModuleKind,
  type Section,
  type Step,
} from "@/lib/studio";

export type Selection =
  | { type: "question"; section: number; step: number }
  | { type: "section"; section: number }
  | { type: "insert" }
  | null;

const isObj = (v: unknown): v is Doc => typeof v === "object" && v !== null && !Array.isArray(v);

/** Facts a verification section's own rule can use: its answers and private comparisons. */
function gateFields(section: Section): FieldInfo[] {
  const out: FieldInfo[] = [];
  for (const q of steps(section.inline)) {
    const group = "Answers in this section";
    if (q.type === "YES_NO")
      out.push({
        fact: `answer:${q.key}`,
        label: `Answer to “${q.title}”`,
        group,
        kind: "boolean",
        options: [],
        optional: false,
        classification: null,
      });
    if (isObj(q.expected))
      out.push({
        fact: `answer_match:${q.key}`,
        label: `“${q.title}” compared with the answer on file`,
        group,
        kind: "enum",
        options: [
          { value: "MATCHED", label: "matches" },
          { value: "MISMATCHED", label: "does not match" },
        ],
        optional: false,
        classification: null,
      });
  }
  return out;
}

/**
 * The Questions tab: sections and questions on the left, the editor for the selected item on
 * the right. The same component edits a library module (one list of questions, `single`).
 */
export function QuestionsTab({
  doc,
  onChange,
  editable,
  library,
  fields,
  indicators,
  clarifications,
  single = false,
  styleRequiresVerification = false,
  focus,
  onMoreOptions,
}: {
  doc: Doc;
  onChange: (next: Doc) => void;
  editable: boolean;
  library: LibraryModule[];
  /** Customer fields and calculated fields of the program this is written for. */
  fields: FieldInfo[];
  indicators: { tag: string; title: string }[];
  clarifications: number;
  /** A library module: one list of questions, no sections to add. */
  single?: boolean;
  styleRequiresVerification?: boolean;
  /** Set by a validation finding to open the item it concerns. */
  focus?: { section: number; step: number | null; nonce: number } | null;
  onMoreOptions?: () => void;
}) {
  const list = sections(doc);
  const [selected, setSelected] = useState<Selection>(null);
  const [announce, setAnnounce] = useState("");
  const wordingRef = useRef<HTMLTextAreaElement>(null);
  const [focusWording, setFocusWording] = useState(0);
  const available = library.filter((m) => m.liveVersionNo === m.versionNo);

  useEffect(() => {
    if (focusWording > 0) wordingRef.current?.focus();
  }, [focusWording]);
  // A validation finding asks for an item to be opened: follow it once per request.
  const [followed, setFollowed] = useState(0);
  if (focus && focus.nonce !== followed) {
    setFollowed(focus.nonce);
    setSelected(
      focus.step === null
        ? { type: "section", section: focus.section }
        : { type: "question", section: focus.section, step: focus.step },
    );
    if (focus.step !== null) setFocusWording((n) => n + 1);
  }

  function add(sectionIndex?: number) {
    const result = addQuestion(doc, library, clarifications, sectionIndex);
    onChange(result.doc);
    setSelected({ type: "question", section: result.section, step: result.step });
    setFocusWording((n) => n + 1);
  }

  const current = selected && "section" in selected ? list[selected.section] : undefined;
  const question =
    selected?.type === "question" && current?.inline
      ? steps(current.inline)[selected.step]
      : undefined;

  function questionContext(section: number, step: number, q: Step): QuestionContext {
    const earlier = earlierAnswers(list, library, section, step);
    const own = earlierAnswers(list, library, section, step, true).find(
      (f) => f.fact === `answer:${q.key}`,
    );
    return {
      fields,
      earlier,
      own: own ?? null,
      destinations: destinations(list, library, section, step, !single),
      takenKeys: steps(list[section]?.inline).map((s) => s.key),
      indicators,
      clarifications,
    };
  }

  function moveSection(index: number, direction: -1 | 1) {
    onChange(withSections(doc, move(list, index, direction)));
    setSelected({ type: "section", section: index + direction });
    setAnnounce(
      `${sectionTitle(list[index]!, library)} moved ${direction < 0 ? "up" : "down"}. Position ${index + direction + 1} of ${list.length}.`,
    );
  }

  const empty = list.length === 0 || (single && steps(list[0]?.inline).length === 0);
  return (
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-3">
        <p className="sr-only" role="status" aria-live="polite">
          {announce}
        </p>
        {empty && (
          <EmptyState
            title={
              single ? "This module has no questions yet." : "This survey has no questions yet."
            }
            action={
              editable && (
                <div className="flex flex-wrap gap-2 pt-1.5">
                  <Button type="button" onClick={() => add(single ? 0 : undefined)}>
                    <Plus aria-hidden="true" />
                    Add question
                  </Button>
                  {!single && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={() => setSelected({ type: "insert" })}
                    >
                      <Library aria-hidden="true" />
                      Insert from library
                    </Button>
                  )}
                </div>
              )
            }
          >
            {single
              ? "Add the questions this module asks. Each needs only its wording."
              : "Add a question and type its wording, or insert a ready-made module from the library. Greeting, disclosure and closing come from the conversation style."}
          </EmptyState>
        )}
        {single && list[0] && (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="m-0 text-body-sm text-ink-secondary">
              {steps(list[0].inline).length}{" "}
              {steps(list[0].inline).length === 1 ? "question" : "questions"} ·{" "}
              {KIND_LABELS[sectionKind(list[0], library)]}
              {!isAlways(list[0].inline?.applicable_if)
                ? ` · used only when ${sentence(list[0].inline?.applicable_if, fields)}`
                : ""}
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setSelected({ type: "section", section: 0 })}
            >
              Module settings
            </Button>
          </div>
        )}
        {list.map((section, s) => {
          if (single && empty) return null;
          const inline = !!section.inline;
          const pinned = moduleOf(section, library);
          const title = sectionTitle(section, library);
          const qs = sectionSteps(section, library);
          const on = selected?.type === "section" && selected.section === s;
          const condition = section.inline ? section.inline.applicable_if : section.applicable_if;
          const own = pinned?.definition.applicable_if;
          const newer =
            pinned && pinned.liveVersionNo !== null && pinned.liveVersionNo > pinned.versionNo;
          const conditionFields = [...fields, ...earlierAnswers(list, library, s, -1)];
          return (
            <Card key={`${section.alias}-${s}`} className="flex flex-col overflow-hidden">
              {!single && (
                <ListRowButton
                  selected={on}
                  strong
                  onClick={() => setSelected({ type: "section", section: s })}
                  aria-label={`${title}, section ${s + 1} of ${list.length}. Open section settings`}
                  trailing={
                    <>
                      <Tag>{inline ? "Written in this survey" : "From library"}</Tag>
                      {!inline && section.module && <Tag>version {section.module.version_no}</Tag>}
                      {newer && (
                        <Tag className="border-attention-line bg-attention-soft text-attention">
                          Newer version available
                        </Tag>
                      )}
                      {!inline && !pinned && (
                        <Tag className="border-danger-line bg-danger-soft text-danger-deep">
                          Not available
                        </Tag>
                      )}
                      {sectionKind(section, library) === "IDENTITY" &&
                        styleRequiresVerification && <Tag>Required by the style</Tag>}
                    </>
                  }
                >
                  <span className="flex flex-col gap-0.5">
                    <span>{title}</span>
                    <span className="text-caption font-normal text-ink-secondary">
                      {qs.length} {qs.length === 1 ? "question" : "questions"}
                      {sectionKind(section, library) !== "STANDARD"
                        ? ` · ${KIND_LABELS[sectionKind(section, library)]}`
                        : ""}
                      {!isAlways(own) ? ` · only when ${sentence(own, conditionFields)}` : ""}
                      {!isAlways(condition)
                        ? ` · only when ${sentence(condition, conditionFields)}`
                        : ""}
                    </span>
                  </span>
                </ListRowButton>
              )}
              {inline && (
                <>
                  <ol
                    className="m-0 list-none border-t border-line-soft p-0"
                    aria-label={`Questions in ${title}`}
                  >
                    {qs.map((q, i) => {
                      const active =
                        selected?.type === "question" &&
                        selected.section === s &&
                        selected.step === i;
                      const fieldsHere = [...fields, ...earlierAnswers(list, library, s, i)];
                      const wording = readable(text(q.prompt), fields);
                      return (
                        <li
                          key={`${q.key}-${i}`}
                          className="border-b border-line-soft last:border-b-0"
                        >
                          <ListRowButton
                            selected={active}
                            onClick={() => setSelected({ type: "question", section: s, step: i })}
                            trailing={
                              q.type !== "STATEMENT" && (
                                <Tag>{q.required === false ? "Optional" : "Mandatory"}</Tag>
                              )
                            }
                          >
                            <span className="flex gap-3">
                              <span className="w-4 shrink-0 text-caption text-ink-muted">
                                {i + 1}
                              </span>
                              <span className="flex flex-col gap-0.5">
                                <span className={wording ? "font-semibold" : "text-ink-muted"}>
                                  {wording || "Type the wording…"}
                                </span>
                                <span className="text-caption font-normal text-ink-secondary">
                                  {answerSummary(q)}
                                  {!isAlways(q.applicable_if)
                                    ? ` · asked when ${sentence(q.applicable_if, fieldsHere)}`
                                    : ""}
                                  {Array.isArray(q.routes) && q.routes.length > 0
                                    ? ` · ${q.routes.length} ${q.routes.length === 1 ? "rule" : "rules"} for what happens next`
                                    : ""}
                                </span>
                              </span>
                            </span>
                          </ListRowButton>
                        </li>
                      );
                    })}
                  </ol>
                  {editable && (
                    <div className="border-t border-line-soft px-4 py-3">
                      <Button type="button" variant="secondary" onClick={() => add(s)}>
                        <Plus aria-hidden="true" />
                        Add question
                      </Button>
                    </div>
                  )}
                </>
              )}
              {!inline && qs.length > 0 && (
                // A library module's questions are shown so the whole survey reads top to
                // bottom; they are changed in the Module library, not here.
                <ol
                  className="m-0 list-none border-t border-line-soft bg-surface-muted p-0"
                  aria-label={`Questions in ${title} (from the library, read-only)`}
                >
                  {qs.map((q, i) => (
                    <li
                      key={`${q.key}-${i}`}
                      className="flex items-start justify-between gap-3 border-b border-line-soft px-4 py-2.5 text-body-sm last:border-b-0"
                    >
                      <span className="flex gap-3">
                        <span className="w-4 shrink-0 text-caption text-ink-secondary">
                          {i + 1}
                        </span>
                        <span className="flex flex-col gap-0.5">
                          <span>{readable(text(q.prompt), fields) || q.title}</span>
                          <span className="text-caption text-ink-secondary">
                            {answerSummary(q)}
                            {!isAlways(q.applicable_if)
                              ? ` · asked when ${sentence(q.applicable_if, [...fields, ...earlierAnswers(list, library, s, i)])}`
                              : ""}
                          </span>
                        </span>
                      </span>
                      {q.type !== "STATEMENT" && (
                        <Tag>{q.required === false ? "Optional" : "Mandatory"}</Tag>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          );
        })}
        {editable && !single && list.length > 0 && (
          <div className="flex flex-wrap items-center justify-center gap-2 border-t border-dashed border-line-strong pt-3">
            {/* Always one step away: the question goes into the last section written here, or
                into a new "Questions" section when there is none yet. */}
            {!list.some((x) => x.inline && (x.inline.kind ?? "STANDARD") === "STANDARD") && (
              <Button type="button" variant="secondary" onClick={() => add()}>
                <Plus aria-hidden="true" />
                Add question
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                const at = bodyEnd(doc, library);
                onChange(addInlineSection(doc, "New section", at));
                setSelected({ type: "section", section: at });
              }}
            >
              <Plus aria-hidden="true" />
              Add section
            </Button>
            <Button type="button" variant="ghost" onClick={() => setSelected({ type: "insert" })}>
              <Library aria-hidden="true" />
              Insert from library
            </Button>
          </div>
        )}
      </div>

      <Card
        className="flex min-w-0 flex-col gap-4 p-5 xl:sticky xl:top-4"
        aria-labelledby="studio-panel"
      >
        {selected?.type === "insert" ? (
          <InsertPanel
            modules={available}
            doc={doc}
            library={library}
            fields={fields}
            onInsert={(module, at) => {
              onChange(insertModule(doc, module, at));
              setSelected({ type: "section", section: at });
              setAnnounce(`${module.title} inserted.`);
            }}
            onClose={() => setSelected(null)}
          />
        ) : question && current && selected?.type === "question" ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <SectionLabel id="studio-panel">
                Question {selected.step + 1}
                {single ? "" : ` · ${sectionTitle(current, library)}`}
              </SectionLabel>
              <Button type="button" variant="secondary" size="sm" onClick={() => setSelected(null)}>
                Done
              </Button>
            </div>
            <QuestionEditor
              step={question}
              context={questionContext(selected.section, selected.step, question)}
              disabled={!editable}
              wordingRef={wordingRef}
              onMoreOptions={onMoreOptions}
              position={{ index: selected.step, count: steps(current.inline).length }}
              onChange={(next) => onChange(setStep(doc, selected.section, selected.step, next))}
              onMove={(direction) => {
                onChange(
                  setSection(doc, selected.section, {
                    ...current,
                    inline: withSteps(
                      current.inline!,
                      move(steps(current.inline), selected.step, direction),
                    ),
                  }),
                );
                setSelected({ ...selected, step: selected.step + direction });
                setAnnounce(
                  `Question moved ${direction < 0 ? "up" : "down"}. Position ${selected.step + direction + 1} of ${steps(current.inline).length}.`,
                );
              }}
              onDuplicate={() => {
                onChange(
                  setSection(doc, selected.section, {
                    ...current,
                    inline: duplicateStep(current.inline!, selected.step),
                  }),
                );
                setSelected({ ...selected, step: selected.step + 1 });
              }}
              onRemove={() => {
                onChange(
                  setSection(doc, selected.section, {
                    ...current,
                    inline: withSteps(
                      current.inline!,
                      steps(current.inline).filter((_, i) => i !== selected.step),
                    ),
                  }),
                );
                setSelected(null);
              }}
            />
          </>
        ) : current && selected?.type === "section" ? (
          <SectionPanel
            section={current}
            index={selected.section}
            count={list.length}
            doc={doc}
            library={library}
            fields={[...fields, ...earlierAnswers(list, library, selected.section, -1)]}
            programFields={fields}
            editable={editable}
            single={single}
            locked={sectionKind(current, library) === "IDENTITY" && styleRequiresVerification}
            onChange={(next) => onChange(setSection(doc, selected.section, next))}
            onVersion={(versionNo) => {
              const result = changeModuleVersion(doc, selected.section, versionNo, library);
              onChange(result.doc);
              return result;
            }}
            onRename={(title) => onChange(renameSection(doc, selected.section, title))}
            onMove={(direction) => moveSection(selected.section, direction)}
            onDuplicate={() => {
              onChange(duplicateSection(doc, selected.section, library));
              setSelected({ type: "section", section: selected.section + 1 });
            }}
            onRemove={() => {
              onChange(
                withSections(
                  doc,
                  list.filter((_, i) => i !== selected.section),
                ),
              );
              setSelected(null);
            }}
          />
        ) : (
          <>
            <SectionLabel id="studio-panel">
              {single ? "Question" : "Question or section"}
            </SectionLabel>
            <p className="m-0 text-body-sm text-ink-secondary">
              {editable
                ? "Choose a question to change it, or add a new one. A question needs only its wording: it is a mandatory Yes / No question, asked always, unless you say otherwise."
                : "Choose a question to see its details."}
            </p>
          </>
        )}
      </Card>
    </div>
  );
}

function SectionPanel({
  section,
  index,
  count,
  doc,
  library,
  fields,
  programFields,
  editable,
  single,
  locked,
  onChange,
  onVersion,
  onRename,
  onMove,
  onDuplicate,
  onRemove,
}: {
  section: Section;
  index: number;
  count: number;
  doc: Doc;
  library: LibraryModule[];
  fields: FieldInfo[];
  programFields: FieldInfo[];
  editable: boolean;
  single: boolean;
  locked: boolean;
  onChange: (next: Section) => void;
  /** Change the pinned library version; returns what was brought in line and what was not. */
  onVersion: (versionNo: number) => VersionChange;
  onRename: (title: string) => void;
  onMove: (direction: -1 | 1) => void;
  onDuplicate: () => void;
  onRemove: () => void;
}) {
  const inline = section.inline;
  const pinned = moduleOf(section, library);
  const title = sectionTitle(section, library);
  const versions = library.filter((m) => m.code === section.module?.module_code);
  const newer =
    pinned && pinned.liveVersionNo !== null && pinned.liveVersionNo > pinned.versionNo
      ? pinned.liveVersionNo
      : null;
  const condition = inline ? inline.applicable_if : section.applicable_if;
  const setCondition = (next: unknown) => {
    if (inline) {
      const def: Doc = { ...inline };
      if (next === undefined) delete def.applicable_if;
      else def.applicable_if = next;
      onChange({ ...section, inline: def as Section["inline"] });
    } else {
      const out: Doc = { ...section };
      if (next === undefined) delete out.applicable_if;
      else out.applicable_if = next;
      onChange(out as Section);
    }
  };
  const kind = sectionKind(section, library);
  const gate = inline && isObj(inline.gate) ? inline.gate : null;
  const missing = pinned
    ? pinned.needs.filter((f) => !programFields.some((x) => x.fact === f))
    : [];
  void doc;
  const [changed, setChanged] = useState<VersionChange | null>(null);
  return (
    <>
      <SectionLabel id="studio-panel">
        {single ? "Module settings" : `Section · ${title}`}
      </SectionLabel>
      {changed && (
        <Callout kind={changed.toCorrect.length > 0 ? "warning" : "success"}>
          <strong className="font-semibold">
            This section now uses version {section.module?.version_no}.
          </strong>{" "}
          {changed.added.length > 0 &&
            `Added to “Things to listen for” on the Evaluation tab: ${changed.added.join(", ")}. `}
          {changed.noLongerUsed.length > 0 &&
            `No longer used by this module but kept in your list (nothing was removed): ${changed.noLongerUsed.join(", ")}. `}
          {changed.toCorrect.length === 0
            ? "Nothing else in this survey needs to change."
            : "Please correct the following before you submit:"}
          {changed.toCorrect.length > 0 && (
            <ul className="m-0 mt-1 list-disc pl-5">
              {changed.toCorrect.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </Callout>
      )}
      {!inline && !pinned && (
        <Callout kind="error" role="note">
          This library module or version is not available. Choose another version or remove the
          section.
        </Callout>
      )}
      {newer !== null && (
        <Callout kind="warning" role="note">
          <strong className="font-semibold">
            A newer version of this library module is live (version {newer}).
          </strong>{" "}
          This survey keeps using version {pinned?.versionNo} until you update it.
          {editable && (
            <span className="mt-2 block">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setChanged(onVersion(newer))}
              >
                Update to version {newer}
              </Button>
            </span>
          )}
        </Callout>
      )}
      {missing.length > 0 && (
        <Callout kind="warning" role="note">
          This module uses customer fields the chosen program does not provide. The checks will say
          which.
        </Callout>
      )}
      {inline ? (
        <Field id="sec-title" label={single ? "Module name" : "Section name"}>
          <input
            id="sec-title"
            className="control"
            maxLength={120}
            disabled={!editable}
            value={inline.title}
            onChange={(e) => onRename(e.target.value)}
          />
        </Field>
      ) : (
        <Field
          id="sec-version"
          label="Library version"
          hint="Your survey always uses exactly the version chosen here."
        >
          <select
            id="sec-version"
            className="control"
            disabled={!editable}
            value={String(section.module?.version_no ?? "")}
            onChange={(e) => setChanged(onVersion(Number(e.target.value)))}
          >
            {!pinned && (
              <option value={String(section.module?.version_no ?? "")}>Not available</option>
            )}
            {versions.map((v) => (
              <option key={v.versionNo} value={v.versionNo}>
                Version {v.versionNo}
                {v.liveVersionNo === v.versionNo ? " · live" : " · replaced"}
              </option>
            ))}
          </select>
        </Field>
      )}
      <Field
        id="sec-when"
        label={single ? "When this module is used" : "When to include this section"}
      >
        <select
          id="sec-when"
          className="control"
          disabled={!editable || fields.length === 0}
          value={isAlways(condition) ? "always" : "when"}
          onChange={(e) => {
            const first = suggestedField(fields);
            if (e.target.value === "always") setCondition(undefined);
            else if (first) setCondition(defaultRow(first));
          }}
        >
          <option value="always">Always</option>
          <option value="when">Only when…</option>
        </select>
      </Field>
      {!isAlways(condition) && (
        <ConditionBuilder
          lead="Include when"
          condition={condition}
          fields={fields}
          disabled={!editable}
          onChange={setCondition}
        />
      )}
      {!inline && pinned && !isAlways(pinned.definition.applicable_if) && (
        <p className="m-0 text-small text-ink-secondary">
          The library module is itself only used when{" "}
          {sentence(pinned.definition.applicable_if, fields)}. Your condition is added to that.
        </p>
      )}
      {!inline && pinned && (
        <div className="flex flex-col gap-1.5">
          <SectionLabel as="h3">Questions in this module</SectionLabel>
          <ol className="m-0 flex list-decimal flex-col gap-1 pl-5 text-body-sm">
            {steps(pinned.definition).map((q) => (
              <li key={q.key}>{readable(text(q.prompt), programFields) || q.title}</li>
            ))}
          </ol>
          <p className="m-0 text-small text-ink-muted">
            Library content is edited in the Module library.
          </p>
        </div>
      )}
      {inline && (
        <DisclosureGroup
          title="More options"
          summary={
            kind === "STANDARD"
              ? "Section type: questions"
              : `Section type: ${KIND_LABELS[kind].toLowerCase()}`
          }
        >
          <div className="flex flex-col gap-3">
            <Field
              id="sec-kind"
              label="Section type"
              hint="Verification comes before the questions; a conclusion comes last."
            >
              <select
                id="sec-kind"
                className="control"
                disabled={!editable}
                value={kind}
                onChange={(e) => {
                  const next = e.target.value as ModuleKind;
                  const def: Doc = { ...inline, kind: next };
                  if (next === "IDENTITY") {
                    const own = gateFields({ ...section, inline });
                    const first = own.find((f) => f.fact.startsWith("answer_match:")) ?? own[0];
                    def.gate = {
                      pass_when: first
                        ? first.kind === "boolean"
                          ? { fact: first.fact, op: "is_true" }
                          : { fact: first.fact, op: "eq", value: "MATCHED" }
                        : { always: true },
                      max_attempts: 2,
                      on_fail: "END_UNVERIFIABLE",
                    };
                  } else delete def.gate;
                  onChange({ ...section, inline: def as Section["inline"] });
                }}
              >
                {(Object.keys(KIND_LABELS) as ModuleKind[]).map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABELS[k]}
                  </option>
                ))}
              </select>
            </Field>
            {kind === "IDENTITY" && gate && (
              <>
                <ConditionBuilder
                  lead="The customer is verified when"
                  condition={gate.pass_when}
                  fields={gateFields(section)}
                  disabled={!editable}
                  onChange={(next) =>
                    onChange({
                      ...section,
                      inline: {
                        ...inline,
                        gate: { ...gate, pass_when: next ?? { always: true } },
                      } as Section["inline"],
                    })
                  }
                />
                <Field id="sec-fail" label="If the customer cannot be verified">
                  <select
                    id="sec-fail"
                    className="control"
                    disabled={!editable}
                    value={String(gate.on_fail)}
                    onChange={(e) =>
                      onChange({
                        ...section,
                        inline: {
                          ...inline,
                          gate: { ...gate, on_fail: e.target.value },
                        } as Section["inline"],
                      })
                    }
                  >
                    <option value="END_UNVERIFIABLE">End the call as not verified</option>
                    <option value="HANDOFF">Hand over to a person</option>
                  </select>
                </Field>
              </>
            )}
          </div>
        </DisclosureGroup>
      )}
      {editable && !single && (
        <>
          {locked && (
            <p className="m-0 text-small text-ink-secondary">
              The conversation style requires customer verification, so this section cannot be
              removed.
            </p>
          )}
          <MoveButtons
            noun="section"
            index={index}
            count={count}
            onMove={onMove}
            onDuplicate={onDuplicate}
            onRemove={onRemove}
            removable={!locked}
          />
        </>
      )}
    </>
  );
}

function InsertPanel({
  modules,
  doc,
  library,
  fields,
  onInsert,
  onClose,
}: {
  modules: LibraryModule[];
  doc: Doc;
  library: LibraryModule[];
  fields: FieldInfo[];
  onInsert: (module: LibraryModule, at: number) => void;
  onClose: () => void;
}) {
  const list = sections(doc);
  const [at, setAt] = useState(bodyEnd(doc, library));
  const has = (kind: ModuleKind) => list.some((s) => sectionKind(s, library) === kind);
  const place = (module: LibraryModule) =>
    module.kind === "OPENING"
      ? 0
      : module.kind === "CONCLUSION"
        ? list.length
        : module.kind === "IDENTITY"
          ? list.findIndex((s) => sectionKind(s, library) === "STANDARD") < 0
            ? Math.min(at, list.length)
            : list.findIndex((s) => sectionKind(s, library) === "STANDARD")
          : at;
  return (
    <>
      <div className="flex items-center justify-between gap-3">
        <SectionLabel id="studio-panel">Insert from library</SectionLabel>
        <Button type="button" variant="secondary" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
      {list.length > 0 && (
        <Field id="ins-at" label="Where">
          <select
            id="ins-at"
            className="control"
            value={at}
            onChange={(e) => setAt(Number(e.target.value))}
          >
            {list.map((s, i) => (
              <option key={i} value={i}>
                Before “{sectionTitle(s, library)}”
              </option>
            ))}
            <option value={list.length}>At the end</option>
          </select>
        </Field>
      )}
      {modules.length === 0 ? (
        <p className="m-0 text-body-sm text-ink-secondary">
          The library has no live modules yet. Create them in the Module library.
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Library modules">
          {modules.map((m) => {
            const missing = m.needs.filter((f) => !fields.some((x) => x.fact === f));
            const single = m.kind !== "STANDARD" && has(m.kind);
            const blocked = missing.length > 0 || single;
            return (
              <li
                key={m.code}
                className="flex flex-wrap items-center justify-between gap-2 rounded-inner border border-line px-3 py-2.5"
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-body-sm font-semibold">{m.title}</span>
                  <span className="text-caption text-ink-muted">
                    {steps(m.definition).length}{" "}
                    {steps(m.definition).length === 1 ? "question" : "questions"} · version{" "}
                    {m.versionNo} · {KIND_LABELS[m.kind]}
                  </span>
                  {missing.length > 0 && (
                    <span className="text-caption text-attention">
                      Not available here: it needs customer fields this program does not have.
                    </span>
                  )}
                  {single && missing.length === 0 && (
                    <span className="text-caption text-ink-muted">
                      This survey already has a section of this type.
                    </span>
                  )}
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={blocked}
                  aria-label={`Insert ${m.title}`}
                  onClick={() => onInsert(m, place(m))}
                >
                  Insert
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
