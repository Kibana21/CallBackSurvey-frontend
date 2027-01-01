// Survey Studio's editing model: pure operations on the survey, module and conversation-style
// documents (configuration-authoring.md §3, §5, §11). The backend is the validator; this file
// gives authors working defaults so that a question needs only its wording. Nothing here knows
// any particular program.
import type { FieldInfo } from "@/lib/conditions";

export type Doc = Record<string, unknown>;
export type StepType =
  "YES_NO" | "SINGLE_CHOICE" | "MULTI_SELECT" | "NUMBER" | "FREE_TEXT" | "STATEMENT";
export type ModuleKind = "OPENING" | "IDENTITY" | "STANDARD" | "CONCLUSION";
export type Step = Doc & { key: string; title: string; type: StepType; prompt: Text };
export type Text = Record<string, string>;
export type Option = { value: string; label: Text; aliases?: string[]; candidate_flag?: string };
export type ModuleDef = Doc & { kind: ModuleKind; title: string; steps: Step[] };
export type Section = Doc & {
  alias: string;
  inline?: ModuleDef;
  module?: { module_code: string; version_no: number };
};
export type LibraryModule = {
  code: string;
  title: string;
  kind: ModuleKind;
  versionNo: number;
  liveVersionNo: number | null;
  definition: ModuleDef;
  needs: string[]; // customer fields the module reads
};
export type Style = {
  code: string;
  title: string;
  versionNo: number;
  liveVersionNo: number | null;
  definition: Doc;
};

export const LANG = "en"; // the platform's only language until the language decision
export const ANSWER_TYPES: { value: StepType; label: string }[] = [
  { value: "YES_NO", label: "Yes / No" },
  { value: "SINGLE_CHOICE", label: "Single choice" },
  { value: "MULTI_SELECT", label: "Multiple selection" },
  { value: "FREE_TEXT", label: "Free text" },
  { value: "NUMBER", label: "Number" },
  { value: "STATEMENT", label: "Statement" },
];
export const KIND_LABELS: Record<ModuleKind, string> = {
  OPENING: "Opening",
  IDENTITY: "Customer verification",
  STANDARD: "Questions",
  CONCLUSION: "Conclusion",
};
export const DECLINE_LABELS: Record<string, string> = {
  CONTINUE: "Continue with the next question",
  END_UNVERIFIABLE: "End the call as not verified",
  HANDOFF: "Hand over to a person",
};
export const OUTCOMES: { value: string; label: string }[] = [
  { value: "PASS", label: "Pass" },
  { value: "REVIEW", label: "Needs review" },
  { value: "ESCALATE", label: "Escalate" },
  { value: "UNVERIFIABLE", label: "Could not be verified" },
];
export const FLAG_LABELS: Record<string, string> = {
  OK: "Fine",
  CONCERN: "A concern",
  RED_FLAG: "A red flag",
};

const isObj = (v: unknown): v is Doc => typeof v === "object" && v !== null && !Array.isArray(v);
export const text = (v: unknown): string =>
  isObj(v) && typeof v[LANG] === "string" ? v[LANG] : "";
export const toText = (value: string): Text => ({ [LANG]: value });

/** A name the platform can use, made from what the author typed (never asked for). */
export function slug(label: string, taken: Iterable<string>, fallback = "item"): string {
  const base =
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .replace(/^[^a-z]+/, "")
      .slice(0, 48)
      .replace(/_+$/, "") || fallback;
  const used = new Set(taken);
  let key = base;
  for (let i = 2; used.has(key); i++) key = `${base}_${i}`;
  return key;
}

export function code(label: string, taken: Iterable<string> = [], fallback = "ITEM"): string {
  const base =
    label
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .replace(/^[^A-Z]+/, "")
      .slice(0, 56)
      .replace(/_+$/, "") || fallback;
  const used = new Set(taken);
  let out = base;
  for (let i = 2; used.has(out); i++) out = `${base}_${i}`;
  return out;
}

const shortTitle = (wording: string) => wording.trim().replace(/\s+/g, " ").slice(0, 120);

// --- questions -------------------------------------------------------------------------------

/** A new question: mandatory Yes / No, asked always, continuing to the next question. */
export function newQuestion(taken: string[], clarifications = 1): Step {
  return {
    key: slug("question", taken, "question"),
    title: "New question",
    type: "YES_NO",
    prompt: toText(""),
    wording_mode: "PARAPHRASE",
    required: true,
    clarification: { max: clarifications },
    on_decline: "END_UNVERIFIABLE",
  };
}

/** Set the wording. The short title and the answer name follow it while they are still the
 * generated ones, so an author who never opens "More options" never has to name anything. */
export function setWording(step: Step, wording: string, taken: string[]): Step {
  const before = text(step.prompt);
  const generatedTitle = step.title === "New question" || step.title === shortTitle(before);
  const others = taken.filter((k) => k !== step.key);
  const generatedKey =
    /^question(_\d+)?$/.test(step.key) || step.key === slug(before, others, "question");
  const title = generatedTitle ? shortTitle(wording) || "New question" : step.title;
  return {
    ...step,
    prompt: { ...step.prompt, [LANG]: wording },
    title,
    key: generatedKey ? slug(wording, others, "question") : step.key,
  };
}

const QUESTION_ONLY = [
  "wording_mode",
  "required",
  "clarification",
  "on_decline",
  "routes",
  "expected",
  "rubric",
  "confirm_low_confidence",
  "remedial",
  "evidence_required",
  "yes_candidate_flag",
  "no_candidate_flag",
];
const TYPE_ONLY = [
  "options",
  "min_selected",
  "max_selected",
  "number_kind",
  "minimum",
  "maximum",
  "max_length",
];

/** Change the answer type, keeping the wording and adding only what the new type needs. */
export function setType(step: Step, type: StepType, clarifications = 1): Step {
  const out: Doc = { ...step, type };
  for (const k of TYPE_ONLY) delete out[k];
  if (type === "STATEMENT") {
    for (const k of QUESTION_ONLY) delete out[k];
    return out as Step;
  }
  out.wording_mode ??= "PARAPHRASE";
  out.required ??= true;
  out.clarification ??= { max: clarifications };
  out.on_decline ??= out.required ? "END_UNVERIFIABLE" : "CONTINUE";
  if (type === "SINGLE_CHOICE" || type === "MULTI_SELECT")
    out.options = [
      { value: "OPTION_1", label: toText("") },
      { value: "OPTION_2", label: toText("") },
    ];
  if (type === "NUMBER") out.number_kind = "INTEGER";
  if (type === "FREE_TEXT") out.max_length = 500;
  if (type !== "YES_NO") {
    delete out.yes_candidate_flag;
    delete out.no_candidate_flag;
  }
  return out as Step;
}

/** Mandatory or optional. What happens when the customer declines follows, unless the author
 * has chosen it: a mandatory question ends the call as not verified, an optional one goes on. */
export function setRequired(step: Step, required: boolean): Step {
  const automatic =
    (step.required === true && step.on_decline === "END_UNVERIFIABLE") ||
    (step.required === false && step.on_decline === "CONTINUE") ||
    step.on_decline === undefined;
  return {
    ...step,
    required,
    on_decline: automatic ? (required ? "END_UNVERIFIABLE" : "CONTINUE") : step.on_decline,
  };
}

export function options(step: Step): Option[] {
  return Array.isArray(step.options) ? (step.options as Option[]) : [];
}

/** Set an option's label; its stored value follows the label while it is still generated. */
export function setOptionLabel(step: Step, index: number, label: string): Step {
  const list = options(step);
  const current = list[index];
  if (!current) return step;
  const others = list.filter((_, i) => i !== index).map((o) => o.value);
  const generated =
    /^OPTION_\d+$/.test(current.value) || current.value === code(text(current.label), others);
  const value =
    generated && label.trim() ? code(label, others, `OPTION_${index + 1}`) : current.value;
  return {
    ...step,
    options: list.map((o, i) => (i === index ? { ...o, value, label: toText(label) } : o)),
  };
}

export function addOption(step: Step): Step {
  const list = options(step);
  const value = code(
    `OPTION_${list.length + 1}`,
    list.map((o) => o.value),
  );
  return { ...step, options: [...list, { value, label: toText("") }] };
}

export function removeOption(step: Step, index: number): Step {
  return { ...step, options: options(step).filter((_, i) => i !== index) };
}

export function answerSummary(step: Step): string {
  const label = ANSWER_TYPES.find((t) => t.value === step.type)?.label ?? "Question";
  if (step.type === "SINGLE_CHOICE" || step.type === "MULTI_SELECT")
    return `${label} · ${options(step).length} options`;
  return label;
}

// --- a module's own list of questions ---------------------------------------------------------

export const steps = (m: ModuleDef | undefined): Step[] =>
  m && Array.isArray(m.steps) ? m.steps : [];

export function withSteps(m: ModuleDef, list: Step[]): ModuleDef {
  return { ...m, steps: list };
}

export function move<T>(list: T[], index: number, direction: -1 | 1): T[] {
  const to = index + direction;
  if (index < 0 || to < 0 || to >= list.length) return list;
  const out = [...list];
  [out[index], out[to]] = [out[to]!, out[index]!];
  return out;
}

export function duplicateStep(m: ModuleDef, index: number): ModuleDef {
  const list = steps(m);
  const source = list[index];
  if (!source) return m;
  const copy = {
    ...structuredClone(source),
    key: slug(
      source.key,
      list.map((s) => s.key),
    ),
  };
  delete (copy as Doc).routes; // routes name other questions; a copy starts without them
  return withSteps(m, [...list.slice(0, index + 1), copy, ...list.slice(index + 1)]);
}

// --- survey sections -------------------------------------------------------------------------

export function emptySurvey(title: string): Doc {
  return {
    definition_schema_version: 2,
    metadata: { title },
    test_only: true,
    sections: [],
    variable_exposure: {},
    evaluation: {
      instructions: [],
      indicator_tags: [],
      outcome_definitions: Object.fromEntries(OUTCOMES.map((o) => [o.value, ""])),
    },
  };
}

export const sections = (doc: Doc): Section[] =>
  Array.isArray(doc.sections) ? (doc.sections as Section[]) : [];
export const withSections = (doc: Doc, list: Section[]): Doc => ({ ...doc, sections: list });
const aliases = (doc: Doc) => sections(doc).map((s) => s.alias);

/** Where a new section of questions goes: before a closing section, otherwise at the end. */
export function bodyEnd(doc: Doc, library: LibraryModule[]): number {
  const list = sections(doc);
  const last = list[list.length - 1];
  return last && sectionKind(last, library) === "CONCLUSION" ? list.length - 1 : list.length;
}

export function sectionKind(section: Section, library: LibraryModule[]): ModuleKind {
  if (section.inline) return section.inline.kind ?? "STANDARD";
  return moduleOf(section, library)?.kind ?? "STANDARD";
}

export function moduleOf(section: Section, library: LibraryModule[]): LibraryModule | undefined {
  const ref = section.module;
  return ref
    ? library.find((m) => m.code === ref.module_code && m.versionNo === ref.version_no)
    : undefined;
}

export function sectionTitle(section: Section, library: LibraryModule[]): string {
  if (section.inline) return section.inline.title || "Questions";
  return (
    moduleOf(section, library)?.title ??
    library.find((m) => m.code === section.module?.module_code)?.title ??
    "Library module"
  );
}

export function sectionSteps(section: Section, library: LibraryModule[]): Step[] {
  return section.inline ? steps(section.inline) : steps(moduleOf(section, library)?.definition);
}

export function addInlineSection(doc: Doc, title: string, at: number): Doc {
  const list = sections(doc);
  const section: Section = {
    alias: slug(title, aliases(doc), "section"),
    inline: { kind: "STANDARD", title, steps: [] },
  };
  return withSections(doc, [...list.slice(0, at), section, ...list.slice(at)]);
}

export function insertModule(doc: Doc, module: LibraryModule, at: number): Doc {
  const list = sections(doc);
  const section: Section = {
    alias: slug(module.title, aliases(doc), "section"),
    module: { module_code: module.code, version_no: module.versionNo },
  };
  return withModuleIndicators(
    withSections(doc, [...list.slice(0, at), section, ...list.slice(at)]),
    module,
  );
}

/**
 * A library module's questions may be linked to indicators. The survey lists them on its
 * Evaluation tab, so they are added there when the module is used: the author has nothing to
 * look up, and can rename them later.
 */
export function withModuleIndicators(doc: Doc, module: LibraryModule): Doc {
  const evaluation = isObj(doc.evaluation) ? doc.evaluation : {};
  const listed = Array.isArray(evaluation.indicator_tags)
    ? (evaluation.indicator_tags as { tag: string; title: string }[])
    : [];
  const known = new Set(listed.map((t) => t.tag));
  const missing = new Set<string>();
  for (const step of steps(module.definition)) {
    const rubric = isObj(step.rubric) ? step.rubric : {};
    for (const tag of Array.isArray(rubric.indicator_tags) ? rubric.indicator_tags : [])
      if (typeof tag === "string" && !known.has(tag)) missing.add(tag);
  }
  if (missing.size === 0) return doc;
  const title = (tag: string) => {
    const words = tag.replace(/_/g, " ");
    return words.charAt(0).toUpperCase() + words.slice(1);
  };
  return {
    ...doc,
    evaluation: {
      ...evaluation,
      indicator_tags: [...listed, ...[...missing].map((tag) => ({ tag, title: title(tag) }))],
    },
  };
}

function answerRefs(node: unknown, alias: string, found: Set<string>): void {
  if (Array.isArray(node)) node.forEach((n) => answerRefs(n, alias, found));
  else if (isObj(node)) {
    const fact = typeof node.fact === "string" ? node.fact : "";
    const m = /^answer(?:_status|_match)?:(.+)$/.exec(fact);
    if (m && m[1]!.startsWith(`${alias}.`)) found.add(m[1]!.slice(alias.length + 1));
    Object.values(node).forEach((v) => answerRefs(v, alias, found));
  }
}

export type VersionChange = {
  doc: Doc;
  added: string[];
  toCorrect: string[];
  noLongerUsed: string[];
};

/**
 * Change the library version a section of a draft uses, and bring the rest of the draft in line
 * where that is safe.
 *
 * Safe and done automatically: things to listen for that the new version uses are added to the
 * survey's Evaluation list. Never done automatically: nothing is removed, and no question or
 * rule the author wrote is rewritten. What the new version no longer has but the survey still
 * relies on is returned in plain words, so the author knows exactly what to correct. Only the
 * draft in the editor changes; published surveys keep the versions they pinned.
 */
export function changeModuleVersion(
  doc: Doc,
  index: number,
  versionNo: number,
  library: LibraryModule[],
): VersionChange {
  const list = sections(doc);
  const section = list[index];
  if (!section?.module) return { doc, added: [], toCorrect: [], noLongerUsed: [] };
  const before = moduleOf(section, library);
  const after = library.find(
    (m) => m.code === section.module!.module_code && m.versionNo === versionNo,
  );
  let next = setSection(doc, index, {
    ...section,
    module: { module_code: section.module.module_code, version_no: versionNo },
  });
  if (!after) return { doc: next, added: [], toCorrect: [], noLongerUsed: [] };
  const tagsOf = (m: LibraryModule | undefined) => {
    const out = new Set<string>();
    for (const step of steps(m?.definition)) {
      const rubric = isObj(step.rubric) ? step.rubric : {};
      for (const tag of Array.isArray(rubric.indicator_tags) ? rubric.indicator_tags : [])
        if (typeof tag === "string") out.add(tag);
    }
    return out;
  };
  const listedBefore = new Set(indicatorTags(next).map((t) => t.tag));
  next = withModuleIndicators(next, after);
  const listed = indicatorTags(next);
  const added = listed.filter((t) => !listedBefore.has(t.tag)).map((t) => t.title);
  const newTags = tagsOf(after);
  const usedElsewhere = new Set<string>();
  sections(next).forEach((s, i) => {
    if (i === index) return;
    const source = s.inline ? steps(s.inline) : steps(moduleOf(s, library)?.definition);
    for (const step of source) {
      const rubric = isObj(step.rubric) ? step.rubric : {};
      for (const tag of Array.isArray(rubric.indicator_tags) ? rubric.indicator_tags : [])
        if (typeof tag === "string") usedElsewhere.add(tag);
    }
  });
  const noLongerUsed = [...tagsOf(before)]
    .filter((tag) => !newTags.has(tag) && !usedElsewhere.has(tag))
    .map((tag) => listed.find((t) => t.tag === tag)?.title ?? tag);
  // Questions the survey refers to that the new version no longer has.
  const keys = new Set(steps(after.definition).map((s) => s.key));
  const titleBefore = (key: string) =>
    steps(before?.definition).find((s) => s.key === key)?.title ?? key;
  const toCorrect: string[] = [];
  sections(next).forEach((s, i) => {
    const where = sectionTitle(s, library);
    const refs = new Set<string>();
    if (i === index) {
      answerRefs(s.applicable_if, section.alias, refs);
      const overrides = Array.isArray((s as Doc).route_overrides)
        ? ((s as Doc).route_overrides as Doc[])
        : [];
      for (const o of overrides)
        if (typeof o.step === "string" && !keys.has(o.step))
          toCorrect.push(
            `A rule for what happens after “${titleBefore(o.step)}” was written in this survey, but version ${versionNo} no longer has that question. Remove the rule in this section.`,
          );
    } else {
      answerRefs(s.applicable_if, section.alias, refs);
      for (const key of refs)
        if (!keys.has(key))
          toCorrect.push(
            `The section “${where}” is included depending on the answer to “${titleBefore(key)}”, which version ${versionNo} no longer asks. Change when that section is included.`,
          );
      refs.clear();
      if (s.inline)
        for (const step of steps(s.inline)) {
          const own = new Set<string>();
          answerRefs(step.applicable_if, section.alias, own);
          answerRefs(step.routes, section.alias, own);
          for (const key of own)
            if (!keys.has(key))
              toCorrect.push(
                `The question “${step.title}” in “${where}” depends on the answer to “${titleBefore(key)}”, which version ${versionNo} no longer asks. Open that question and change when it is asked or what happens next.`,
              );
        }
    }
    for (const key of refs)
      if (i === index && !keys.has(key))
        toCorrect.push(
          `This section is included depending on its own question “${titleBefore(key)}”, which version ${versionNo} no longer asks.`,
        );
  });
  return { doc: next, added, toCorrect, noLongerUsed };
}

function indicatorTags(doc: Doc): { tag: string; title: string }[] {
  const evaluation = isObj(doc.evaluation) ? doc.evaluation : {};
  return Array.isArray(evaluation.indicator_tags)
    ? (evaluation.indicator_tags as { tag: string; title: string }[])
    : [];
}

export function duplicateSection(doc: Doc, index: number, library: LibraryModule[]): Doc {
  const list = sections(doc);
  const source = list[index];
  if (!source) return doc;
  const copy: Section = {
    ...structuredClone(source),
    alias: slug(sectionTitle(source, library), aliases(doc), "section"),
  };
  if (copy.inline) copy.inline = { ...copy.inline, title: `${copy.inline.title} (copy)` };
  return withSections(doc, [...list.slice(0, index + 1), copy, ...list.slice(index + 1)]);
}

export function setSection(doc: Doc, index: number, section: Section): Doc {
  return withSections(
    doc,
    sections(doc).map((s, i) => (i === index ? section : s)),
  );
}

export function renameSection(doc: Doc, index: number, title: string): Doc {
  const list = sections(doc);
  const current = list[index];
  if (!current?.inline) return doc;
  const others = list.filter((_, i) => i !== index).map((s) => s.alias);
  // The section's internal name follows its title only while nothing refers to it by name.
  const generated = current.alias === slug(current.inline.title, others, "section");
  const used = JSON.stringify(doc).includes(`:${current.alias}.`);
  return setSection(doc, index, {
    ...current,
    alias: generated && !used ? slug(title, others, "section") : current.alias,
    inline: { ...current.inline, title },
  });
}

/**
 * Add a question. Into the given section when it is written in this survey; otherwise into the
 * last section of questions written here, or a new "Questions" section (so an empty survey needs
 * no section to be created first). Returns where the question went.
 */
export function addQuestion(
  doc: Doc,
  library: LibraryModule[],
  clarifications: number,
  sectionIndex?: number,
): { doc: Doc; section: number; step: number } {
  let list = sections(doc);
  let at = sectionIndex ?? -1;
  if (at < 0 || !list[at]?.inline) {
    at = list.findLastIndex((s) => s.inline && (s.inline.kind ?? "STANDARD") === "STANDARD");
    if (at < 0) {
      at = bodyEnd(doc, library);
      doc = addInlineSection(doc, "Questions", at);
      list = sections(doc);
    }
  }
  const target = list[at]!;
  const existing = steps(target.inline);
  const question = newQuestion(
    existing.map((s) => s.key),
    clarifications,
  );
  const next = setSection(doc, at, {
    ...target,
    inline: withSteps(target.inline!, [...existing, question]),
  });
  return { doc: next, section: at, step: existing.length };
}

export function setStep(doc: Doc, section: number, index: number, step: Step): Doc {
  const target = sections(doc)[section];
  if (!target?.inline) return doc;
  const list = steps(target.inline);
  const previous = list[index];
  let inline = withSteps(
    target.inline,
    list.map((s, i) => (i === index ? step : s)),
  );
  // Keep what refers to the question pointing at it when its generated name changes.
  if (previous && previous.key !== step.key)
    inline = JSON.parse(
      JSON.stringify(inline)
        .replaceAll(`"answer:${previous.key}"`, `"answer:${step.key}"`)
        .replaceAll(`"answer_status:${previous.key}"`, `"answer_status:${step.key}"`)
        .replaceAll(`{"step":"${previous.key}"}`, `{"step":"${step.key}"}`),
    ) as ModuleDef;
  return setSection(doc, section, { ...target, inline });
}

// --- what a condition or a route can refer to --------------------------------------------------

function answerField(step: Step, fact: string, group: string): FieldInfo | null {
  const base = {
    fact,
    label: `Answer to “${step.title}”`,
    group,
    optional: false,
    classification: null,
  };
  const opts = options(step).map((o) => ({ value: o.value, label: text(o.label) || o.value }));
  switch (step.type) {
    case "YES_NO":
      return { ...base, kind: "boolean", options: [] };
    case "SINGLE_CHOICE":
      return { ...base, kind: "enum", options: opts };
    case "MULTI_SELECT":
      return { ...base, kind: "array", options: opts };
    case "NUMBER":
      return { ...base, kind: step.number_kind === "DECIMAL" ? "decimal" : "integer", options: [] };
    default:
      return null; // free text and statements are not compared
  }
}

/** Earlier answers a question's "when to ask" can use: earlier questions of its own section,
 * and (in a survey) of earlier sections. */
export function earlierAnswers(
  list: Section[],
  library: LibraryModule[],
  section: number,
  step: number,
  includeOwn = false,
): FieldInfo[] {
  const out: FieldInfo[] = [];
  list.forEach((sec, s) => {
    if (s > section) return;
    const title = sectionTitle(sec, library);
    sectionSteps(sec, library).forEach((q, i) => {
      if (s === section && (i > step || (i === step && !includeOwn))) return;
      const fact = s === section || !sec.alias ? `answer:${q.key}` : `answer:${sec.alias}.${q.key}`;
      const field = answerField(q, fact, `Earlier answers · ${title}`);
      if (field) out.push(field);
    });
  });
  return out;
}

export type Destination = { value: string; label: string; go_to: Doc };

/** Where an answer can send the conversation: only forwards, so nothing is typed or guessed. */
export function destinations(
  list: Section[],
  library: LibraryModule[],
  section: number,
  step: number,
  inSurvey: boolean,
): Destination[] {
  const own = sectionSteps(list[section]!, library);
  const out: Destination[] = own.slice(step + 1).map((q) => ({
    value: `step:${q.key}`,
    label: `Go to “${q.title}”`,
    go_to: { step: q.key },
  }));
  out.push({
    value: "special:NEXT_SECTION",
    label: "Skip to the next section",
    go_to: { special: "NEXT_SECTION" },
  });
  if (inSurvey && list[section]?.inline)
    list.slice(section + 2).forEach((sec) => {
      out.push({
        value: `section:${sec.alias}`,
        label: `Skip to “${sectionTitle(sec, library)}”`,
        go_to: { section: sec.alias },
      });
    });
  out.push(
    {
      value: "special:CONCLUSION",
      label: "Go to the conclusion",
      go_to: { special: "CONCLUSION" },
    },
    { value: "special:HANDOFF", label: "Hand over to a person", go_to: { special: "HANDOFF" } },
    {
      value: "special:END_UNVERIFIABLE",
      label: "End the call as not verified",
      go_to: { special: "END_UNVERIFIABLE" },
    },
    {
      value: "special:END_REFUSED",
      label: "End the call: the customer declined",
      go_to: { special: "END_REFUSED" },
    },
  );
  return out;
}

export function destinationValue(goTo: unknown): string {
  if (!isObj(goTo)) return "";
  if (typeof goTo.step === "string") return `step:${goTo.step}`;
  if (typeof goTo.section === "string") return `section:${goTo.section}`;
  return typeof goTo.special === "string" ? `special:${goTo.special}` : "";
}

// --- wording with customer fields ---------------------------------------------------------------

const TOKEN = /\{\{(input:[^}|]+)(?:\|([a-z_]+))?\}\}/g;

/** Wording as people read it: a customer field appears as its label in brackets. */
export function readable(wording: string, fields: FieldInfo[]): string {
  return wording.replace(TOKEN, (_m, fact: string) => {
    const field = fields.find((f) => f.fact === fact);
    return `[${field?.label ?? "customer field"}]`;
  });
}

/** What is inserted into wording for a field (dates read naturally by default). */
export function tokenFor(field: FieldInfo): string {
  const format = field.kind === "date" || field.kind === "date-time" ? "|date_long" : "";
  return `{{${field.fact}${format}}}`;
}

export function fieldsUsed(doc: unknown): string[] {
  const found = new Set<string>();
  for (const m of JSON.stringify(doc ?? {}).matchAll(/input:(?:\/[a-z][a-z0-9_]*)+/g))
    found.add(m[0]);
  return [...found].sort();
}

/** How a field is shared unless the survey says otherwise (follows its data protection label). */
export function defaultSharing(classification: string | null): string {
  if (classification === "INTERNAL") return "IMMEDIATE";
  return classification === "SENSITIVE_PII" ? "BACKEND_ONLY" : "POST_VERIFICATION";
}
export const SHARING_ORDER = ["IMMEDIATE", "POST_VERIFICATION", "BACKEND_ONLY"];

/** Fields compared privately ("answer on file") are never shared with the assistant. */
export function privateFields(doc: Doc, library: LibraryModule[]): Set<string> {
  const out = new Set<string>();
  for (const sec of sections(doc))
    for (const q of sectionSteps(sec, library))
      if (isObj(q.expected) && typeof q.expected.fact === "string") out.add(q.expected.fact);
  return out;
}

// --- a sample customer and sample answers for the preview ---------------------------------------

/** A synthetic customer that fits the program's customer fields (never real data). */
export function sampleCustomer(schema: unknown): Doc {
  const build = (node: unknown, key: string): unknown => {
    if (!isObj(node)) return undefined;
    if (node.type === "object") {
      const out: Doc = {};
      const props = isObj(node.properties) ? node.properties : {};
      const required = new Set(Array.isArray(node.required) ? (node.required as string[]) : []);
      for (const [k, child] of Object.entries(props)) {
        if (!required.has(k) && isObj(child) && (child.type === "object" || child.type === "array"))
          continue;
        const v = build(child, k);
        if (v !== undefined) out[k] = v;
      }
      return out;
    }
    if (node.type === "array") {
      const min = typeof node.minItems === "number" ? node.minItems : 0;
      const item = build(node.items, key);
      return min > 0 && item !== undefined ? [item] : [];
    }
    if (node.type === "boolean") return false;
    if (node.type === "integer") return typeof node.minimum === "number" ? node.minimum : 1;
    if (Array.isArray(node.enum)) return node.enum[0];
    if (node.format === "date") return "2026-12-01";
    if (node.format === "date-time") return "2026-12-01T09:00:00Z";
    if (node["x-value-type"] === "decimal") return "100.00";
    if (typeof node.pattern === "string") return patternSample(node.pattern);
    const title = typeof node.title === "string" ? node.title : key;
    return `Synthetic ${title}`.slice(0, typeof node.maxLength === "number" ? node.maxLength : 60);
  };
  return (build(schema, "") as Doc) ?? {};
}

/**
 * A value that fits a field's allowed format. Likely values are tried against the format itself,
 * so the sample is never rejected for a format the author did not choose.
 */
function patternSample(pattern: string): string {
  let format: RegExp;
  try {
    format = new RegExp(pattern);
  } catch {
    return "SYN-0001";
  }
  const letters = Number(pattern.match(/\[A-Z[^\]]*\]\{(\d+)/)?.[1] ?? 3);
  const digits = Number(pattern.match(/(?:\[0-9\]|\\d)\{(\d+)/)?.[1] ?? 4);
  const least = Number(pattern.match(/\{(\d+),/)?.[1] ?? 4);
  const candidates = [
    ...(pattern.includes("\\.") ? ["100.00"] : []),
    `${"S".repeat(letters)}-${"1".repeat(digits)}`,
    `${"S".repeat(letters)}${"1".repeat(digits)}`,
    "SYN-0001".padEnd(least, "0"),
    "SYN0001".padEnd(least, "0"),
    "SYN_0001".padEnd(least, "0"),
    "1".repeat(digits),
    "S".repeat(letters),
    "S".repeat(Math.max(least, 1)),
    "s".repeat(Math.max(least, 1)),
    "1".repeat(Math.max(least, 1)),
    "syn-0001",
    "Synthetic",
    "100.00",
    "100",
  ];
  return candidates.find((c) => format.test(c)) ?? candidates[3]!;
}

/** Sample answers where every answer is the satisfactory one, so the whole conversation shows. */
export function sampleAnswers(list: Section[], library: LibraryModule[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const good = (flag: unknown) => flag === undefined || flag === "OK";
  for (const sec of list)
    for (const q of sectionSteps(sec, library)) {
      const name = `${sec.alias}.${q.key}`;
      const opts = options(q);
      const routesAway = JSON.stringify(q.routes ?? []);
      if (q.type === "YES_NO") {
        const yes = good(q.yes_candidate_flag) && !routesAway.includes('"is_true"');
        out[name] = yes || !good(q.no_candidate_flag) ? yes || !good(q.no_candidate_flag) : false;
        if (!good(q.yes_candidate_flag) && good(q.no_candidate_flag)) out[name] = false;
      } else if (q.type === "SINGLE_CHOICE")
        out[name] = (opts.find((o) => good(o.candidate_flag)) ?? opts[0])?.value ?? "";
      else if (q.type === "MULTI_SELECT") out[name] = opts.slice(0, 1).map((o) => o.value);
      else if (q.type === "NUMBER")
        out[name] =
          q.number_kind === "DECIMAL"
            ? String(q.minimum ?? "1")
            : Number(q.maximum ?? q.minimum ?? 1);
      else if (q.type === "FREE_TEXT") out[name] = "Sample answer";
    }
  return out;
}
