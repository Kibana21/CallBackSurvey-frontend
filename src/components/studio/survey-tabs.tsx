"use client";

import { Lock, Play, Plus, Save, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { bffPost, useCsrf } from "@/components/csrf";
import { CustomerForm } from "@/components/customer-form";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, SectionLabel } from "@/components/ui/card";
import { DiffView, type DiffEntry } from "@/components/ui/diff-view";
import { DisclosureGroup } from "@/components/ui/disclosure-group";
import { Callout, EmptyState } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Tag } from "@/components/ui/status";
import { Table, TableCard, Td, Th, Tr } from "@/components/ui/table";
import { WordingInput } from "@/components/ui/wording-input";
import { VersionStatusPill } from "@/components/version-status";
import { protectionLabel, sentence, type FieldInfo } from "@/lib/conditions";
import { LIFECYCLE_COMMAND_LABELS, personLabel, SHARING_LABELS, utcMinute } from "@/lib/labels";
import {
  code,
  defaultSharing,
  fieldsUsed,
  options,
  OUTCOMES,
  privateFields,
  sampleAnswers,
  sampleCustomer,
  sections,
  sectionSteps,
  sectionTitle,
  SHARING_ORDER,
  text,
  toText,
  type Doc,
  type LibraryModule,
  type Step,
  type Style,
} from "@/lib/studio";

const isObj = (v: unknown): v is Doc => typeof v === "object" && v !== null && !Array.isArray(v);
const PLATFORM_RULES = [
  "Never claims to be a person.",
  "Never asks for passwords, one-time codes or secret values.",
  "Never mentions tools, flags, scoring or internal systems.",
  "Asks one question at a time and records the answer before moving on.",
  "Never reveals an answer that is checked privately.",
  "Always gives the automated-assistant and recording disclosure before any question.",
];

// --- Conversation ----------------------------------------------------------------------------

export function ConversationTab({
  doc,
  onChange,
  editable,
  styles,
  fields,
  canOpenStyle,
}: {
  doc: Doc;
  onChange: (next: Doc) => void;
  editable: boolean;
  styles: Style[];
  fields: FieldInfo[];
  canOpenStyle: boolean;
}) {
  const ref = isObj(doc.profile) ? doc.profile : null;
  const live = styles.filter((s) => s.liveVersionNo === s.versionNo);
  const current = ref
    ? styles.find((s) => s.code === ref.profile_code && s.versionNo === ref.version_no)
    : undefined;
  const overrides = ref && isObj(ref.overrides) ? ref.overrides : {};
  const def = current?.definition ?? {};
  const opening = isObj(def.opening) ? def.opening : {};
  const conclusion = isObj(def.conclusion) ? def.conclusion : {};
  const persona = isObj(def.persona) ? def.persona : {};
  // Before the customer is verified only fields that may be shared from the start can be said.
  const early = fields.filter(
    (f) =>
      f.fact.startsWith("input:") &&
      f.classification === "INTERNAL" &&
      f.kind !== "array" &&
      f.kind !== "object_array",
  );
  const setOverride = (key: string, value: string, standard: string) => {
    if (!ref) return;
    const next: Doc = { ...overrides };
    if (value.trim() === "" || value === standard) delete next[key];
    else next[key] = toText(value);
    const profile: Doc = { ...ref };
    if (Object.keys(next).length) profile.overrides = next;
    else delete profile.overrides;
    onChange({ ...doc, profile });
  };
  const newer =
    current && current.liveVersionNo !== null && current.liveVersionNo > current.versionNo;
  return (
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <Card className="flex min-w-0 flex-col gap-4 p-5" aria-labelledby="conv-main">
        <SectionLabel id="conv-main">How the conversation opens and closes</SectionLabel>
        <Field
          id="conv-style"
          label="Conversation style"
          hint="The style supplies the assistant’s manner, the disclosures and what is said when a call cannot continue."
        >
          <select
            id="conv-style"
            className="control"
            disabled={!editable}
            value={current ? `${current.code}|${current.versionNo}` : ""}
            onChange={(e) => {
              const [styleCode, version] = e.target.value.split("|");
              if (!styleCode) return;
              onChange({
                ...doc,
                profile: { profile_code: styleCode, version_no: Number(version) },
              });
            }}
          >
            {!current && <option value="">Choose a style</option>}
            {current && current.liveVersionNo !== current.versionNo && (
              <option value={`${current.code}|${current.versionNo}`}>
                {current.title} · version {current.versionNo} (replaced)
              </option>
            )}
            {live.map((s) => (
              <option key={s.code} value={`${s.code}|${s.versionNo}`}>
                {s.title} · version {s.versionNo}
              </option>
            ))}
          </select>
        </Field>
        {newer && (
          <Callout kind="warning" role="note">
            A newer version of this style is live. This survey keeps version {current.versionNo}{" "}
            until you choose the newer one above.
          </Callout>
        )}
        {!current ? (
          <p className="m-0 text-body-sm text-ink-secondary">
            Choose a style to see and adjust the greeting and the closing.
          </p>
        ) : (
          <>
            {(
              [
                ["greeting", "Greeting", text(opening.greeting), early],
                ["purpose", "Why we are calling", text(opening.purpose), early],
                [
                  "closing",
                  "Closing",
                  text(conclusion.closing),
                  fields.filter(
                    (f) =>
                      f.fact.startsWith("input:") &&
                      f.kind !== "array" &&
                      f.kind !== "object_array",
                  ),
                ],
              ] as const
            ).map(([key, label, standard, usable]) => (
              <Field
                key={key}
                id={`conv-${key}`}
                label={label}
                hint={
                  overrides[key]
                    ? "Changed for this survey. Clear the text to use the style’s wording again."
                    : "From the style. Type to change it for this survey only."
                }
              >
                <WordingInput
                  id={`conv-${key}`}
                  rows={2}
                  disabled={!editable}
                  fields={usable}
                  value={text(overrides[key]) || standard}
                  onChange={(value) => setOverride(key, value, standard)}
                />
              </Field>
            ))}
            <p className="m-0 text-small text-ink-secondary">
              Nothing about the purchase or request can be said before the customer is verified; the
              checks refuse wording that would.
            </p>
          </>
        )}
      </Card>
      <div className="flex min-w-0 flex-col gap-4">
        {current && (
          <Card className="flex flex-col gap-3 p-5" aria-labelledby="conv-style-card">
            <SectionLabel id="conv-style-card">From the style · {current.title}</SectionLabel>
            <dl className="m-0 flex flex-col gap-2 text-body-sm">
              <div>
                <dt className="text-small text-ink-muted">The assistant introduces itself as</dt>
                <dd className="m-0 font-medium">{String(persona.display_name ?? "—")}</dd>
              </div>
              <div>
                <dt className="text-small text-ink-muted">Manner</dt>
                <dd className="m-0">{String(persona.tone ?? "—")}</dd>
              </div>
              <div>
                <dt className="text-small text-ink-muted">Customer verification</dt>
                <dd className="m-0">
                  {def.identity_verification === "NOT_REQUIRED"
                    ? "Not required by this style"
                    : "Required"}
                </dd>
              </div>
            </dl>
            {canOpenStyle && (
              <div>
                <Link
                  className={buttonVariants({ variant: "secondary", size: "sm" })}
                  href="/studio?tab=styles"
                >
                  Open conversation styles
                </Link>
              </div>
            )}
          </Card>
        )}
        <Card className="flex flex-col gap-2 p-5" aria-labelledby="conv-rules">
          <SectionLabel id="conv-rules">
            <Lock aria-hidden="true" className="mr-1 inline size-3" />
            Always enforced by the platform
          </SectionLabel>
          <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-body-sm text-ink-secondary">
            {PLATFORM_RULES.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

// --- Customer fields -------------------------------------------------------------------------

export function FieldsTab({
  doc,
  onChange,
  editable,
  fields,
  library,
  programs,
  programVersionId,
  onProgram,
  limits,
}: {
  doc: Doc;
  onChange: (next: Doc) => void;
  editable: boolean;
  fields: FieldInfo[];
  library: LibraryModule[];
  programs: { versionId: string; title: string }[];
  programVersionId: string | null;
  onProgram: (versionId: string | null) => void;
  /** The most open sharing the program allows per field. */
  limits: Record<string, string>;
}) {
  const exposure = isObj(doc.variable_exposure)
    ? (doc.variable_exposure as Record<string, string>)
    : {};
  const pinned = sections(doc).flatMap((s) => sectionSteps(s, library));
  const used = new Set(fieldsUsed([doc, pinned]));
  const privately = privateFields(doc, library);
  const rows = fields.filter((f) => f.fact.startsWith("input:") && used.has(f.fact));
  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-3 p-5" aria-labelledby="cf-program">
        <SectionLabel id="cf-program">Program</SectionLabel>
        <Field
          id="cf-program-select"
          label="This survey is written for"
          hint="Its customer fields can be used in wording and conditions. The choice helps you write; survey selection decides which cases get the survey."
        >
          <select
            id="cf-program-select"
            className="control sm:max-w-md"
            disabled={!editable}
            value={programVersionId ?? ""}
            onChange={(e) => onProgram(e.target.value || null)}
          >
            <option value="">No program chosen</option>
            {programVersionId && !programs.some((p) => p.versionId === programVersionId) && (
              <option value={programVersionId}>The program chosen earlier</option>
            )}
            {programs.map((p) => (
              <option key={p.versionId} value={p.versionId}>
                {p.title}
              </option>
            ))}
          </select>
        </Field>
      </Card>
      {rows.length === 0 ? (
        <EmptyState title="This survey does not use any customer field yet.">
          Insert a customer field into a question’s wording, or use one in “When to ask”. It then
          appears here with how it is shared with the assistant.
        </EmptyState>
      ) : (
        <TableCard label="Customer fields used by this survey">
          <Table className="min-w-[720px]">
            <caption className="sr-only">Customer fields used by this survey</caption>
            <thead>
              <tr>
                <Th>Customer field</Th>
                <Th>Data protection label</Th>
                <Th>Shared with the assistant</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((f) => {
                const standard = defaultSharing(f.classification);
                const limit = limits[f.fact] ?? standard;
                const chosen =
                  exposure[f.fact] ??
                  (SHARING_ORDER.indexOf(limit) > SHARING_ORDER.indexOf(standard)
                    ? limit
                    : standard);
                const allowed = SHARING_ORDER.filter(
                  (level) => SHARING_ORDER.indexOf(level) >= SHARING_ORDER.indexOf(limit),
                );
                return (
                  <Tr key={f.fact}>
                    <Td>
                      <span className="flex flex-col">
                        <span className="font-semibold">{f.label}</span>
                        <span className="text-caption text-ink-muted">{f.group}</span>
                      </span>
                    </Td>
                    <Td>{protectionLabel(f)}</Td>
                    <Td>
                      {privately.has(f.fact) ? (
                        <span className="flex items-center gap-1.5">
                          <Lock aria-hidden="true" className="size-3.5" />
                          Never (checked privately)
                        </span>
                      ) : (
                        <select
                          aria-label={`How ${f.label} is shared with the assistant`}
                          className="control min-w-56"
                          disabled={!editable}
                          value={chosen}
                          onChange={(e) => {
                            const next = { ...exposure };
                            if (e.target.value === standard) delete next[f.fact];
                            else next[f.fact] = e.target.value;
                            onChange({ ...doc, variable_exposure: next });
                          }}
                        >
                          {allowed.map((level) => (
                            <option key={level} value={level}>
                              {SHARING_LABELS[level]}
                              {level === standard ? " (standard)" : ""}
                            </option>
                          ))}
                        </select>
                      )}
                    </Td>
                  </Tr>
                );
              })}
            </tbody>
          </Table>
        </TableCard>
      )}
      <p className="m-0 text-small text-ink-secondary">
        A survey can share a field later than the program allows, never earlier. The limits are set
        in Program setup.
      </p>
    </div>
  );
}

// --- Evaluation ------------------------------------------------------------------------------

export function EvaluationTab({
  doc,
  onChange,
  editable,
}: {
  doc: Doc;
  onChange: (next: Doc) => void;
  editable: boolean;
}) {
  const evaluation = isObj(doc.evaluation) ? doc.evaluation : {};
  const outcomes = isObj(evaluation.outcome_definitions) ? evaluation.outcome_definitions : {};
  const indicators = Array.isArray(evaluation.indicator_tags)
    ? (evaluation.indicator_tags as { tag: string; title: string }[])
    : [];
  const set = (patch: Doc) => onChange({ ...doc, evaluation: { ...evaluation, ...patch } });
  const instructions = Array.isArray(evaluation.instructions)
    ? (evaluation.instructions as string[])
    : [];
  return (
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
      <Card className="flex min-w-0 flex-col gap-4 p-5" aria-labelledby="ev-main">
        <SectionLabel id="ev-main">Guidance for reviewing a finished call</SectionLabel>
        <p className="m-0 text-body-sm text-ink-secondary">
          Optional. This guidance is stored with the survey for the review that follows a call. It
          does not score anything by itself.
        </p>
        <Field
          id="ev-instructions"
          label="Evaluation instructions"
          hint="One instruction per line."
        >
          <textarea
            id="ev-instructions"
            className="control"
            disabled={!editable}
            value={instructions.join("\n")}
            onChange={(e) =>
              set({ instructions: e.target.value.split("\n").map((l) => l.slice(0, 500)) })
            }
            onBlur={(e) =>
              set({
                instructions: e.target.value
                  .split("\n")
                  .map((l) => l.trim())
                  .filter(Boolean)
                  .slice(0, 30),
              })
            }
          />
        </Field>
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="p-0 pb-1.5 text-small font-medium text-ink-2">
            Indicators questions can be linked to
          </legend>
          {indicators.map((t, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <input
                aria-label={`Indicator ${i + 1}`}
                className="control"
                maxLength={120}
                disabled={!editable}
                value={t.title}
                onChange={(e) => {
                  const others = indicators.filter((_, j) => j !== i).map((x) => x.tag);
                  const generated = t.tag === code(t.title, others, "INDICATOR").toLowerCase();
                  set({
                    indicator_tags: indicators.map((x, j) =>
                      j === i
                        ? {
                            tag:
                              generated || /^indicator(_\d+)?$/.test(t.tag)
                                ? code(e.target.value, others, "INDICATOR").toLowerCase()
                                : t.tag,
                            title: e.target.value,
                          }
                        : x,
                    ),
                  });
                }}
              />
              {editable && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove indicator ${i + 1}`}
                  onClick={() => set({ indicator_tags: indicators.filter((_, j) => j !== i) })}
                >
                  <X aria-hidden="true" />
                </Button>
              )}
            </div>
          ))}
          {editable && indicators.length < 20 && (
            <div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() =>
                  set({
                    indicator_tags: [
                      ...indicators,
                      {
                        tag: code(
                          `indicator ${indicators.length + 1}`,
                          indicators.map((x) => x.tag.toUpperCase()),
                        ).toLowerCase(),
                        title: "New indicator",
                      },
                    ],
                  })
                }
              >
                <Plus aria-hidden="true" />
                Add indicator
              </Button>
            </div>
          )}
        </fieldset>
      </Card>
      <Card className="flex min-w-0 flex-col gap-4 p-5" aria-labelledby="ev-outcomes">
        <SectionLabel id="ev-outcomes">What each result means for this survey</SectionLabel>
        <p className="m-0 text-body-sm text-ink-secondary">
          The four results are fixed by the platform. Describe, in your own words, when each one
          fits this survey.
        </p>
        {OUTCOMES.map((o) => (
          <Field key={o.value} id={`ev-${o.value}`} label={o.label}>
            <textarea
              id={`ev-${o.value}`}
              className="control min-h-16"
              maxLength={1000}
              disabled={!editable}
              value={String(outcomes[o.value] ?? "")}
              onChange={(e) =>
                set({
                  outcome_definitions: {
                    ...Object.fromEntries(
                      OUTCOMES.map((x) => [x.value, String(outcomes[x.value] ?? "")]),
                    ),
                    [o.value]: e.target.value,
                  },
                })
              }
            />
          </Field>
        ))}
      </Card>
    </div>
  );
}

// --- Routing picture -------------------------------------------------------------------------

type GraphNode = {
  node_id: string;
  kind: string;
  label: string;
  frame_stage: string | null;
  step_type: string | null;
  required: boolean | null;
  terminal_outcome: string | null;
};
type GraphEdge = {
  edge_id: string;
  from: string;
  to: string;
  kind: string;
  condition: unknown;
  label: string | null;
  /** Set by the service on a route the conversation ends politely as "not a good time". */
  ends_as?: "NOT_AVAILABLE";
};
const STAGES: [string, string][] = [
  ["OPENING", "Opening"],
  ["IDENTITY", "Customer verification"],
  ["BODY", "Questions"],
  ["CONCLUSION", "Conclusion"],
];

/**
 * The routing picture: generated from the same compiled routing the platform checks, read-only.
 * It is drawn as the conversation from top to bottom, and it is an ordered list for screen
 * readers, with every branch written in words.
 */
export function RoutingTab({
  versionId,
  fields,
  answers,
  dirty,
  onSave,
  rowVersion,
  focusNode,
}: {
  versionId: string;
  fields: FieldInfo[];
  /** Every answer of the survey, so a branch reads "If the answer to … is No". */
  answers: FieldInfo[];
  dirty: boolean;
  onSave?: () => Promise<boolean>;
  /** Changes on every save, so the picture is drawn again from what was saved. */
  rowVersion?: number;
  focusNode?: string | null;
}) {
  const csrf = useCsrf();
  const [graph, setGraph] = useState<{
    nodes: GraphNode[];
    edges: GraphEdge[];
    path_summary: Record<string, number>;
  } | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    bffPost(`/bff/studio-versions/survey/${versionId}/graph`, csrf, {}).then(({ status, data }) => {
      if (!live) return;
      if (status === 200) setGraph(data as never);
      else setError(true);
    });
    return () => {
      live = false;
    };
  }, [versionId, csrf, rowVersion]);
  useEffect(() => {
    if (focusNode && graph) document.getElementById(`node-${focusNode}`)?.focus();
  }, [focusNode, graph]);
  if (error)
    return (
      <Callout kind="warning" role="note">
        The routing picture cannot be drawn yet. Add a question and save the draft first.
      </Callout>
    );
  if (!graph)
    return (
      <p className="m-0 text-body-sm text-ink-secondary" role="status">
        Drawing the routing picture…
      </p>
    );
  const byId = new Map(graph.nodes.map((n) => [n.node_id, n]));
  const name = (id: string) => byId.get(id)?.label ?? "the next step";
  const out = (id: string) => graph.edges.filter((e) => e.from === id);
  const summary = graph.path_summary;
  // A library module names its own answers without its section; offer both spellings.
  const answerFields: FieldInfo[] = [
    ...fields,
    ...answers.flatMap((f) => {
      const label = f.label.replace(/^Answer to/, "the answer to");
      const short = f.fact.replace(/^(answer(?:_status|_match)?:)[a-z0-9_]+\./, "$1");
      return [
        { ...f, label },
        { ...f, label, fact: short },
      ];
    }),
  ];
  // Unavailability is not a refusal: the service marks the route it ends as "not a good time".
  const notAGoodTime = graph.edges.some((e) => e.ends_as === "NOT_AVAILABLE");
  const goes = (id: string, edge?: GraphEdge) => {
    const node = byId.get(id);
    if (node?.kind !== "TERMINAL") return `go to “${name(id)}”`;
    if (edge?.ends_as === "NOT_AVAILABLE") return "the call ends politely (not a good time)";
    return node.terminal_outcome === "HANDOFF"
      ? "human assistance is requested (no transfer takes place)"
      : `the call ends (${node.label.replace(/^Ended: /, "")})`;
  };
  const branch = (e: GraphEdge): string | null => {
    switch (e.kind) {
      case "ROUTE":
        return `If ${sentence(e.condition, answerFields)}: ${goes(e.to, e)}.`;
      case "APPLICABILITY_SKIP":
        return `Only when ${sentence(e.condition, answerFields)}; otherwise skipped.`;
      case "GATE_FAIL":
        return `If not: ${goes(e.to)}.`;
      case "DECLINE":
        return byId.get(e.to)?.kind === "TERMINAL"
          ? `If the customer declines: ${goes(e.to)}.`
          : null;
      default:
        return null;
    }
  };
  const main = graph.nodes.filter((n) => n.kind !== "HANDLER" && n.kind !== "TERMINAL");
  return (
    <div className="flex flex-col gap-4">
      {dirty && <UnsavedNotice what="This picture" action="Save and show" onSave={onSave} />}
      <p className="m-0 flex flex-wrap gap-1.5" aria-label="Summary">
        <Tag>
          {summary.path_count} {summary.path_count === 1 ? "way" : "ways"} through the conversation
        </Tag>
        <Tag>
          {summary.shortest_path_steps} to {summary.longest_path_steps} questions asked
        </Tag>
        <Tag>Generated · cannot be edited here</Tag>
      </p>
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card className="flex min-w-0 flex-col gap-5 p-5" aria-labelledby="rt-main">
          <SectionLabel id="rt-main">The conversation, from start to finish</SectionLabel>
          {STAGES.map(([stage, label]) => {
            const nodes = main.filter((n) => n.frame_stage === stage);
            if (nodes.length === 0) return null;
            return (
              <section key={stage} aria-label={label} className="flex flex-col gap-2">
                <SectionLabel as="h3">{label}</SectionLabel>
                <ol className="m-0 flex list-none flex-col gap-0 p-0">
                  {nodes.map((n, i) => {
                    const branches = out(n.node_id)
                      .map(branch)
                      .filter((b): b is string => !!b);
                    return (
                      <li key={n.node_id} className="flex gap-3">
                        <span aria-hidden="true" className="flex w-3 flex-col items-center">
                          <span
                            className={
                              n.kind === "GATE"
                                ? "mt-3 size-3 shrink-0 rotate-45 border-2 border-info bg-surface"
                                : n.kind === "STEP"
                                  ? "mt-3 size-3 shrink-0 rounded-full bg-brand"
                                  : "mt-3 size-3 shrink-0 rounded-full border-2 border-line-strong bg-surface"
                            }
                          />
                          {i < nodes.length - 1 && <span className="w-px grow bg-line-strong" />}
                        </span>
                        <div
                          id={`node-${n.node_id}`}
                          tabIndex={-1}
                          className="mb-2 flex min-w-0 flex-1 flex-col gap-1 rounded-inner border border-line bg-surface px-3 py-2 focus-visible:border-brand"
                        >
                          <span className="flex flex-wrap items-center gap-1.5 text-body-sm font-semibold">
                            {n.label}
                            {n.kind === "GATE" && <Tag>Check set by the platform</Tag>}
                            {n.kind === "STEP" && n.step_type !== "STATEMENT" && (
                              <Tag>{n.required ? "Mandatory" : "Optional"}</Tag>
                            )}
                          </span>
                          {branches.map((b) => (
                            <span key={b} className="text-small text-ink-secondary">
                              {b}
                            </span>
                          ))}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            );
          })}
        </Card>
        <div className="flex min-w-0 flex-col gap-4">
          <Card className="flex flex-col gap-2 p-5" aria-labelledby="rt-handlers">
            <SectionLabel id="rt-handlers">Can happen at any point</SectionLabel>
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-body-sm">
              {graph.nodes
                .filter((n) => n.kind === "HANDLER")
                .map((n) => (
                  <li key={n.node_id}>
                    <span className="font-medium">{n.label}</span>
                    <span className="text-ink-secondary">
                      {" "}
                      →{" "}
                      {byId.get(out(n.node_id)[0]?.to ?? "")?.terminal_outcome === "HANDOFF"
                        ? "human assistance is requested (no transfer takes place)"
                        : name(out(n.node_id)[0]?.to ?? "").replace(/^Ended: /, "the call ends: ")}
                    </span>
                  </li>
                ))}
            </ul>
            <p className="m-0 text-small text-ink-muted">
              Set by the platform. The conversation style supplies the wording.
            </p>
          </Card>
          <Card className="flex flex-col gap-2 p-5" aria-labelledby="rt-ends">
            <SectionLabel id="rt-ends">How a conversation can end</SectionLabel>
            <ul className="m-0 flex list-disc flex-col gap-1 pl-5 text-body-sm text-ink-secondary">
              {graph.nodes
                .filter((n) => n.kind === "TERMINAL")
                .map((n) => (
                  <li key={n.node_id}>
                    {n.terminal_outcome === "HANDOFF"
                      ? "Ended: human assistance requested"
                      : n.label === "Ended: customer declined"
                        ? "Ended: customer declined to continue"
                        : n.label}
                  </li>
                ))}
              {notAGoodTime && <li>Ended: not a good time</li>}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

// --- Preview ---------------------------------------------------------------------------------

type Turn = {
  node_id: string;
  frame_stage: string;
  section_alias: string | null;
  step_key: string | null;
  step_type: string | null;
  text: string;
  sample_answer_used?: unknown;
};
type PreviewResult = {
  turns: Turn[];
  skipped: { section_alias: string | null; step_key: string | null; reason: string }[];
  ended_at: string;
  awaiting_step_key: string | null;
  completion: "COMPLETED" | "ENDED_EARLY" | "IN_PROGRESS";
  mandatory_not_asked: string[];
};
const SKIP_REASON: Record<string, string> = {
  MODULE_NOT_APPLICABLE: "does not apply to this customer",
  STEP_NOT_APPLICABLE: "does not apply here",
  CONDITION_UNKNOWN: "skipped because information needed to decide is missing",
  ROUTED_PAST: "skipped because of an earlier answer",
  MISSING_VALUE_NO_FALLBACK: "skipped because a customer field it mentions has no value",
  AFTER_END: "not reached: the conversation had ended",
};
/** Shown on Preview and the Routing picture while the draft has changes that are not saved:
 * what is on screen is the last saved draft, and one button saves and shows the new one. */
function UnsavedNotice({
  what,
  action,
  onSave,
}: {
  what: string;
  action: string;
  onSave?: () => Promise<boolean>;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Callout kind="warning" role="status">
      <span className="flex flex-wrap items-center justify-between gap-3">
        <span>
          <strong className="font-semibold">Your latest changes are not shown.</strong> {what} is
          from the last saved draft.
        </span>
        {onSave && (
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await onSave();
              setBusy(false);
            }}
          >
            <Save aria-hidden="true" />
            {busy ? "Saving…" : action}
          </Button>
        )}
      </span>
    </Callout>
  );
}

// What the customer may do instead of answering. Each ends the conversation through the
// standard handler; none of them completes the survey.
const CUSTOMER_EVENTS: { value: string; label: string; openingOnly?: boolean }[] = [
  { value: "", label: "The customer answers the questions" },
  { value: "NOT_AVAILABLE", label: "It is not a good time to talk", openingOnly: true },
  { value: "CONSENT_REFUSED", label: "The customer does not agree to continue", openingOnly: true },
  { value: "WRONG_NUMBER", label: "It is the wrong person or number" },
  { value: "CALLBACK_REQUEST", label: "The customer asks to be called back" },
  { value: "REFUSAL", label: "The customer refuses to take part" },
  { value: "OPT_OUT", label: "The customer asks not to be called again" },
  { value: "HUMAN_HANDOFF", label: "The customer asks to speak to a person" },
];
const ENDED: Record<string, string> = {
  WRONG_PERSON: "The call ends early: it was the wrong person or number.",
  CALLBACK_REQUESTED: "The call ends early: the customer asked to be called back.",
  OPTED_OUT: "The call ends early: the customer asked not to be called again.",
  NOT_AVAILABLE: "The call ends early: it was not a good time to talk.",
  CONCLUSION: "The conversation runs to its normal closing. The survey is completed.",
  END_UNVERIFIABLE:
    "The call ends early: the customer could not be verified or a required answer was declined.",
  END_REFUSED: "The call ends early: the customer declined to continue.",
  HANDOFF: "The call is handed over to a person.",
  AWAITING_ANSWER: "The preview stops at a question with no sample answer.",
};

export function PreviewTab({
  versionId,
  doc,
  library,
  fields,
  programVersionId,
  programSchema,
  dirty,
  onSave,
  rowVersion,
}: {
  versionId: string;
  doc: Doc;
  library: LibraryModule[];
  fields: FieldInfo[];
  programVersionId: string | null;
  programSchema: unknown;
  dirty: boolean;
  onSave?: () => Promise<boolean>;
  /** Changes on every save, so the preview is run again on what was saved. */
  rowVersion?: number;
}) {
  const csrf = useCsrf();
  const list = sections(doc);
  const [customer, setCustomer] = useState<Doc>(() => sampleCustomer(programSchema));
  const [answers, setAnswers] = useState<Record<string, unknown>>(() =>
    sampleAnswers(list, library),
  );
  const [gate, setGate] = useState<"PASSED" | "FAILED">("PASSED");
  const [event, setEvent] = useState("");
  const [eventAt, setEventAt] = useState("");
  const [result, setResult] = useState<PreviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const request = useCallback(
    (
      nextAnswers: Record<string, unknown>,
      nextCustomer: Doc,
      nextGate: string,
      nextEvent = "",
      nextEventAt = "",
    ) =>
      bffPost(`/bff/studio-versions/survey/${versionId}/preview`, csrf, {
        program_version_id: programVersionId,
        language: "en",
        sample_variables: nextCustomer,
        sample_answers: nextAnswers,
        identity_gate: nextGate,
        ...(nextEvent ? { customer_event: nextEvent } : {}),
        ...(nextEvent && nextEventAt ? { customer_event_at: nextEventAt } : {}),
      }),
    [csrf, programVersionId, versionId],
  );
  const show = useCallback((status: number, data: Record<string, unknown>) => {
    setBusy(false);
    if (status === 200) {
      setResult(data as unknown as PreviewResult);
      setError(null);
    } else
      setError(
        status === 422
          ? "The sample customer does not fit the program’s customer fields, or an answer no longer matches its question. Check the values and update the preview."
          : "The preview is not available for this draft yet. Fix the items listed under the checks and save.",
      );
  }, []);
  const run = (
    nextAnswers: Record<string, unknown>,
    nextCustomer: Doc,
    nextGate: string,
    nextEvent = event,
    nextEventAt = eventAt,
  ) => {
    if (!programVersionId) return;
    setBusy(true);
    void request(nextAnswers, nextCustomer, nextGate, nextEvent, nextEventAt).then(
      ({ status, data }) => show(status, data),
    );
  };
  useEffect(() => {
    // The first preview uses the generated sample; later ones run when the author asks.
    if (!programVersionId) return;
    let live = true;
    void request(
      sampleAnswers(sections(doc), library),
      sampleCustomer(programSchema),
      "PASSED",
    ).then(({ status, data }) => {
      if (live) show(status, data);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [versionId, programVersionId, rowVersion]);

  if (!programVersionId)
    return (
      <Callout kind="warning" role="note">
        Choose the program this survey is written for on the Customer fields tab. The preview needs
        its customer fields to build a sample customer.
      </Callout>
    );
  const questionOf = (turn: Turn): Step | undefined => {
    const section = list.find((s) => s.alias === turn.section_alias);
    return section
      ? sectionSteps(section, library).find((q) => q.key === turn.step_key)
      : undefined;
  };
  const answerWords = (q: Step | undefined, value: unknown): string => {
    if (isObj(value))
      return value.status === "DECLINED" ? "(declines to answer)" : "(unclear answer)";
    if (typeof value === "boolean") return value ? "Yes." : "No.";
    const opts = q ? options(q) : [];
    const one = (v: unknown) => text(opts.find((o) => o.value === v)?.label) || String(v);
    return Array.isArray(value) ? value.map(one).join(", ") : one(value);
  };
  const groups: { title: string; turns: Turn[]; alias: string | null }[] = [];
  for (const t of result?.turns ?? []) {
    const section = list.find((s) => s.alias === t.section_alias);
    const title = section
      ? sectionTitle(section, library)
      : t.frame_stage === "CONCLUSION"
        ? "Closing"
        : t.frame_stage === "HANDLER"
          ? "The conversation ends early"
          : "Greeting and introduction";
    const last = groups[groups.length - 1];
    if (last && last.title === title) last.turns.push(t);
    else groups.push({ title, turns: [t], alias: t.section_alias });
  }
  const asked = (result?.turns ?? []).filter(
    (t) => t.step_key && t.step_type !== "STATEMENT",
  ).length;
  const change = (name: string, value: unknown) => {
    const next = { ...answers, [name]: value };
    setAnswers(next);
    run(next, customer, gate);
  };
  return (
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)]">
      <Card className="flex min-w-0 flex-col gap-4 p-5" aria-labelledby="pv-customer">
        <SectionLabel id="pv-customer">Synthetic customer</SectionLabel>
        <Callout kind="warning" role="note">
          <strong className="font-semibold">Synthetic data only.</strong> Do not enter real customer
          details.
        </Callout>
        <CustomerForm fields={fields} value={customer} onChange={setCustomer} idPrefix="pv" />
        <Field id="pv-gate" label="Customer verification">
          <select
            id="pv-gate"
            className="control"
            value={gate}
            onChange={(e) => setGate(e.target.value as "PASSED" | "FAILED")}
          >
            <option value="PASSED">The customer is verified</option>
            <option value="FAILED">The customer cannot be verified</option>
          </select>
        </Field>
        <Field
          id="pv-event"
          label="What the customer does"
          hint="Try an early ending to see what is said and how the call ends."
        >
          <select
            id="pv-event"
            className="control"
            value={event}
            onChange={(e) => {
              setEvent(e.target.value);
              if (CUSTOMER_EVENTS.find((x) => x.value === e.target.value)?.openingOnly)
                setEventAt("");
            }}
          >
            {CUSTOMER_EVENTS.map((x) => (
              <option key={x.value} value={x.value}>
                {x.label}
              </option>
            ))}
          </select>
        </Field>
        {event && !CUSTOMER_EVENTS.find((x) => x.value === event)?.openingOnly && (
          <Field id="pv-event-at" label="When">
            <select
              id="pv-event-at"
              className="control"
              value={eventAt}
              onChange={(e) => setEventAt(e.target.value)}
            >
              <option value="">At the start, before any question</option>
              {list.flatMap((s) =>
                sectionSteps(s, library)
                  .filter((q) => q.type !== "STATEMENT")
                  .map((q) => (
                    <option key={`${s.alias}.${q.key}`} value={`${s.alias}.${q.key}`}>
                      When asked “{q.title}”
                    </option>
                  )),
              )}
            </select>
          </Field>
        )}
        <p className="m-0 text-small text-ink-secondary">
          Sample answers start as the satisfactory ones. Change an answer in the conversation to see
          what happens next.
        </p>
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          onClick={() => run(answers, customer, gate)}
        >
          <Play aria-hidden="true" />
          {busy ? "Updating…" : "Update preview"}
        </Button>
      </Card>
      <Card className="flex min-w-0 flex-col gap-4 p-5" aria-labelledby="pv-main">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SectionLabel id="pv-main">The conversation, start to finish</SectionLabel>
          {result && (
            <span className="flex flex-wrap gap-1.5">
              <Tag>
                {asked} {asked === 1 ? "question" : "questions"} asked
              </Tag>
              <Tag>{result.skipped.length} skipped</Tag>
            </span>
          )}
        </div>
        {dirty && <UnsavedNotice what="This preview" action="Save and preview" onSave={onSave} />}
        {error && <Callout kind="error">{error}</Callout>}
        {!result && !error && (
          <p className="m-0 text-body-sm text-ink-secondary" role="status">
            Preparing the preview…
          </p>
        )}
        {groups.map((g, gi) => (
          <section
            key={gi}
            aria-label={g.title}
            className="flex flex-col gap-2 border-t border-line-soft pt-3 first:border-t-0 first:pt-0"
          >
            <SectionLabel as="h3">{g.title}</SectionLabel>
            {g.turns.map((t, ti) => {
              const q = questionOf(t);
              const name = `${t.section_alias}.${t.step_key}`;
              const hasAnswer = "sample_answer_used" in t && t.step_type !== "STATEMENT";
              const expected = q && isObj(q.expected) ? String(q.expected.fact) : null;
              return (
                <div key={ti} className="flex flex-col gap-1.5">
                  <p className="m-0 grid grid-cols-[5.5rem_minmax(0,1fr)] gap-2 text-body-sm">
                    <span className="text-label font-semibold uppercase tracking-chip text-ink-muted">
                      Assistant
                    </span>
                    <span>{t.text || "(no wording yet)"}</span>
                  </p>
                  {hasAnswer && (
                    <p className="m-0 grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-2 text-body-sm">
                      <span className="text-label font-semibold uppercase tracking-chip text-ink-muted">
                        Customer
                      </span>
                      <span className="flex min-w-0 flex-wrap items-center gap-2">
                        {q?.type === "YES_NO" ? (
                          <select
                            aria-label={`Sample answer to “${q.title}”`}
                            className="control h-8 w-auto max-w-full"
                            value={
                              isObj(t.sample_answer_used)
                                ? "declined"
                                : t.sample_answer_used
                                  ? "yes"
                                  : "no"
                            }
                            onChange={(e) =>
                              change(
                                name,
                                e.target.value === "declined"
                                  ? { status: "DECLINED" }
                                  : e.target.value === "yes",
                              )
                            }
                          >
                            <option value="yes">Yes</option>
                            <option value="no">No</option>
                            <option value="declined">Declines to answer</option>
                          </select>
                        ) : q?.type === "SINGLE_CHOICE" ? (
                          <select
                            aria-label={`Sample answer to “${q.title}”`}
                            className="control h-8 w-auto max-w-full"
                            value={isObj(t.sample_answer_used) ? "" : String(t.sample_answer_used)}
                            onChange={(e) => change(name, e.target.value)}
                          >
                            {options(q).map((o) => (
                              <option key={o.value} value={o.value}>
                                {text(o.label) || o.value}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span>{answerWords(q, t.sample_answer_used)}</span>
                        )}
                        {expected && (
                          <Tag className="max-w-full whitespace-normal">
                            <Lock aria-hidden="true" className="size-3 shrink-0" />
                            Checked privately against{" "}
                            {fields.find((f) => f.fact === expected)?.label ?? "a customer field"}
                          </Tag>
                        )}
                      </span>
                    </p>
                  )}
                </div>
              );
            })}
            {result?.skipped
              .filter((s) => s.section_alias === g.alias && g.alias !== null)
              .map((s, si) => {
                const section = list.find((x) => x.alias === s.section_alias);
                const q =
                  section && sectionSteps(section, library).find((x) => x.key === s.step_key);
                return (
                  <p
                    key={si}
                    className="m-0 border-l-2 border-line-strong pl-3 text-small text-ink-secondary"
                  >
                    <strong className="font-semibold">{q?.title ?? "This section"}</strong>{" "}
                    {SKIP_REASON[s.reason] ?? "skipped"}.
                  </p>
                );
              })}
          </section>
        ))}
        {result?.skipped
          .filter((s) => s.step_key === null)
          .map((s, si) => {
            const section = list.find((x) => x.alias === s.section_alias);
            return (
              <p
                key={si}
                className="m-0 border-l-2 border-line-strong pl-3 text-small text-ink-secondary"
              >
                <strong className="font-semibold">
                  {section ? sectionTitle(section, library) : "A section"}
                </strong>{" "}
                {SKIP_REASON[s.reason] ?? "skipped"}.
              </p>
            );
          })}
        {result && result.completion !== "ENDED_EARLY" && (
          <p className="m-0 border-t border-line-soft pt-3 text-body-sm font-medium" role="status">
            {ENDED[result.ended_at] ?? "The conversation ends."}
          </p>
        )}
        {result && result.completion === "ENDED_EARLY" && (
          <Callout kind="warning" role="status">
            <strong className="font-semibold">The survey is not completed.</strong>{" "}
            {ENDED[result.ended_at] ?? "The call ends early."}{" "}
            {result.mandatory_not_asked.length > 0
              ? `${result.mandatory_not_asked.length} mandatory ${
                  result.mandatory_not_asked.length === 1 ? "question was" : "questions were"
                } not asked, and the customer is not pressed to continue.`
              : "The customer is not pressed to continue."}
          </Callout>
        )}
      </Card>
    </div>
  );
}

// --- History ---------------------------------------------------------------------------------

export type HistoryData = {
  versions: {
    version_id: string;
    version_no: number;
    state: string;
    authors: string[];
    created_by: string;
    activated_at: string | null;
    change_note: string | null;
  }[];
  shown: { versionNo: number; againstNo: number | null } | null;
  diff: {
    entries: DiffEntry[];
    summary: { added: number; changed: number; removed: number };
    truncated: boolean;
  } | null;
  events: {
    event_id: string;
    command: string;
    actor_ref: string;
    occurred_at: string;
    comment: string | null;
  }[];
  names: Record<string, string>;
  myPrincipalId: string;
  technical: { versionId: string; contentHash: string | null } | null;
};

export function HistoryTab({
  base,
  data,
  currentId,
}: {
  base: string;
  data: HistoryData;
  currentId: string | null;
}) {
  const who = (ref: string) => personLabel(ref, data.myPrincipalId, data.names);
  return (
    <div className="flex flex-col gap-4">
      <TableCard label="Version history table">
        <Table className="min-w-[760px]">
          <caption className="sr-only">Version history</caption>
          <thead>
            <tr>
              <Th>Version</Th>
              <Th>Status</Th>
              <Th>Edited by</Th>
              <Th>Live from</Th>
              <Th>What changed</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {data.versions.map((v) => (
              <Tr key={v.version_id}>
                <Td className="font-semibold">{v.version_no}</Td>
                <Td>
                  <VersionStatusPill state={v.state} />
                </Td>
                <Td>{(v.authors.length ? v.authors : [v.created_by]).map(who).join(", ")}</Td>
                <Td>{v.activated_at ? utcMinute(v.activated_at) : "—"}</Td>
                <Td className="max-w-80 whitespace-normal">{v.change_note ?? "—"}</Td>
                <Td>
                  {v.version_id === currentId ? (
                    <span className="text-ink-muted">Shown</span>
                  ) : (
                    <Link
                      className={buttonVariants({ variant: "secondary", size: "sm" })}
                      href={`${base}?version=${v.version_id}&tab=history`}
                    >
                      Open<span className="sr-only"> version {v.version_no}</span>
                    </Link>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </TableCard>
      {data.shown && data.diff && (
        <Card className="flex flex-col gap-4 p-5" aria-labelledby="hs-diff">
          <SectionLabel id="hs-diff">
            What changed ·{" "}
            {data.shown.againstNo === null
              ? `version ${data.shown.versionNo}`
              : `version ${data.shown.againstNo} → version ${data.shown.versionNo}`}
          </SectionLabel>
          <DiffView
            entries={data.diff.entries}
            summary={data.diff.summary}
            truncated={data.diff.truncated}
            beforeLabel={
              data.shown.againstNo === null ? "Before" : `Version ${data.shown.againstNo}`
            }
            afterLabel={`Version ${data.shown.versionNo}`}
          />
        </Card>
      )}
      <DisclosureGroup
        title="Full history of this version"
        summary={`${data.events.length} recorded steps`}
      >
        <ol className="m-0 flex list-none flex-col gap-2 p-0" aria-label="Recorded steps">
          {data.events.map((e) => (
            <li key={e.event_id} className="flex flex-col gap-0.5 text-body-sm">
              <strong className="font-semibold">
                {LIFECYCLE_COMMAND_LABELS[e.command] ?? "Recorded step"}
              </strong>
              <span className="text-caption text-ink-muted">
                {who(e.actor_ref)} · {utcMinute(e.occurred_at)}
                {e.comment ? ` · “${e.comment}”` : ""}
              </span>
            </li>
          ))}
        </ol>
      </DisclosureGroup>
      {data.technical && (
        <DisclosureGroup title="Technical details" summary="Identifiers for support and audit">
          <dl className="m-0 grid grid-cols-1 gap-2 font-mono text-caption text-ink-secondary">
            <div>
              <dt className="inline text-ink-muted">Version id: </dt>
              <dd className="m-0 inline break-all">{data.technical.versionId}</dd>
            </div>
            <div>
              <dt className="inline text-ink-muted">Content fingerprint: </dt>
              <dd className="m-0 inline break-all">
                {data.technical.contentHash ?? "Set when submitted"}
              </dd>
            </div>
          </dl>
        </DisclosureGroup>
      )}
    </div>
  );
}
