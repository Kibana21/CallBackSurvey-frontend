"use client";

import {
  Check,
  ChevronRight,
  CircleAlert,
  CircleDashed,
  CircleDot,
  CircleSlash,
  HelpCircle,
  Minus,
  RotateCcw,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { bffPost, useCsrf } from "@/components/csrf";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, SectionLabel } from "@/components/ui/card";
import { ConversationTurns, type ConversationEntry } from "@/components/ui/conversation-turns";
import { Callout } from "@/components/ui/feedback";
import {
  ReplyBar,
  type EarlierAnswer,
  type Reply,
  type ReplyOptions,
} from "@/components/ui/reply-bar";
import { StatusPill } from "@/components/ui/status";
import { cn } from "@/lib/cn";
import {
  CONNECTION_LOST,
  endingStatus,
  PROGRESS_WORDS,
  testProblem,
  type PartProgress,
  type Turn,
} from "@/lib/playground";

const ICONS = {
  DONE: Check,
  CURRENT: CircleDot,
  UPCOMING: CircleDashed,
  NOT_NEEDED: Minus,
  COULD_NOT_BE_DECIDED: HelpCircle,
  NOT_REACHED: CircleDashed,
  ENDED_HERE: CircleSlash,
} as const;

/** Start again with the same synthetic customer: the service copies it; nothing is re-entered. */
export function TestAgain({
  testId,
  versionId,
  primary = false,
}: {
  testId: string;
  versionId: string;
  primary?: boolean;
}) {
  const csrf = useCsrf();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef<string | null>(null);
  async function again() {
    setBusy(true);
    setError(null);
    requestId.current ??= crypto.randomUUID();
    const { status, data } = await bffPost("/bff/conversation-tests", csrf, {
      survey_version_id: versionId,
      client_request_id: requestId.current,
      customer: { same_as_test_id: testId },
    }).catch(() => ({ status: 0, data: {} as Record<string, unknown> }));
    if ((status === 201 || status === 200) && typeof data.test_id === "string") {
      router.push(`/playground/tests/${data.test_id}`);
      return;
    }
    if (status === 0) {
      // The request id is kept, so trying again can never start a second test.
      setBusy(false);
      setError(
        "The connection dropped, so we could not confirm whether the test started. Try again: the same test is never started twice.",
      );
      return;
    }
    requestId.current = null;
    setBusy(false);
    setError(testProblem(data.code as string | undefined));
  }
  return (
    <>
      <Button
        type="button"
        variant={primary ? "primary" : "secondary"}
        // Wraps on a narrow screen instead of running past the edge of its card.
        className="h-auto min-h-9 max-w-full whitespace-normal py-1.5 text-left"
        onClick={again}
        disabled={busy}
      >
        <RotateCcw aria-hidden="true" />
        {busy ? "Starting…" : "Test again with the same customer"}
      </Button>
      {error && (
        <span role="alert" className="field-error">
          {error}
        </span>
      )}
    </>
  );
}

/**
 * Fit a panel to the height that is left in the window below wherever it starts, whatever is
 * above it (a notice about a held version, a wrapped header, an error). Nothing is assumed
 * about the page: the panel's own position is measured, and measured again when the window or
 * anything above it changes size. On a screen too short to fit it below the header, the panel
 * takes the window's height instead and the page scrolls to it.
 */
function useFillHeight<T extends HTMLElement>(minimum: number) {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;
    const fit = () => {
      if (el.offsetParent === null) return; // not laid out yet: measured when it is
      const top = el.getBoundingClientRect().top + window.scrollY;
      const gap = 12;
      const below = window.innerHeight - top - gap;
      const tallest = Math.max(minimum, window.innerHeight - 2 * gap);
      const height = `${Math.round(below >= minimum ? below : tallest)}px`;
      if (el.style.height !== height) el.style.height = height;
    };
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    };
    fit();
    later();
    // Whatever can move the panel is watched: the panel itself (it is measured again once it
    // is laid out), everything before it at every level up to the page (a header that wraps,
    // a notice that appears), elements added to or removed from the page, and the window.
    const sizes = new ResizeObserver(later);
    const watch = () => {
      sizes.disconnect();
      sizes.observe(el);
      for (let node: Element | null = el; node && node !== document.body; node = node.parentElement)
        for (
          let before = node.previousElementSibling;
          before;
          before = before.previousElementSibling
        )
          sizes.observe(before);
      later();
    };
    watch();
    const page = el.closest("main") ?? document.body;
    const changes = new MutationObserver(watch);
    changes.observe(page, { childList: true, subtree: true });
    window.addEventListener("resize", fit);
    return () => {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      changes.disconnect();
      window.removeEventListener("resize", fit);
    };
  }, [minimum]);
  return ref;
}

type Problem = { text: string; retry?: Reply; refresh?: boolean };

/**
 * A test conversation: the tester plays the customer. Everything shown (what was said, the
 * question that is waiting, the control that fits it, progress, how it ended) is what the
 * service returned for this test; after a reload it is read again and nothing is lost. The
 * conversation scrolls inside its own panel and the reply controls stay in reach below it.
 */
export function Conversation({ initial }: { initial: Turn }) {
  const csrf = useCsrf();
  const router = useRouter();
  const [turn, setTurn] = useState<Turn>(initial);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [showProgress, setShowProgress] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  // Set at once, before the screen is drawn again: two clicks in one instant send one reply.
  const sending = useRef(false);
  const panel = useFillHeight<HTMLDivElement>(352);
  const base = `/bff/conversation-tests/${turn.test_id}`;
  const ended = turn.progress.status === "ENDED";
  const entries = turn.transcript as ConversationEntry[];

  // The newest turn is always in view; earlier ones are a scroll away inside the panel.
  // The reply area below changes height with the question, so the panel is pinned again
  // whenever its own size changes, not only when a turn arrives.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const pin = () => {
      el.scrollTop = el.scrollHeight;
    };
    pin();
    const frame = requestAnimationFrame(pin);
    const observer = new ResizeObserver(pin);
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [turn.turn_token, entries.length]);

  function take(next: Turn) {
    setTurn(next);
    // The page header and the other tabs read the same test from the service.
    if (next.progress.status === "ENDED") router.refresh();
  }

  async function send(reply: Reply) {
    if (sending.current) return; // a second click while a reply is on its way is ignored
    sending.current = true;
    setBusy(true);
    setProblem(null);
    // The same turn and the same reply always make the same request, so sending it again
    // after a lost connection can never record the answer twice.
    const { status, data } = await bffPost(`${base}/turns`, csrf, {
      turn_token: turn.turn_token,
      reply,
    }).catch(() => ({ status: 0, data: {} as Record<string, unknown> }));
    sending.current = false;
    setBusy(false);
    if (status === 200) return take(data as unknown as Turn);
    if (status === 409 && data.current) {
      // Answered elsewhere already (another tab): show where the conversation is now.
      take(data.current as Turn);
      return setProblem({ text: testProblem("STALE_TURN") });
    }
    if (status === 409 && data.code === "TEST_ENDED") {
      router.refresh();
      return setProblem({ text: testProblem("TEST_ENDED") });
    }
    // The connection dropped: whether the reply arrived is not known, and is never guessed.
    if (status === 0) return setProblem({ text: CONNECTION_LOST, retry: reply, refresh: true });
    if (status === 401 || status === 403)
      return setProblem({ text: testProblem(data.code as string | undefined) });
    setProblem({
      text: testProblem(data.code as string | undefined),
      retry: status >= 500 || status === 429 ? reply : undefined,
      refresh: status >= 500,
    });
  }

  async function end() {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setProblem(null);
    const { status, data } = await bffPost(`${base}/end`, csrf, {}).catch(() => ({
      status: 0,
      data: {} as Record<string, unknown>,
    }));
    sending.current = false;
    setBusy(false);
    if (status === 200) return take(data as unknown as Turn);
    setProblem(
      status === 0
        ? {
            text: "The connection dropped, so we could not confirm whether the test was ended. Choose “End test” again: ending a test twice changes nothing.",
            refresh: true,
          }
        : { text: testProblem(data.code as string) },
    );
  }

  const question = turn.current_question;
  const spoken = [...entries].reverse().find((e) => e.who === "ASSISTANT")?.text;
  const status = endingStatus(turn.how_it_ended);
  const last = turn.last_reply;
  const steps = turn.progress.steps;
  const now = steps.find((s) => s.status === "CURRENT");
  // Counts the service gives for each part; added up, never worked out here.
  const mandatoryOpen = steps.reduce((n, s) => n + (s.questions?.mandatory_to_answer ?? 0), 0);
  const done = steps.filter((s) => s.status === "DONE").length;
  return (
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] xl:items-stretch">
      <Card
        ref={panel}
        className="flex h-[70dvh] min-h-[22rem] min-w-0 flex-col overflow-hidden max-xl:order-2"
        aria-labelledby="cv-title"
        data-testid="conversation-panel"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft px-5 py-2.5 max-sm:px-3">
          <SectionLabel id="cv-title">The conversation</SectionLabel>
          <span className="flex flex-wrap items-center gap-2">
            <StatusPill tone={ended ? status.tone : "ready"} className="whitespace-normal">
              {ended ? status.label : "Waiting for the customer’s reply"}
            </StatusPill>
            {!ended && (
              <Button type="button" variant="ghost" size="sm" onClick={end} disabled={busy}>
                End test
              </Button>
            )}
          </span>
        </div>
        <div
          ref={scroller}
          role="region"
          aria-label="What has been said so far"
          tabIndex={0}
          data-testid="conversation-history"
          data-turns={entries.length}
          className="min-h-12 flex-[1_1_0%] overflow-y-auto bg-surface-muted px-5 py-4 max-sm:px-3"
        >
          <ConversationTurns entries={entries} highlightLast={!ended} />
        </div>
        {/* The reply area takes the height its controls need, and never more than is left once
            the conversation has its minimum: if that is ever not enough it scrolls inside itself.
            It cannot be pushed out of the panel and cut off, whatever notice is showing. */}
        <div
          data-testid="reply-area"
          data-question={ended ? "" : (question?.title ?? "")}
          data-turn={turn.turn_token}
          className="flex min-h-0 flex-[0_1_auto] flex-col gap-2.5 overflow-y-auto border-t border-line-strong bg-surface px-5 py-2.5 max-sm:px-3"
        >
          <p role="status" className="sr-only">
            {busy ? "Sending the reply" : last?.accepted ? (last.label ?? "") : ""}
          </p>
          {problem && (
            <Callout kind="error" role="alert">
              {/* Beside the words from small widths up, so the notice stays short and the reply
                  controls below it stay on the screen. */}
              <span className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
                <span className="min-w-0 flex-1">{problem.text}</span>
                {(problem.retry || problem.refresh) && (
                  <span className="flex shrink-0 flex-wrap gap-2 sm:flex-col sm:items-stretch sm:gap-1">
                    {problem.retry && (
                      <button
                        type="button"
                        className={buttonVariants({ variant: "secondary", size: "sm" })}
                        onClick={() => send(problem.retry!)}
                        disabled={busy}
                      >
                        {busy ? "Sending…" : "Try again"}
                      </button>
                    )}
                    {problem.refresh && (
                      <button
                        type="button"
                        className={buttonVariants({ variant: "ghost", size: "sm" })}
                        onClick={() => {
                          setProblem(null);
                          router.refresh();
                        }}
                        disabled={busy}
                      >
                        Check where the conversation is
                      </button>
                    )}
                  </span>
                )}
              </span>
            </Callout>
          )}
          {!problem && last && !last.accepted && (
            <Callout kind="warning">{last.reason ?? "That reply could not be used."}</Callout>
          )}
          {!ended && question && turn.reply_options ? (
            <>
              <SectionLabel as="h3" className={problem ? "sr-only" : undefined}>
                Current question · reply as the customer
              </SectionLabel>
              <ReplyBar
                turnKey={turn.turn_token}
                title={question.title}
                question={spoken ?? question.title}
                mandatory={question.mandatory}
                options={turn.reply_options as ReplyOptions}
                answered={turn.answered as EarlierAnswer[]}
                busy={busy}
                onReply={send}
              />
            </>
          ) : (
            <div className="flex flex-col gap-3">
              <p className="m-0 text-body font-semibold text-ink">
                {status.label}
                <span className="block text-body-sm font-normal text-ink-secondary">
                  {turn.how_it_ended?.completed
                    ? "The test conversation reached its end. Whether the answers are satisfactory is decided later, by evaluation and review."
                    : "This is not a completed survey. The summary shows what was and was not covered."}
                </span>
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/playground/tests/${turn.test_id}?tab=summary`}
                  className={buttonVariants({ variant: "primary" })}
                >
                  See the summary
                </Link>
                <TestAgain testId={turn.test_id} versionId={turn.survey.survey_version_id} />
                <Link
                  href={`/playground?version=${turn.survey.survey_version_id}`}
                  className={buttonVariants({ variant: "ghost" })}
                >
                  Start a new test
                </Link>
              </div>
            </div>
          )}
        </div>
      </Card>
      <Card
        className="flex min-w-0 flex-col p-0 max-xl:order-1 xl:h-0 xl:min-h-full xl:overflow-y-auto"
        aria-labelledby="cv-progress"
        data-testid="progress-panel"
        // Scrolls inside itself on a long survey, so it can be reached and scrolled by keyboard.
        tabIndex={0}
      >
        <h2 className="m-0">
          {/* Below the wide layout the list folds to this one line, so the question and the
              reply controls come first on a small screen. */}
          <button
            type="button"
            aria-expanded={showProgress}
            aria-controls="cv-steps"
            onClick={() => setShowProgress((v) => !v)}
            className={cn(
              buttonVariants({ variant: "ghost" }),
              "h-auto w-full justify-start gap-2 whitespace-normal rounded-card px-5 py-3 text-left max-sm:px-3 xl:hidden",
            )}
          >
            <ChevronRight
              aria-hidden="true"
              className={cn("size-4 shrink-0 transition-transform", showProgress && "rotate-90")}
            />
            <span className="flex min-w-0 flex-col">
              <SectionLabel as="span">Progress</SectionLabel>
              <span className="truncate text-body-sm font-medium text-ink">
                {ended ? status.label : now ? `Now: ${now.title}` : "In progress"}
              </span>
            </span>
          </button>
          <SectionLabel id="cv-progress" as="span" className="hidden px-5 pt-5 xl:block">
            Progress
          </SectionLabel>
        </h2>
        <div
          id="cv-steps"
          className={cn(
            "flex-col gap-3 px-5 pb-5 max-sm:px-3 xl:flex",
            showProgress ? "flex" : "hidden",
          )}
        >
          <p className="m-0 pt-2 text-small text-ink-secondary" data-testid="progress-summary">
            {ended
              ? `${done} of ${steps.length} parts of the conversation were finished.`
              : `${done} of ${steps.length} parts finished${now ? `. Now: ${now.title}` : ""}.`}{" "}
            {!ended &&
              (mandatoryOpen > 0
                ? `${mandatoryOpen} mandatory ${mandatoryOpen === 1 ? "question is" : "questions are"} not covered yet, as things stand. This can change with the customer’s answers.`
                : "No mandatory question is outstanding, as things stand.")}
          </p>
          <ol className="m-0 flex list-none flex-col gap-0 p-0">
            {steps.map((s, i) => (
              <ProgressStep key={`${i}-${s.title}`} step={s} />
            ))}
          </ol>
          <p className="m-0 text-small text-ink-muted">
            Simulated by fixed rules: no AI model is conducting this conversation, and nothing is
            spoken aloud. A typed reply must match an answer exactly, so the buttons are the
            reliable way to reply. Text in square brackets is placeholder wording that has not been
            approved.
          </p>
        </div>
      </Card>
    </div>
  );
}

function ProgressStep({ step: s }: { step: PartProgress }) {
  // A finished verification part is not a verified customer: the result decides the mark.
  const failed = s.verification === "FAILED";
  const Icon = failed ? CircleAlert : ICONS[s.status];
  return (
    <li
      aria-current={s.status === "CURRENT" ? "step" : undefined}
      data-status={s.status}
      className={cn(
        "flex items-start gap-2.5 border-b border-line-soft py-2.5 last:border-b-0",
        s.status === "CURRENT" && "-mx-2 rounded-control bg-brand-tint px-2",
      )}
    >
      <Icon
        aria-hidden="true"
        className={cn(
          "mt-0.5 size-4 shrink-0",
          failed
            ? "text-attention"
            : cn(
                s.status === "DONE" && "text-success",
                s.status === "CURRENT" && "text-brand",
                (s.status === "COULD_NOT_BE_DECIDED" || s.status === "ENDED_HERE") &&
                  "text-attention",
                (s.status === "UPCOMING" ||
                  s.status === "NOT_REACHED" ||
                  s.status === "NOT_NEEDED") &&
                  "text-ink-muted",
              ),
        )}
      />
      <span className="flex min-w-0 flex-col">
        <span
          className={cn(
            "break-words text-body-sm",
            s.status === "CURRENT" ? "font-semibold text-ink" : "font-medium text-ink-2",
          )}
        >
          {s.title}
        </span>
        <span className="text-small text-ink-secondary">
          {failed ? "Finished" : PROGRESS_WORDS[s.status]}
          {s.detail ? ` · ${s.detail}` : ""}
        </span>
      </span>
    </li>
  );
}
