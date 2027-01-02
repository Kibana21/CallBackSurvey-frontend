"use client";

import { ChevronRight, CornerDownRight, Lock, OctagonX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, SectionLabel } from "@/components/ui/card";
import { ChoiceGroup } from "@/components/ui/choice-group";
import { StatusPill, Tag, type Tone } from "@/components/ui/status";
import { cn } from "@/lib/cn";
import {
  PROGRESS_WORDS,
  type Flow,
  type FlowBranch,
  type FlowQuestion,
  type FlowStep,
  type PartStatus,
  type Turn,
} from "@/lib/playground";

export type FlowPath = Turn["flow_path"];
type Mark = { label: string; tone: Tone };

const SECTION_TONE: Record<PartStatus, Tone> = {
  DONE: "success",
  CURRENT: "ready",
  UPCOMING: "neutral",
  NOT_NEEDED: "neutral",
  COULD_NOT_BE_DECIDED: "attention",
  NOT_REACHED: "neutral",
  ENDED_HERE: "attention",
};

/**
 * Where one question is on the path of a test. Questions are matched by the opaque reference
 * the service gives each of them, never by title: two questions may share a title. The
 * reference is not shown.
 */
function markOf(path: FlowPath | null, ref: string | undefined, ended: boolean): Mark | null {
  if (!path || !ref) return null;
  if (path.current_ref === ref) return { label: "Current question", tone: "ready" };
  if (path.asked_refs.includes(ref)) return { label: "Asked in this test", tone: "success" };
  if (path.could_not_be_decided_refs.includes(ref))
    return { label: "Could not be determined", tone: "attention" };
  if (path.not_asked_refs.includes(ref))
    return { label: "Not needed for this customer", tone: "neutral" };
  return { label: ended ? "Not reached" : "Still to come", tone: "neutral" };
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const questionId = (ref: string) => `flow-q-${ref}`;
const sectionId = (ref: string) => `flow-s-${ref}`;

/** A way the conversation can end other than by completing. */
function AlternativeEnding({ children }: { children: string }) {
  return (
    <span className="flex items-start gap-1.5 text-small text-ink-secondary">
      <OctagonX aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-attention" />
      <span>
        <span className="font-semibold text-ink-2">Alternative ending · </span>
        {children}
      </span>
    </span>
  );
}

function Branch({ b, onGo }: { b: FlowBranch; onGo: (b: FlowBranch) => void }) {
  if (b.ends || b.goes_to.startsWith("Ended"))
    return <AlternativeEnding>{`if the answer is “${b.when}”: ${b.goes_to}`}</AlternativeEnding>;
  const canGo = !!(b.goes_to_ref || b.goes_to_section_ref);
  return (
    <span className="flex flex-wrap items-center gap-1.5 text-small text-ink-secondary">
      <CornerDownRight aria-hidden="true" className="size-3.5 shrink-0 text-info" />
      <span>If the answer is “{b.when}”: goes to</span>
      {canGo ? (
        <button
          type="button"
          className={cn(
            buttonVariants({ variant: "ghost", size: "sm" }),
            "h-auto whitespace-normal px-1.5 py-0.5 text-left underline",
          )}
          onClick={() => onGo(b)}
        >
          {b.goes_to}
        </button>
      ) : (
        <span>“{b.goes_to}”</span>
      )}
    </span>
  );
}

function QuestionLine({
  q,
  mark,
  target,
  onGo,
}: {
  q: FlowQuestion;
  mark: Mark | null;
  /** This question is where an answer branch the reader followed leads. */
  target: boolean;
  onGo: (b: FlowBranch) => void;
}) {
  const conditional = q.when !== "Always";
  return (
    <div
      id={q.ref ? questionId(q.ref) : undefined}
      tabIndex={-1}
      data-mark={mark?.label}
      className={cn(
        "flex min-w-0 scroll-mt-4 flex-col gap-1 rounded-inner border bg-surface px-3 py-2 outline-none",
        mark?.tone === "ready" ? "border-brand bg-brand-tint" : "border-line",
        conditional && mark?.tone !== "ready" && "border-dashed border-line-strong",
        target && "ring-2 ring-info",
      )}
    >
      <span className="flex flex-wrap items-center gap-1.5 text-body-sm font-semibold">
        <span className="break-words">{q.title}</span>
        {q.kind === "STATEMENT" ? (
          <Tag>Said, no answer needed</Tag>
        ) : (
          <Tag>{q.mandatory ? "Mandatory" : "Optional"}</Tag>
        )}
        {q.checked_privately && (
          <Tag>
            <Lock aria-hidden="true" className="size-3 shrink-0" />
            Checked privately
          </Tag>
        )}
        {mark && q.kind !== "STATEMENT" && (
          <StatusPill tone={mark.tone} className="whitespace-normal">
            {mark.label}
          </StatusPill>
        )}
        {target && <span className="sr-only">(where the answer you followed leads)</span>}
      </span>
      {q.answer && <span className="text-small text-ink-secondary">Answer: {q.answer}</span>}
      <span className="text-small text-ink-secondary">
        {conditional ? `Asked ${lower(q.when)}` : "Always asked in this section"}
      </span>
      {(q.branches ?? []).map((b, i) => (
        <Branch key={i} b={b} onGo={onGo} />
      ))}
      {q.if_declined && (
        <AlternativeEnding>{`if the customer declines: ${q.if_declined}`}</AlternativeEnding>
      )}
    </div>
  );
}

/**
 * The whole conversation of a survey in business words, as a picture and as a list: what is
 * said, the checks the platform makes, every section and question with when it is asked, what an
 * answer leads to, and how a conversation can end. The picture is the normal path from top to
 * bottom, section by section: a section that is always part of the conversation has a solid
 * marker, one that depends on a condition has a dashed one and says the condition, and every way
 * out other than completing is named as an alternative ending where it can happen. Sections open
 * to show their questions; an answer that leads somewhere else can be followed to where it goes.
 * Drawn from what the service describes for this survey version, whatever the program; nothing
 * about any survey is written here. With a test, the path that test took is marked by the
 * service's own references.
 */
export function ConversationFlow({
  flow,
  path = null,
  ended = false,
  ending = null,
}: {
  flow: Flow;
  path?: FlowPath | null;
  ended?: boolean;
  /** How this test ended, in words, when it has. */
  ending?: string | null;
}) {
  const sections = flow.steps.filter((s) => s.kind === "SECTION");
  const holdsCurrent = (s: FlowStep) =>
    !!path?.current_ref && (s.steps ?? []).some((q) => q.ref === path.current_ref);
  const [view, setView] = useState<"picture" | "list">("picture");
  // Compact by default: sections are closed, except the one this test is in.
  const [open, setOpen] = useState<Record<number, boolean>>(() =>
    Object.fromEntries(flow.steps.map((s, i) => [i, holdsCurrent(s)] as const)),
  );
  const [target, setTarget] = useState<string | null>(null);
  const pending = useRef<string | null>(null);
  const all = (value: boolean) => setOpen(Object.fromEntries(flow.steps.map((_, i) => [i, value])));
  const count = (s: FlowStep) =>
    `${s.questions ?? 0} ${s.questions === 1 ? "question" : "questions"}, ${s.mandatory_questions ?? 0} mandatory`;
  const sectionMark = (s: FlowStep): Mark | null => {
    const status = path?.sections.find((x) => x.ref === s.ref)?.status;
    if (!status) return null;
    const label =
      status === "DONE" ? "Asked in this test" : status === "UPCOMING" ? "Still to come" : null;
    return { label: label ?? PROGRESS_WORDS[status], tone: SECTION_TONE[status] };
  };

  // Follow an answer to where it leads: open that section, then move to the question.
  function go(b: FlowBranch) {
    const index = flow.steps.findIndex((s) =>
      b.goes_to_ref
        ? (s.steps ?? []).some((q) => q.ref === b.goes_to_ref)
        : s.ref === b.goes_to_section_ref,
    );
    if (index < 0) return;
    const id = b.goes_to_ref ? questionId(b.goes_to_ref) : sectionId(String(b.goes_to_section_ref));
    pending.current = id;
    setTarget(id);
    setView("picture");
    setOpen((o) => ({ ...o, [index]: true }));
  }
  useEffect(() => {
    if (!pending.current) return;
    const el = document.getElementById(pending.current);
    if (!el) return;
    pending.current = null;
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: "center" });
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <ChoiceGroup
          legend="Show the conversation as"
          name="flow-view"
          value={view}
          options={[
            { value: "picture", label: "Picture" },
            { value: "list", label: "List" },
          ]}
          onChange={setView}
        />
        {view === "picture" && sections.length > 0 && (
          <span className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={() => all(true)}>
              Open all sections
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => all(false)}>
              Close all sections
            </Button>
          </span>
        )}
      </div>
      <div
        className="flex flex-col gap-1.5 rounded-inner border border-line bg-surface px-3 py-2 text-small text-ink-secondary"
        data-testid="flow-legend"
      >
        <p className="m-0 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="font-semibold text-ink-2">How to read this:</span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-3 rounded-full bg-brand" />
            Always asked
          </span>
          <span className="flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="size-3 rounded-full border-2 border-dashed border-brand bg-surface"
            />
            Asked only when a condition is met
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-3 rotate-45 border-2 border-info bg-surface" />
            Checked by the platform
          </span>
          <span className="flex items-center gap-1.5">
            <OctagonX aria-hidden="true" className="size-3.5 text-attention" />
            Alternative ending
          </span>
        </p>
        {path && (
          <p className="m-0 flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-ink-2">
              {ended ? "The path this test took:" : "The path of this test so far:"}
            </span>
            <StatusPill tone="success">Asked in this test</StatusPill>
            {!ended && <StatusPill tone="ready">Current question</StatusPill>}
            <StatusPill tone="neutral">Not needed for this customer</StatusPill>
            <StatusPill tone="attention">Could not be determined</StatusPill>
            <StatusPill tone="neutral">{ended ? "Not reached" : "Still to come"}</StatusPill>
          </p>
        )}
        {path && ending && (
          <p className="m-0" data-testid="flow-ending">
            <span className="font-semibold text-ink-2">This test ended: </span>
            {ending}
          </p>
        )}
      </div>
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Card className="flex min-w-0 flex-col gap-3 p-5 max-sm:p-3" aria-labelledby="fl-main">
          <SectionLabel id="fl-main">The conversation, from start to finish</SectionLabel>
          {view === "list" ? (
            <ol className="m-0 flex list-decimal flex-col gap-2 pl-5 text-body-sm">
              {flow.steps.map((s, i) => (
                <li key={i}>
                  <span className="font-semibold">{s.title}</span>
                  {s.kind === "SECTION" && (
                    <span className="text-ink-secondary">
                      {" "}
                      · {s.when === "Always"
                        ? "Always asked"
                        : `Asked ${lower(s.when ?? "")}`} · {count(s)}
                      {sectionMark(s) ? ` · ${sectionMark(s)!.label}` : ""}
                    </span>
                  )}
                  {s.note && <span className="text-ink-secondary"> · {s.note}</span>}
                  {s.otherwise && (
                    <span className="block text-small text-ink-secondary">
                      Alternative ending, if not: {s.otherwise}
                    </span>
                  )}
                  {s.kind === "SECTION" && (
                    <ul className="m-0 mt-1 flex list-disc flex-col gap-1 pl-5">
                      {(s.steps ?? []).map((q, j) => {
                        const mark = q.kind === "QUESTION" ? markOf(path, q.ref, ended) : null;
                        return (
                          <li key={j}>
                            {q.title}
                            <span className="text-ink-secondary">
                              {q.kind === "STATEMENT"
                                ? " · said, no answer needed"
                                : ` · ${q.mandatory ? "mandatory" : "optional"}`}
                              {q.checked_privately ? " · checked privately" : ""}
                              {q.answer ? ` · answer: ${q.answer}` : ""}
                              {q.when !== "Always" ? ` · asked ${lower(q.when)}` : ""}
                              {mark ? ` · ${mark.label}` : ""}
                            </span>
                            {(q.branches ?? []).map((b, k) => (
                              <span key={k} className="block text-small text-ink-secondary">
                                If the answer is “{b.when}”: {b.ends ? "" : "goes to "}
                                {b.goes_to}
                              </span>
                            ))}
                            {q.if_declined && (
                              <span className="block text-small text-ink-secondary">
                                If declined: {q.if_declined}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <ol className="m-0 flex list-none flex-col gap-0 p-0" data-testid="flow-picture">
              {flow.steps.map((s, i) => {
                const mark = s.kind === "SECTION" ? sectionMark(s) : null;
                const isOpen = open[i] === true;
                const conditional = s.kind === "SECTION" && s.when !== "Always";
                const id = s.ref ? sectionId(s.ref) : undefined;
                return (
                  <li key={i} className="flex gap-3">
                    <span aria-hidden="true" className="flex w-3 flex-col items-center">
                      <span
                        className={cn(
                          "mt-3 size-3 shrink-0",
                          s.kind === "CHECK"
                            ? "rotate-45 border-2 border-info bg-surface"
                            : s.kind === "SECTION"
                              ? conditional
                                ? "rounded-full border-2 border-dashed border-brand bg-surface"
                                : "rounded-full bg-brand"
                              : "rounded-full border-2 border-line-strong bg-surface",
                        )}
                      />
                      {i < flow.steps.length - 1 && <span className="w-px grow bg-line-strong" />}
                    </span>
                    <div
                      id={id}
                      tabIndex={id ? -1 : undefined}
                      data-status={mark?.label}
                      className={cn(
                        "mb-2 flex min-w-0 flex-1 scroll-mt-4 flex-col gap-1.5 rounded-inner border bg-surface px-3 py-2 outline-none",
                        conditional ? "ml-4 border-dashed border-line-strong" : "border-line",
                        mark?.tone === "ready" && "border-solid border-brand",
                        mark?.tone === "success" && "border-l-2 border-l-success",
                        id && target === id && "ring-2 ring-info",
                      )}
                    >
                      {s.kind === "SECTION" ? (
                        <h3 className="m-0">
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            onClick={() => setOpen((o) => ({ ...o, [i]: !isOpen }))}
                            className={cn(
                              buttonVariants({ variant: "ghost" }),
                              "h-auto w-full flex-wrap justify-start gap-1.5 whitespace-normal px-1 py-1 text-left text-ink",
                            )}
                          >
                            <ChevronRight
                              aria-hidden="true"
                              className={cn(
                                "size-4 shrink-0 transition-transform",
                                isOpen && "rotate-90",
                              )}
                            />
                            <span className="break-words">{s.title}</span>
                            <Tag>{count(s)}</Tag>
                            {mark && (
                              <StatusPill tone={mark.tone} className="whitespace-normal">
                                {mark.label}
                              </StatusPill>
                            )}
                          </button>
                        </h3>
                      ) : (
                        <span className="flex flex-wrap items-center gap-1.5 text-body-sm font-semibold">
                          <span className="break-words">{s.title}</span>
                          {s.kind === "CHECK" && <Tag>Checked by the platform</Tag>}
                        </span>
                      )}
                      {s.kind === "SECTION" && (
                        <span className="text-small text-ink-secondary">
                          {conditional ? (
                            <>
                              <span className="font-semibold text-ink-2">Conditional · </span>
                              asked {lower(s.when ?? "")}
                              {mark?.label === PROGRESS_WORDS.NOT_NEEDED &&
                                ". For this customer the condition was not met, so the section was skipped"}
                              {mark?.label === PROGRESS_WORDS.COULD_NOT_BE_DECIDED &&
                                ". For this customer the platform could not tell whether the condition was met"}
                            </>
                          ) : (
                            "Always asked"
                          )}
                        </span>
                      )}
                      {s.kind !== "SECTION" && s.note && s.kind !== "CHECK" && (
                        <span className="text-small text-ink-secondary">{s.note}</span>
                      )}
                      {s.kind === "CHECK" && s.note && s.note !== "Checked by the platform" && (
                        <span className="text-small text-ink-secondary">
                          {s.note.replace(/^Checked by the platform\. /, "")}
                        </span>
                      )}
                      {s.otherwise && (
                        <AlternativeEnding>{`if not: ${s.otherwise}`}</AlternativeEnding>
                      )}
                      {s.kind === "SECTION" && isOpen && (
                        <div className="flex flex-col gap-2 pt-1">
                          {(s.steps ?? []).map((q, j) => (
                            <QuestionLine
                              key={j}
                              q={q}
                              mark={q.kind === "QUESTION" ? markOf(path, q.ref, ended) : null}
                              target={!!q.ref && target === questionId(q.ref)}
                              onGo={go}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="flex flex-col gap-2 p-5" aria-labelledby="fl-ends">
            <SectionLabel id="fl-ends">How a conversation can end</SectionLabel>
            <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-body-sm text-ink-secondary">
              {flow.endings.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <p className="m-0 text-small text-ink-muted">
              “Conversation completed” is the normal ending; every other line is an alternative
              ending. “Not a good time” ends the conversation politely and is not a refusal. “Human
              assistance requested” records the request; no transfer takes place.
            </p>
          </Card>
          <Card className="flex flex-col gap-2 p-5" aria-labelledby="fl-any">
            <SectionLabel id="fl-any">Can happen at any point</SectionLabel>
            <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-body-sm text-ink-secondary">
              {flow.can_happen_at_any_point.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
            <p className="m-0 text-small text-ink-muted">
              Set by the platform. The conversation style supplies the wording.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
