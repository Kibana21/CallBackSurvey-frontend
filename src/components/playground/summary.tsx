import { CircleAlert, CircleCheck, CircleMinus, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { TestAgain } from "@/components/playground/conversation";
import { buttonVariants } from "@/components/ui/button";
import { Card, SectionLabel } from "@/components/ui/card";
import { Callout } from "@/components/ui/feedback";
import { DetailItem, DetailList } from "@/components/ui/page";
import { Stat, StatGrid } from "@/components/ui/stat";
import { StatusPill, Tag } from "@/components/ui/status";
import { Table, TableCard, Td, Th, Tr } from "@/components/ui/table";
import { cn } from "@/lib/cn";
import {
  availabilityStatus,
  endingStatus,
  PROGRESS_WORDS,
  type Summary,
  type SurveyInfo,
} from "@/lib/playground";

type Row = {
  section: string;
  question: string | null;
  mandatory?: boolean;
  reason_label?: string;
  within_unresolved_section?: boolean;
  questions_inside?: number;
};
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** A list of questions (or whole sections) of one kind, shown only when there is something. */
function Rows({
  id,
  title,
  count,
  lead,
  rows,
}: {
  id: string;
  title: string;
  count: string;
  lead: ReactNode;
  rows: Row[];
}) {
  return (
    <Card
      className="flex min-w-0 scroll-mt-4 flex-col gap-2 p-5"
      aria-labelledby={id}
      id={`${id}-card`}
    >
      <SectionLabel id={id}>
        {title} · {count}
      </SectionLabel>
      <p className="m-0 text-small text-ink-secondary">{lead}</p>
      <ul className="m-0 flex list-none flex-col gap-2 p-0 text-body-sm">
        {rows.map((r, i) => (
          <li key={i} className={cn("flex flex-col", r.within_unresolved_section && "pl-4")}>
            <span className="flex flex-wrap items-center gap-1.5 font-medium">
              {r.question ?? `Section: ${r.section}`}
              {r.mandatory && <Tag>Mandatory</Tag>}
            </span>
            <span className="text-small text-ink-secondary">
              {r.question
                ? r.within_unresolved_section
                  ? `A question of the section “${r.section}”, counted with its section`
                  : r.section
                : `The whole section${
                    r.questions_inside
                      ? ` (${plural(r.questions_inside, "question", "questions")} inside it)`
                      : ""
                  }`}
              {r.reason_label && !r.within_unresolved_section ? ` · ${r.reason_label}` : ""}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** One of the four results, each said on its own: words first, with a mark that is not alone. */
function Result({
  label,
  value,
  note,
  tone,
}: {
  label: string;
  value: string;
  note?: string;
  tone: "success" | "attention" | "neutral";
}) {
  const Icon: LucideIcon =
    tone === "success" ? CircleCheck : tone === "attention" ? CircleAlert : CircleMinus;
  // A group of a description list holds its term and description only: the mark sits in the term.
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-inner border border-line bg-surface-muted px-3 py-2.5">
      <dt className="flex items-center gap-1.5 text-small text-ink-secondary">
        <Icon
          aria-hidden="true"
          className={cn(
            "size-4 shrink-0",
            tone === "success" && "text-success",
            tone === "attention" && "text-attention",
            tone === "neutral" && "text-ink-muted",
          )}
        />
        {label}
      </dt>
      <dd className="m-0 flex min-w-0 flex-col">
        <span className="break-words text-body-sm font-semibold text-ink">{value}</span>
        {note && <span className="text-caption text-ink-muted">{note}</span>}
      </dd>
    </div>
  );
}

/**
 * What a test conversation covered, in the survey's own titles, most important first: how it
 * ended and the four separate results, then counts, then the detail. It reports the
 * conversation; it never says whether the answers are good. A verification answer is only ever
 * "Checked privately". Every count and list comes from the service, which places each question
 * in exactly one of them; a count of zero says nothing about any other count.
 */
export function TestSummary({
  testId,
  summary,
  survey,
  canOpenStudio,
}: {
  testId: string;
  summary: Summary;
  survey: SurveyInfo;
  canOpenStudio: boolean;
}) {
  const status = endingStatus(summary.how_it_ended);
  const { counts, result, verification } = summary;
  const completed = result.conversation_completed;
  const availability = availabilityStatus(survey.operational_use);
  const tries =
    verification.attempts_allowed > 0
      ? `${verification.attempts_used} of ${plural(verification.attempts_allowed, "try", "tries")} used`
      : undefined;
  const unresolved = counts.unresolved_sections + counts.unresolved_questions;
  const sections = summary.could_not_be_decided.filter((r) => r.question === null);
  // Each unresolved section, followed by the questions inside it; then questions on their own.
  const undecided: Row[] = [
    ...sections.flatMap((s) => [
      s,
      ...summary.could_not_be_decided.filter(
        (r) => r.question !== null && r.within_unresolved_section && r.section === s.section,
      ),
    ]),
    ...summary.could_not_be_decided.filter(
      (r) => r.question !== null && !r.within_unresolved_section,
    ),
  ];
  return (
    <div className="flex flex-col gap-5">
      <Card className="flex flex-col gap-4 p-5" aria-labelledby="sm-result">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <SectionLabel id="sm-result">How the conversation ended</SectionLabel>
          <StatusPill tone={status.tone} className="whitespace-normal">
            {status.label}
          </StatusPill>
        </div>
        {!summary.ended ? (
          <Callout kind="info" role="note">
            This conversation is still in progress. The summary shows what has happened so far.
          </Callout>
        ) : completed ? (
          <Callout kind="success" role="note" title="The conversation reached its end.">
            Completed means every mandatory question that applied was asked and answered or
            declined. It is not a pass: whether the answers are satisfactory is decided later, by
            evaluation and review.
            {unresolved > 0 &&
              " Something optional could not be determined for this customer; that did not stop the conversation, and it is listed below."}
          </Callout>
        ) : (
          <Callout kind="warning" role="note" title="This is not a completed survey.">
            {summary.how_it_ended?.label}. The counts below show what was covered and what was not.
          </Callout>
        )}
        <dl
          className="m-0 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4"
          aria-label="Four separate results"
          data-testid="summary-results"
        >
          <Result
            label="The test"
            value={result.test_ran ? "Ran as expected" : "Stopped by a technical problem"}
            note="Whether the test itself worked"
            tone={result.test_ran ? "success" : "attention"}
          />
          <Result
            label="The conversation"
            value={!summary.ended ? "In progress" : completed ? "Completed" : "Not completed"}
            note={
              summary.ended && !completed
                ? summary.how_it_ended?.label.replace(/^Not completed: /, "")
                : undefined
            }
            tone={!summary.ended ? "neutral" : completed ? "success" : "attention"}
          />
          <Result
            label="Customer verification"
            value={verification.label}
            note={tries}
            tone={
              result.verification === "PASSED"
                ? "success"
                : result.verification === "FAILED"
                  ? "attention"
                  : "neutral"
            }
          />
          <Result
            label="Compliance evaluation"
            value="Not carried out in a test"
            note="A completed conversation is never a pass"
            tone="neutral"
          />
        </dl>
        <DetailList>
          <DetailItem label="Survey and version tested">
            {survey.title} · Version {survey.version_no} · {survey.status_label}
            {survey.test_only ? " · Test only" : ""}
            {availability && (
              <span className="mt-1 block">
                <StatusPill tone={availability.tone} className="whitespace-normal">
                  {availability.label}
                </StatusPill>
              </span>
            )}
          </DetailItem>
          <DetailItem label="Synthetic customer">{summary.customer.label}</DetailItem>
          <DetailItem label="Recording and transcript">
            {summary.evidence.questions_requiring_evidence > 0
              ? `Not available in a test conversation (${plural(
                  summary.evidence.questions_requiring_evidence,
                  "question asks",
                  "questions ask",
                )} for evidence)`
              : "None exists in a test conversation"}
          </DetailItem>
        </DetailList>
        {summary.requests.length > 0 && (
          <Callout kind="info" role="note" title="What the customer asked for.">
            {summary.requests.join(". ")}.
          </Callout>
        )}
        <StatGrid label="Counts for this conversation">
          <Stat
            label="Questions asked"
            value={counts.asked}
            note={`of ${counts.questions_in_survey} in the survey`}
            href="#sm-responses"
          />
          <Stat label="Answered" value={counts.answered} tone="success" />
          {counts.declined > 0 && <Stat label="Declined" value={counts.declined} />}
          {counts.unclear > 0 && (
            <Stat label="Answer stayed unclear" value={counts.unclear} tone="attention" />
          )}
          <Stat
            label="Answers changed by the customer"
            value={counts.changed}
            href={counts.changed > 0 ? "#sm-responses" : undefined}
          />
          <Stat
            label="Mandatory without an answer"
            value={counts.mandatory_outstanding}
            tone={counts.mandatory_outstanding > 0 ? "attention" : "neutral"}
            href={counts.mandatory_outstanding > 0 ? "#sm-outstanding-card" : undefined}
          />
          <Stat
            label="Mandatory declined"
            value={counts.mandatory_declined}
            tone={counts.mandatory_declined > 0 ? "attention" : "neutral"}
            href={counts.mandatory_declined > 0 ? "#sm-declined-card" : undefined}
          />
          <Stat
            label="Not needed for this customer"
            value={counts.not_applicable}
            href={counts.not_applicable > 0 ? "#sm-not-needed-card" : undefined}
          />
          <Stat
            label="Could not be determined"
            value={
              unresolved === 0
                ? 0
                : [
                    counts.unresolved_sections > 0 &&
                      plural(counts.unresolved_sections, "section", "sections"),
                    counts.unresolved_questions > 0 &&
                      plural(counts.unresolved_questions, "question", "questions"),
                  ]
                    .filter(Boolean)
                    .join(" + ")
            }
            note={
              counts.unresolved_questions_in_those_sections > 0
                ? `${plural(counts.unresolved_questions_in_those_sections, "question", "questions")} inside, not counted again`
                : undefined
            }
            tone={unresolved > 0 ? "attention" : "neutral"}
            href={unresolved > 0 ? "#sm-undecided-card" : undefined}
          />
          <Stat
            label={summary.ended ? "Not reached" : "Not asked yet"}
            value={counts.not_reached}
            href={counts.not_reached > 0 ? "#sm-not-reached-card" : undefined}
          />
        </StatGrid>
        <div className="flex flex-wrap items-center gap-2">
          <TestAgain testId={testId} versionId={survey.survey_version_id} primary />
          <Link
            href={`/playground?version=${survey.survey_version_id}`}
            className={buttonVariants({ variant: "secondary" })}
          >
            Start a new test
          </Link>
          {canOpenStudio && (
            <Link
              href={`/studio/surveys/${survey.survey_id}?version=${survey.survey_version_id}`}
              className={buttonVariants({ variant: "ghost" })}
            >
              Return to Survey Studio
            </Link>
          )}
        </div>
      </Card>
      {(summary.mandatory_outstanding.length > 0 ||
        summary.mandatory_declined.length > 0 ||
        undecided.length > 0 ||
        summary.not_needed.length > 0 ||
        summary.not_reached.length > 0) && (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
          {summary.mandatory_outstanding.length > 0 && (
            <Rows
              id="sm-outstanding"
              title="Mandatory questions without an answer"
              count={String(counts.mandatory_outstanding)}
              lead="Mandatory questions that were not covered and were not ruled out for this customer. While one remains, the conversation cannot count as completed."
              rows={summary.mandatory_outstanding}
            />
          )}
          {summary.mandatory_declined.length > 0 && (
            <Rows
              id="sm-declined"
              title="Mandatory questions the customer declined"
              count={String(counts.mandatory_declined)}
              lead="The customer was asked and chose not to answer. The survey allows the conversation to continue."
              rows={summary.mandatory_declined}
            />
          )}
          {undecided.length > 0 && (
            <Rows
              id="sm-undecided"
              title="Could not be determined"
              count={[
                counts.unresolved_sections > 0 &&
                  plural(counts.unresolved_sections, "section", "sections"),
                counts.unresolved_questions > 0 &&
                  plural(counts.unresolved_questions, "question", "questions"),
              ]
                .filter(Boolean)
                .join(", ")}
              lead="The platform could not tell whether these apply to this customer, so they were neither asked nor set aside as not needed."
              rows={undecided}
            />
          )}
          {summary.not_needed.length > 0 && (
            <Rows
              id="sm-not-needed"
              title="Not needed for this customer"
              count={String(counts.not_applicable)}
              lead="The platform decided these do not apply, from the customer’s details or an earlier answer."
              rows={summary.not_needed}
            />
          )}
          {summary.not_reached.length > 0 && (
            <Rows
              id="sm-not-reached"
              title={summary.ended ? "Not reached" : "Not asked yet"}
              count={String(counts.not_reached)}
              lead={
                summary.ended
                  ? "The conversation ended before these were reached. Nothing is assumed about whether they would have applied."
                  : "The conversation has not come to these yet."
              }
              rows={summary.not_reached}
            />
          )}
        </div>
      )}
      <Card className="flex min-w-0 flex-col gap-3 p-5" aria-labelledby="sm-sections">
        <SectionLabel id="sm-sections">Section by section</SectionLabel>
        <ul className="m-0 grid list-none grid-cols-1 gap-x-6 gap-y-2 p-0 md:grid-cols-2">
          {summary.sections.map((s, i) => (
            <li key={i} className="flex min-w-0 flex-col border-b border-line-soft pb-2">
              <span className="break-words text-body-sm font-medium text-ink">{s.title}</span>
              <span className="text-small text-ink-secondary">
                {s.verification === "FAILED" ? "Finished" : PROGRESS_WORDS[s.status]}
                {s.detail ? ` · ${s.detail}` : ""}
              </span>
            </li>
          ))}
        </ul>
      </Card>
      <div id="sm-responses" className="scroll-mt-4">
        {/* From medium width: a table. Below it: the same rows stacked, so nothing scrolls
            sideways on a phone. */}
        <div className="hidden md:block">
          <TableCard label="Questions asked and the customer’s responses">
            <Table>
              <caption className="sr-only">Questions asked and the customer’s responses</caption>
              <thead>
                <tr>
                  <Th>Question</Th>
                  <Th>Response</Th>
                  <Th>Status</Th>
                </tr>
              </thead>
              <tbody>
                {summary.questions_asked.length === 0 && (
                  <Tr>
                    <Td colSpan={3} className="text-ink-secondary">
                      {summary.ended
                        ? "No question was asked before the conversation ended."
                        : "No question has been asked yet."}
                    </Td>
                  </Tr>
                )}
                {summary.questions_asked.map((q, i) => (
                  <Tr key={i}>
                    <Td>
                      <span className="flex flex-wrap items-center gap-1.5 font-medium">
                        {q.question}
                        {q.mandatory && <Tag>Mandatory</Tag>}
                      </span>
                      <span className="block text-small text-ink-muted">{q.section}</span>
                    </Td>
                    <Td className="break-words">
                      <Response q={q} />
                    </Td>
                    <Td>{q.status_label}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TableCard>
        </div>
        <Card className="flex flex-col gap-0 p-0 md:hidden" aria-labelledby="sm-responses-small">
          <SectionLabel id="sm-responses-small" className="px-4 pb-2 pt-4">
            Questions asked and the customer’s responses
          </SectionLabel>
          {summary.questions_asked.length === 0 ? (
            <p className="m-0 px-4 pb-4 text-body-sm text-ink-secondary">
              {summary.ended
                ? "No question was asked before the conversation ended."
                : "No question has been asked yet."}
            </p>
          ) : (
            <ul className="m-0 flex list-none flex-col p-0">
              {summary.questions_asked.map((q, i) => (
                <li
                  key={i}
                  className="flex flex-col gap-1 border-t border-line-soft px-4 py-3 text-body-sm"
                >
                  <span className="flex flex-wrap items-center gap-1.5 font-medium">
                    {q.question}
                    {q.mandatory && <Tag>Mandatory</Tag>}
                  </span>
                  <span className="text-small text-ink-muted">{q.section}</span>
                  <span className="break-words">
                    <span className="text-small text-ink-secondary">Response: </span>
                    <Response q={q} />
                  </span>
                  <span className="text-small text-ink-secondary">Status: {q.status_label}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

/** A response, and when the customer changed it, that it was changed and what it was before. */
function Response({ q }: { q: Summary["questions_asked"][number] }) {
  return (
    <>
      {q.answer_label ?? "—"}
      {q.changed_label && (
        <span className="mt-0.5 block text-small text-ink-secondary">
          <Tag>Changed</Tag>{" "}
          {q.earlier_answer_labels && q.earlier_answer_labels.length > 0
            ? `Earlier ${q.earlier_answer_labels.length === 1 ? "answer" : "answers"}: ${q.earlier_answer_labels.join(", then ")}. Both are kept on record.`
            : q.changed_label}
        </span>
      )}
    </>
  );
}
