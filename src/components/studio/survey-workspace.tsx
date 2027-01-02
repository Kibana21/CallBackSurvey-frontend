"use client";

import { MessagesSquare } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { bffPost, useCsrf } from "@/components/csrf";
import { QuestionsTab } from "@/components/studio/questions-tab";
import {
  ConversationTab,
  EvaluationTab,
  FieldsTab,
  HistoryTab,
  PreviewTab,
  RoutingTab,
  type HistoryData,
} from "@/components/studio/survey-tabs";
import {
  WorkspaceShell,
  type Access,
  type ShellVersion,
} from "@/components/studio/workspace-shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { Card, SectionLabel } from "@/components/ui/card";
import { DisclosureGroup } from "@/components/ui/disclosure-group";
import { Field } from "@/components/ui/field";
import { TabPanel } from "@/components/ui/tab-list";
import { calculatedFields, customerFields, type FieldInfo } from "@/lib/conditions";
import type { Finding, Names } from "@/lib/findings";
import {
  defaultSharing,
  earlierAnswers,
  sections,
  sectionSteps,
  type Doc,
  type LibraryModule,
  type Style,
} from "@/lib/studio";
import { useCompactScreen } from "@/lib/unsaved";

type Tab =
  "questions" | "conversation" | "fields" | "evaluation" | "routing" | "preview" | "history";
const TABS: { id: Tab; label: string }[] = [
  { id: "questions", label: "Questions" },
  { id: "conversation", label: "Conversation" },
  { id: "fields", label: "Customer fields" },
  { id: "evaluation", label: "Evaluation" },
  { id: "routing", label: "Routing picture" },
  { id: "preview", label: "Preview" },
  { id: "history", label: "History" },
];
const isObj = (v: unknown): v is Doc => typeof v === "object" && v !== null && !Array.isArray(v);

export type SurveyWorkspaceProps = {
  surveyId: string;
  surveyCode: string;
  version: ShellVersion & {
    title: string;
    definition_document: Doc;
    reference_program_version_id: string | null;
  };
  hasDraft: boolean;
  access: Access & { canOpenStyles: boolean; canTest?: boolean };
  findings: Finding[];
  library: LibraryModule[];
  styles: Style[];
  programs: { versionId: string; title: string }[];
  program: { title: string; input_schema: unknown; program_document: unknown } | null;
  history: HistoryData;
  initialTab?: string;
};

/**
 * Survey Studio: the one workspace for a survey. Questions, conversation wording, customer
 * fields, evaluation guidance, routing picture, preview and history are tabs of the same page,
 * so nothing an author does needs another screen.
 */
export function SurveyWorkspace(p: SurveyWorkspaceProps) {
  const csrf = useCsrf();
  const router = useRouter();
  const compact = useCompactScreen();
  const [doc, setDoc] = useState<Doc>(p.version.definition_document);
  const [title, setTitle] = useState(p.version.title);
  const [dirty, setDirty] = useState(false);
  const [tab, setTabState] = useState<Tab>(
    TABS.some((t) => t.id === p.initialTab) ? (p.initialTab as Tab) : "questions",
  );
  const [focus, setFocus] = useState<{
    section: number;
    step: number | null;
    nonce: number;
  } | null>(null);
  const [moreOptions, setMoreOptions] = useState(0);
  // The shell owns saving; Preview and the Routing picture offer "Save and show" through it.
  const saver = useRef<(() => Promise<boolean>) | null>(null);
  const saveNow = async () => (saver.current ? saver.current() : false);
  const [savingForTest, setSavingForTest] = useState(false);
  const editable = p.version.state === "DRAFT" && p.access.canEdit && !compact;
  const base = `/studio/surveys/${p.surveyId}`;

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
  const limits = useMemo(() => {
    const doc_ = isObj(p.program?.program_document) ? p.program.program_document : {};
    const set = isObj(doc_.field_sharing_limits)
      ? (doc_.field_sharing_limits as Record<string, string>)
      : {};
    return Object.fromEntries(
      fields.map((f) => [f.fact, set[f.fact] ?? defaultSharing(f.classification)]),
    );
  }, [fields, p.program]);
  const ref = isObj(doc.profile) ? doc.profile : null;
  const style = ref
    ? p.styles.find((s) => s.code === ref.profile_code && s.versionNo === ref.version_no)
    : undefined;
  const handling = isObj(style?.definition.response_handling)
    ? style.definition.response_handling
    : {};
  const clarifications =
    typeof handling.default_max_clarifications === "number"
      ? handling.default_max_clarifications
      : 1;
  const evaluation = isObj(doc.evaluation) ? doc.evaluation : {};
  const indicators = Array.isArray(evaluation.indicator_tags)
    ? (evaluation.indicator_tags as { tag: string; title: string }[])
    : [];

  function change(next: Doc) {
    setDoc(next);
    setDirty(true);
  }
  function setTab(next: Tab) {
    setTabState(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  }
  const body = (program: string | null = p.version.reference_program_version_id) => ({
    expected_row_version: p.version.row_version,
    title: title.trim() || p.version.title,
    definition_document: {
      ...doc,
      metadata: {
        ...(isObj(doc.metadata) ? doc.metadata : {}),
        title: title.trim() || p.version.title,
      },
    },
    reference_program_version_id: program,
  });

  const list = sections(doc);
  const names: Names = {
    field: (fact) =>
      fields.find((f) => f.fact === fact)?.label ??
      earlierAnswers(list, p.library, list.length, 0).find(
        (f) =>
          f.fact.replace(/^answer(_status|_match)?:/, "") ===
          fact.replace(/^answer(_status|_match)?:/, ""),
      )?.label ??
      "a field that is not available",
    question: (name) => {
      const [alias, key] = name.split(".");
      const section = list.find((s) => s.alias === alias);
      return section
        ? (sectionSteps(section, p.library).find((q) => q.key === key)?.title ?? name)
        : name;
    },
  };
  function goTo(f: Finding) {
    const m = f.pointer.match(/^\/sections\/(\d+)(?:\/inline\/steps\/(\d+))?/);
    if (m) {
      setTab("questions");
      setFocus({
        section: Number(m[1]),
        step: m[2] === undefined ? null : Number(m[2]),
        nonce: Date.now(),
      });
    } else if (f.pointer.startsWith("/profile")) setTab("conversation");
    else if (f.pointer.startsWith("/variable_exposure")) setTab("fields");
    else if (f.pointer.startsWith("/evaluation")) setTab("evaluation");
    else if (f.params.reason === "no_reference_program") setTab("fields");
    else setTab("questions");
  }

  return (
    <div
      className="flex flex-col gap-4"
      data-more-options-opened={moreOptions}
      data-dirty={dirty ? "true" : "false"}
    >
      <WorkspaceShell
        kind="survey"
        noun="survey"
        artefactId={p.surveyId}
        title={title || p.version.title}
        subtitle={
          <>
            <span className="font-mono text-small">{p.surveyCode}</span>
            {p.program ? ` · ${p.program.title}` : ""}
            {style ? ` · ${style.title}` : ""}
          </>
        }
        version={p.version}
        hasDraft={p.hasDraft}
        access={p.access}
        findings={p.findings}
        names={names}
        onFinding={goTo}
        dirty={dirty}
        body={() => body()}
        home={base}
        tabs={TABS}
        tab={tab}
        onTab={setTab}
        previewTab="preview"
        saverRef={saver}
        extraActions={
          // Optional: try this version as a conversation. Nothing about authoring or approval
          // depends on it. A test always runs exactly what is saved. With unsaved changes the
          // button says so and saves first: nothing is discarded, and an older saved version is
          // never tested without the author knowing.
          !p.access.canTest ? null : !dirty ? (
            <Link
              href={`/playground?version=${p.version.version_id}`}
              className={buttonVariants({ variant: "secondary" })}
            >
              <MessagesSquare aria-hidden="true" />
              Test conversation
            </Link>
          ) : editable ? (
            <Tooltip content="A test runs what is saved. Your changes are saved to this draft first; nothing is discarded.">
              <Button
                type="button"
                variant="secondary"
                disabled={savingForTest}
                onClick={async () => {
                  setSavingForTest(true);
                  const saved = await saveNow();
                  setSavingForTest(false);
                  // If the draft could not be saved, the reason is shown and nothing is tested.
                  if (saved) router.push(`/playground?version=${p.version.version_id}`);
                }}
              >
                <MessagesSquare aria-hidden="true" />
                {savingForTest ? "Saving…" : "Save and test conversation"}
              </Button>
            </Tooltip>
          ) : null
        }
      >
        <TabPanel idPrefix="ws" id="questions" active={tab === "questions"}>
          <QuestionsTab
            doc={doc}
            onChange={change}
            editable={editable}
            library={p.library}
            fields={fields}
            indicators={indicators}
            clarifications={clarifications}
            styleRequiresVerification={style?.definition.identity_verification === "REQUIRED"}
            focus={focus}
            onMoreOptions={() => setMoreOptions((n) => n + 1)}
          />
          <DisclosureGroup
            title="Survey details"
            summary="Name, description and what the conversation must establish"
          >
            <Card
              className="flex flex-col gap-3 border-0 p-0 shadow-none"
              aria-labelledby="sv-details"
            >
              <SectionLabel id="sv-details" as="h3">
                Survey details
              </SectionLabel>
              <Field id="sv-title" label="Survey name">
                <input
                  id="sv-title"
                  className="control sm:max-w-xl"
                  maxLength={120}
                  disabled={!editable}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setDirty(true);
                  }}
                />
              </Field>
              <Field id="sv-focus" label="What the conversation must establish" hint="Optional.">
                <textarea
                  id="sv-focus"
                  className="control"
                  maxLength={2000}
                  disabled={!editable}
                  value={String((isObj(doc.metadata) ? doc.metadata.focus : "") ?? "")}
                  onChange={(e) => {
                    const meta: Doc = { ...(isObj(doc.metadata) ? doc.metadata : {}) };
                    if (e.target.value) meta.focus = e.target.value;
                    else delete meta.focus;
                    change({ ...doc, metadata: meta });
                  }}
                />
              </Field>
            </Card>
          </DisclosureGroup>
        </TabPanel>
        <TabPanel idPrefix="ws" id="conversation" active={tab === "conversation"}>
          <ConversationTab
            doc={doc}
            onChange={change}
            editable={editable}
            styles={p.styles}
            fields={fields}
            canOpenStyle={p.access.canOpenStyles}
          />
        </TabPanel>
        <TabPanel idPrefix="ws" id="fields" active={tab === "fields"}>
          <FieldsTab
            doc={doc}
            onChange={change}
            editable={editable}
            fields={fields}
            library={p.library}
            programs={p.programs}
            programVersionId={p.version.reference_program_version_id}
            limits={limits}
            onProgram={async (versionId) => {
              // Saved straight away so the program's customer fields are loaded for the author.
              const { status } = await bffPost(
                `/bff/studio-versions/survey/${p.version.version_id}`,
                csrf,
                body(versionId),
              );
              if (status === 200) {
                setDirty(false);
                router.refresh();
              }
            }}
          />
        </TabPanel>
        <TabPanel idPrefix="ws" id="evaluation" active={tab === "evaluation"}>
          <EvaluationTab doc={doc} onChange={change} editable={editable} />
        </TabPanel>
        <TabPanel idPrefix="ws" id="routing" active={tab === "routing"}>
          <RoutingTab
            versionId={p.version.version_id}
            fields={fields}
            answers={earlierAnswers(list, p.library, list.length, 0)}
            dirty={dirty}
            onSave={editable ? saveNow : undefined}
            rowVersion={p.version.row_version}
          />
        </TabPanel>
        <TabPanel idPrefix="ws" id="preview" active={tab === "preview"}>
          <PreviewTab
            versionId={p.version.version_id}
            doc={p.version.definition_document}
            library={p.library}
            fields={fields}
            programVersionId={
              p.version.reference_program_version_id ??
              p.programs.find((x) => x.title === p.program?.title)?.versionId ??
              null
            }
            programSchema={p.program?.input_schema}
            dirty={dirty}
            onSave={editable ? saveNow : undefined}
            rowVersion={p.version.row_version}
          />
        </TabPanel>
        <TabPanel idPrefix="ws" id="history" active={tab === "history"}>
          <HistoryTab base={base} data={p.history} currentId={p.version.version_id} />
        </TabPanel>
      </WorkspaceShell>
    </div>
  );
}
