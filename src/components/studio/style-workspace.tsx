"use client";

import { Lock, Plus, X } from "lucide-react";
import { useState } from "react";
import { HistoryTab, type HistoryData } from "@/components/studio/survey-tabs";
import { UsageList, type Usage } from "@/components/studio/usage-list";
import {
  WorkspaceShell,
  type Access,
  type ShellVersion,
} from "@/components/studio/workspace-shell";
import { Button } from "@/components/ui/button";
import { Card, SectionLabel } from "@/components/ui/card";
import { DisclosureGroup } from "@/components/ui/disclosure-group";
import { Field } from "@/components/ui/field";
import { TabPanel } from "@/components/ui/tab-list";
import type { Finding } from "@/lib/findings";
import { text, toText, type Doc } from "@/lib/studio";
import { useCompactScreen } from "@/lib/unsaved";

type Tab = "style" | "usage" | "history";
const TABS: { id: Tab; label: string }[] = [
  { id: "style", label: "Style" },
  { id: "usage", label: "Where used" },
  { id: "history", label: "History" },
];
const isObj = (v: unknown): v is Doc => typeof v === "object" && v !== null && !Array.isArray(v);
const PLATFORM_RULES = [
  "Never claims to be a person.",
  "Never asks for passwords, one-time codes or secret values.",
  "Never mentions tools, flags, scoring or internal systems.",
  "Asks one question at a time and records the answer before moving on.",
  "Never reveals an answer that is checked privately.",
  "The disclosure, the customer verification check and the completion check cannot be removed.",
];
const SITUATIONS: [string, string][] = [
  ["wrong_number", "Wrong number"],
  ["callback_request", "The customer asks to be called back"],
  ["refusal", "The customer does not want to continue"],
  ["opt_out", "The customer asks not to be called again"],
  ["human_handoff", "The customer asks for a person"],
];

function get(doc: Doc, path: string): unknown {
  let cur: unknown = doc;
  for (const part of path.split(".")) cur = isObj(cur) ? cur[part] : undefined;
  return cur;
}
function put(doc: Doc, path: string, value: unknown): Doc {
  const parts = path.split(".");
  const out = structuredClone(doc);
  let cur: Doc = out;
  parts.slice(0, -1).forEach((part) => {
    if (!isObj(cur[part])) cur[part] = {};
    cur = cur[part] as Doc;
  });
  const last = parts[parts.length - 1]!;
  if (value === undefined) delete cur[last];
  else cur[last] = value;
  return out;
}

/** A conversation style: how the assistant opens, speaks, handles situations and closes. */
export function StyleWorkspace(p: {
  styleId: string;
  styleCode: string;
  version: ShellVersion & { definition_document: Doc };
  hasDraft: boolean;
  access: Access;
  findings: Finding[];
  identityModules: { code: string; title: string }[];
  usage: Usage[];
  history: HistoryData;
  initialTab?: string;
}) {
  const compact = useCompactScreen();
  const [doc, setDoc] = useState<Doc>(p.version.definition_document);
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState<Tab>(
    TABS.some((t) => t.id === p.initialTab) ? (p.initialTab as Tab) : "style",
  );
  const editable = p.version.state === "DRAFT" && p.access.canEdit && !compact;
  const set = (path: string, value: unknown) => {
    setDoc((d) => put(d, path, value));
    setDirty(true);
  };
  const wording = (path: string, label: string, hint?: string, rows = 2) => (
    <Field key={path} id={`st-${path}`} label={label} hint={hint}>
      <textarea
        id={`st-${path}`}
        className="control min-h-16"
        rows={rows}
        maxLength={1000}
        disabled={!editable}
        value={text(get(doc, path))}
        onChange={(e) => set(path, toText(e.target.value))}
      />
    </Field>
  );
  const line = (path: string, label: string, max: number, hint?: string) => (
    <Field key={path} id={`st-${path}`} label={label} hint={hint}>
      <input
        id={`st-${path}`}
        className="control"
        maxLength={max}
        disabled={!editable}
        value={String(get(doc, path) ?? "")}
        onChange={(e) => set(path, e.target.value)}
      />
    </Field>
  );
  const steps = Array.isArray(doc.inactivity) ? (doc.inactivity as Doc[]) : [];
  const instructions = Array.isArray(doc.system_instructions)
    ? (doc.system_instructions as string[])
    : [];
  return (
    <div className="flex flex-col gap-4">
      <WorkspaceShell
        kind="style"
        noun="conversation style"
        artefactId={p.styleId}
        title={String(doc.title ?? p.styleCode)}
        subtitle={<span className="font-mono text-small">{p.styleCode}</span>}
        version={p.version}
        hasDraft={p.hasDraft}
        access={p.access}
        findings={p.findings}
        dirty={dirty}
        body={() => ({ expected_row_version: p.version.row_version, definition_document: doc })}
        home={`/studio/styles/${p.styleId}`}
        tabs={TABS}
        tab={tab}
        onTab={setTab}
      >
        <TabPanel idPrefix="ws" id="style" active={tab === "style"}>
          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-5">
              <Card className="flex flex-col gap-4 p-5" aria-labelledby="st-who">
                <SectionLabel id="st-who">Who is calling</SectionLabel>
                {line("title", "Style name", 120)}
                {line(
                  "persona.display_name",
                  "The assistant introduces itself as",
                  60,
                  "It must not suggest a human caller.",
                )}
                {line("persona.role", "Its role", 300)}
                <Field id="st-org" label="The organisation, as spoken">
                  <input
                    id="st-org"
                    className="control"
                    maxLength={200}
                    disabled={!editable}
                    value={text(get(doc, "persona.organisation_spoken"))}
                    onChange={(e) => set("persona.organisation_spoken", toText(e.target.value))}
                  />
                </Field>
                {line(
                  "persona.tone",
                  "Manner",
                  1000,
                  "For example: warm, polite and calm; short sentences.",
                )}
                <Field
                  id="st-verify"
                  label="Customer verification"
                  hint="When required, every survey in this style must verify the customer before its questions."
                >
                  <select
                    id="st-verify"
                    className="control"
                    disabled={!editable}
                    value={String(doc.identity_verification ?? "REQUIRED")}
                    onChange={(e) => set("identity_verification", e.target.value)}
                  >
                    <option value="REQUIRED">Required</option>
                    <option value="NOT_REQUIRED">Not required</option>
                  </select>
                </Field>
              </Card>
              <Card className="flex flex-col gap-4 p-5" aria-labelledby="st-open">
                <SectionLabel id="st-open">Opening</SectionLabel>
                {wording("opening.greeting", "Greeting")}
                {wording(
                  "opening.purpose",
                  "Why we are calling",
                  "Said before the customer is verified: do not describe the purchase or request here.",
                )}
                {wording("opening.availability_check", "Checking it is a good time")}
                {wording("opening.not_available", "If it is not a good time")}
              </Card>
              <Card className="flex flex-col gap-4 p-5" aria-labelledby="st-disc">
                <SectionLabel id="st-disc">Disclosures (always given)</SectionLabel>
                {wording("disclosures.ai_disclosure", "That the caller is an automated assistant")}
                {wording("disclosures.recording_disclosure", "That the call is recorded")}
                {wording("disclosures.consent_check", "Asking whether to continue")}
              </Card>
              <Card className="flex flex-col gap-4 p-5" aria-labelledby="st-close">
                <SectionLabel id="st-close">Closing</SectionLabel>
                {wording("conclusion.closing", "Closing")}
                {wording(
                  "conclusion.closing_with_concerns",
                  "Closing when a concern was noted",
                  "Make no promise about what happens next.",
                )}
              </Card>
            </div>
            <div className="flex min-w-0 flex-col gap-5">
              <Card className="flex flex-col gap-4 p-5" aria-labelledby="st-unclear">
                <SectionLabel id="st-unclear">When an answer is unclear</SectionLabel>
                <Field id="st-clar" label="Ask again" hint="A question can set its own number.">
                  <select
                    id="st-clar"
                    className="control"
                    disabled={!editable}
                    value={String(get(doc, "response_handling.default_max_clarifications") ?? 1)}
                    onChange={(e) =>
                      set("response_handling.default_max_clarifications", Number(e.target.value))
                    }
                  >
                    <option value="0">Never</option>
                    <option value="1">Once</option>
                    <option value="2">Twice</option>
                    <option value="3">Three times</option>
                  </select>
                </Field>
                <label className="flex items-start gap-2 text-body-sm">
                  <input
                    type="checkbox"
                    className="check mt-0.5"
                    disabled={!editable}
                    checked={get(doc, "response_handling.confirm_low_confidence") === true}
                    onChange={(e) =>
                      set("response_handling.confirm_low_confidence", e.target.checked)
                    }
                  />
                  Confirm the answer with the customer when the assistant is not sure
                </label>
                {wording("response_handling.unclear_response", "What the assistant says")}
                {wording("response_handling.filler_response", "When the customer needs a moment")}
              </Card>
              <Card className="flex flex-col gap-4 p-5" aria-labelledby="st-silence">
                <SectionLabel id="st-silence">If the customer does not respond</SectionLabel>
                {steps.map((s, i) => (
                  <div
                    key={i}
                    className="grid grid-cols-1 gap-2 rounded-inner border border-line p-2.5 sm:grid-cols-[7rem_10rem_minmax(0,1fr)_auto] sm:items-end"
                  >
                    <Field id={`st-in-s-${i}`} label="After (seconds)">
                      <input
                        id={`st-in-s-${i}`}
                        className="control"
                        inputMode="numeric"
                        disabled={!editable}
                        value={String(s.after_seconds ?? "")}
                        onChange={(e) =>
                          set(
                            "inactivity",
                            steps.map((x, j) =>
                              j === i
                                ? {
                                    ...x,
                                    after_seconds: Number(e.target.value.replace(/\D/g, "")) || 0,
                                  }
                                : x,
                            ),
                          )
                        }
                      />
                    </Field>
                    <Field id={`st-in-a-${i}`} label="Then">
                      <select
                        id={`st-in-a-${i}`}
                        className="control"
                        disabled={!editable}
                        value={String(s.action)}
                        onChange={(e) =>
                          set(
                            "inactivity",
                            steps.map((x, j) => (j === i ? { ...x, action: e.target.value } : x)),
                          )
                        }
                      >
                        <option value="PROMPT">Say</option>
                        <option value="END">Say and end the call</option>
                      </select>
                    </Field>
                    <Field id={`st-in-m-${i}`} label="Wording">
                      <input
                        id={`st-in-m-${i}`}
                        className="control"
                        maxLength={1000}
                        disabled={!editable}
                        value={text(s.message)}
                        onChange={(e) =>
                          set(
                            "inactivity",
                            steps.map((x, j) =>
                              j === i ? { ...x, message: toText(e.target.value) } : x,
                            ),
                          )
                        }
                      />
                    </Field>
                    {editable && steps.length > 2 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove step ${i + 1}`}
                        onClick={() =>
                          set(
                            "inactivity",
                            steps.filter((_, j) => j !== i),
                          )
                        }
                      >
                        <X aria-hidden="true" />
                      </Button>
                    )}
                  </div>
                ))}
                {editable && steps.length < 5 && (
                  <div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        set("inactivity", [
                          ...steps.slice(0, -1),
                          {
                            after_seconds: Number(steps[steps.length - 2]?.after_seconds ?? 5) + 5,
                            action: "PROMPT",
                            message: toText("Are you still there?"),
                          },
                          ...steps.slice(-1),
                        ])
                      }
                    >
                      <Plus aria-hidden="true" />
                      Add a step
                    </Button>
                  </div>
                )}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
                  <Field id="st-max" label="Longest call (seconds)">
                    <input
                      id="st-max"
                      className="control"
                      inputMode="numeric"
                      disabled={!editable}
                      value={String(get(doc, "limits.max_duration_seconds") ?? "")}
                      onChange={(e) =>
                        set(
                          "limits.max_duration_seconds",
                          Number(e.target.value.replace(/\D/g, "")) || 0,
                        )
                      }
                    />
                  </Field>
                  <Field id="st-max-msg" label="What is said at that point">
                    <input
                      id="st-max-msg"
                      className="control"
                      maxLength={1000}
                      disabled={!editable}
                      value={text(get(doc, "limits.max_duration_message"))}
                      onChange={(e) => set("limits.max_duration_message", toText(e.target.value))}
                    />
                  </Field>
                </div>
              </Card>
              <Card className="flex flex-col gap-4 p-5" aria-labelledby="st-sit">
                <SectionLabel id="st-sit">When the call cannot continue as planned</SectionLabel>
                <p className="m-0 text-body-sm text-ink-secondary">
                  You set the wording. How each situation ends is fixed by the platform.
                </p>
                {SITUATIONS.map(([key, label]) => wording(`handlers.${key}.message`, label))}
                {wording(
                  "language.unsupported_language_message",
                  "The customer speaks another language",
                )}
              </Card>
              <DisclosureGroup
                title="More options"
                summary="Standing instructions and the verification module for new surveys"
              >
                <div className="flex flex-col gap-3">
                  <Field
                    id="st-instr"
                    label="Standing instructions for the assistant"
                    hint="One per line."
                  >
                    <textarea
                      id="st-instr"
                      className="control"
                      disabled={!editable}
                      value={instructions.join("\n")}
                      onChange={(e) =>
                        set(
                          "system_instructions",
                          e.target.value.split("\n").map((l) => l.slice(0, 500)),
                        )
                      }
                      onBlur={(e) =>
                        set(
                          "system_instructions",
                          e.target.value
                            .split("\n")
                            .map((l) => l.trim())
                            .filter(Boolean)
                            .slice(0, 30),
                        )
                      }
                    />
                  </Field>
                  <Field
                    id="st-idmod"
                    label="Verification module added to new surveys"
                    hint="Saves authors a step when this style requires verification."
                  >
                    <select
                      id="st-idmod"
                      className="control"
                      disabled={!editable}
                      value={String(doc.default_identity_module_code ?? "")}
                      onChange={(e) =>
                        set("default_identity_module_code", e.target.value || undefined)
                      }
                    >
                      <option value="">None</option>
                      {p.identityModules.map((m) => (
                        <option key={m.code} value={m.code}>
                          {m.title}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
              </DisclosureGroup>
              <Card className="flex flex-col gap-2 p-5" aria-labelledby="st-rules">
                <SectionLabel id="st-rules">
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
        </TabPanel>
        <TabPanel idPrefix="ws" id="usage" active={tab === "usage"}>
          <UsageList items={p.usage} noun="conversation style" versionNo={p.version.version_no} />
        </TabPanel>
        <TabPanel idPrefix="ws" id="history" active={tab === "history"}>
          <HistoryTab
            base={`/studio/styles/${p.styleId}`}
            data={p.history}
            currentId={p.version.version_id}
          />
        </TabPanel>
      </WorkspaceShell>
    </div>
  );
}
