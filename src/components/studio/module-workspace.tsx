"use client";

import { useMemo, useState } from "react";
import { QuestionsTab } from "@/components/studio/questions-tab";
import { HistoryTab, type HistoryData } from "@/components/studio/survey-tabs";
import { UsageList, type Usage } from "@/components/studio/usage-list";
import {
  WorkspaceShell,
  type Access,
  type ShellVersion,
} from "@/components/studio/workspace-shell";
import { Card, SectionLabel } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { TabPanel } from "@/components/ui/tab-list";
import { calculatedFields, customerFields, type FieldInfo } from "@/lib/conditions";
import type { Finding, Names } from "@/lib/findings";
import { KIND_LABELS, sections, steps, type Doc, type ModuleDef } from "@/lib/studio";
import { useCompactScreen } from "@/lib/unsaved";

type Tab = "questions" | "usage" | "history";
const TABS: { id: Tab; label: string }[] = [
  { id: "questions", label: "Questions" },
  { id: "usage", label: "Where used" },
  { id: "history", label: "History" },
];

/** A library module: one reusable list of questions, with the same editor as Survey Studio. */
export function ModuleWorkspace(p: {
  moduleId: string;
  moduleCode: string;
  version: ShellVersion & {
    definition_document: ModuleDef;
    reference_program_version_id: string | null;
  };
  hasDraft: boolean;
  access: Access;
  findings: Finding[];
  programs: { versionId: string; title: string }[];
  program: {
    version_id?: string;
    title?: string;
    input_schema: unknown;
    program_document: unknown;
  } | null;
  usage: Usage[];
  history: HistoryData;
  initialTab?: string;
}) {
  const compact = useCompactScreen();
  const [def, setDef] = useState<ModuleDef>(p.version.definition_document);
  // A version with no recorded program shows the one its customer fields were found in.
  const [program, setProgram] = useState<string | null>(
    p.version.reference_program_version_id ?? p.program?.version_id ?? null,
  );
  const [dirty, setDirty] = useState(false);
  const [tab, setTab] = useState<Tab>(
    TABS.some((t) => t.id === p.initialTab) ? (p.initialTab as Tab) : "questions",
  );
  const [focus, setFocus] = useState<{
    section: number;
    step: number | null;
    nonce: number;
  } | null>(null);
  const editable = p.version.state === "DRAFT" && p.access.canEdit && !compact;
  const fields: FieldInfo[] = useMemo(
    () =>
      p.program
        ? [
            ...customerFields(p.program.input_schema),
            ...calculatedFields(p.program.program_document),
          ]
        : [],
    [p.program],
  );
  // The questions editor works on a list of sections; a module is exactly one.
  const doc: Doc = { sections: [{ alias: "", inline: def }] };
  const names: Names = {
    field: (fact) =>
      fields.find((f) => f.fact === fact)?.label ??
      steps(def).find((q) => fact.endsWith(`:${q.key}`))?.title ??
      "a field that is not available",
    question: (name) => steps(def).find((q) => q.key === name)?.title ?? name,
  };
  return (
    <div className="flex flex-col gap-4">
      <WorkspaceShell
        kind="module"
        noun="library module"
        artefactId={p.moduleId}
        title={def.title || p.moduleCode}
        subtitle={
          <>
            <span className="font-mono text-small">{p.moduleCode}</span> · used as{" "}
            {KIND_LABELS[def.kind ?? "STANDARD"].toLowerCase()}
          </>
        }
        version={p.version}
        hasDraft={p.hasDraft}
        access={p.access}
        findings={p.findings}
        names={names}
        onFinding={(f) => {
          const m = f.pointer.match(/^\/steps\/(\d+)/);
          setTab("questions");
          setFocus({ section: 0, step: m ? Number(m[1]) : null, nonce: Date.now() });
        }}
        dirty={dirty}
        body={() => ({
          expected_row_version: p.version.row_version,
          definition_document: def,
          reference_program_version_id: program,
        })}
        home={`/library/${p.moduleId}`}
        tabs={TABS}
        tab={tab}
        onTab={setTab}
      >
        <TabPanel idPrefix="ws" id="questions" active={tab === "questions"}>
          <Card className="flex flex-col gap-3 p-5" aria-labelledby="md-program">
            <SectionLabel id="md-program">Customer fields</SectionLabel>
            <Field
              id="md-program-select"
              label="This module is written for"
              hint="Choose a program only if the module uses its customer fields. Save to load them. A module without customer fields can be used by any survey."
            >
              <select
                id="md-program-select"
                className="control sm:max-w-md"
                disabled={!editable}
                value={program ?? ""}
                onChange={(e) => {
                  setProgram(e.target.value || null);
                  setDirty(true);
                }}
              >
                <option value="">No program (no customer fields used)</option>
                {program && !p.programs.some((x) => x.versionId === program) && (
                  <option value={program}>
                    {p.program?.version_id === program && p.program.title
                      ? p.program.title
                      : "The program chosen earlier"}
                  </option>
                )}
                {p.programs.map((x) => (
                  <option key={x.versionId} value={x.versionId}>
                    {x.title}
                  </option>
                ))}
              </select>
            </Field>
          </Card>
          <QuestionsTab
            single
            doc={doc}
            onChange={(next) => {
              const inline = sections(next)[0]?.inline;
              if (inline) setDef(inline);
              setDirty(true);
            }}
            editable={editable}
            library={[]}
            fields={fields}
            indicators={[]}
            clarifications={1}
            focus={focus}
          />
        </TabPanel>
        <TabPanel idPrefix="ws" id="usage" active={tab === "usage"}>
          <UsageList items={p.usage} noun="library module" versionNo={p.version.version_no} />
        </TabPanel>
        <TabPanel idPrefix="ws" id="history" active={tab === "history"}>
          <HistoryTab
            base={`/library/${p.moduleId}`}
            data={p.history}
            currentId={p.version.version_id}
          />
        </TabPanel>
      </WorkspaceShell>
    </div>
  );
}
