"use client";

import { ChevronDown, CornerDownLeft, Undo2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";

/** What fits the question, as the service describes it. Nothing here knows any survey. */
export type AnswerControl = {
  kind: "YES_NO" | "CHOICE" | "MULTI_CHOICE" | "NUMBER" | "TEXT";
  choices?: { value: string; label: string }[];
  minimum?: number | null;
  maximum?: number | null;
  whole_number?: boolean;
  max_length?: number | null;
};
export type ReplyOptions = AnswerControl & {
  can_decline: boolean;
  checked_privately: boolean;
  other_replies: string[];
};
export type EarlierAnswer = {
  ref: string;
  question: string;
  answer_label: string;
  control: AnswerControl;
};
export type AnswerValue = boolean | number | string | string[];
export type Reply =
  | { kind: "ANSWER"; value: AnswerValue }
  | { kind: "DECLINE" }
  | { kind: "UNCLEAR" }
  | { kind: "EVENT"; event: string; preferred_time_text?: string }
  | { kind: "CORRECTION"; ref: string; value: AnswerValue }
  /** A verification question in a test: the answer on file (true) or a different one. */
  | { kind: "ON_FILE"; value: boolean };

// Less common things a customer does, in the order a tester looks for them. A reply the
// service offers that is not named here is not shown: no code is ever displayed.
const OTHER: [string, string][] = [
  ["NOT_AVAILABLE", "It is not a good time"],
  ["CALLBACK_REQUEST", "Asks to be called back"],
  ["REFUSAL", "Does not want to continue"],
  ["OPT_OUT", "Asks not to be called again"],
  ["HUMAN_HANDOFF", "Asks for a person"],
  ["WRONG_NUMBER", "Wrong number"],
  ["UNSUPPORTED_LANGUAGE", "Speaks a language that is not supported"],
  ["SILENCE", "Says nothing"],
  ["TIME_LIMIT", "The conversation reaches its time limit"],
  ["DISCONNECT", "The conversation is cut off"],
];

/** The control that fits one question: buttons for a choice, a box for a number or words. */
function Answer({
  control,
  idPrefix,
  busy,
  privately = false,
  onAnswer,
}: {
  control: AnswerControl;
  idPrefix: string;
  busy: boolean;
  privately?: boolean;
  onAnswer: (value: AnswerValue) => void;
}) {
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const choices = control.choices ?? [];
  if (control.kind === "YES_NO")
    return (
      <div className="flex flex-wrap gap-2" role="group" aria-label="Answer">
        <Button type="button" variant="secondary" disabled={busy} onClick={() => onAnswer(true)}>
          Yes
        </Button>
        <Button type="button" variant="secondary" disabled={busy} onClick={() => onAnswer(false)}>
          No
        </Button>
      </div>
    );
  if (control.kind === "CHOICE")
    return (
      <div className="flex flex-wrap gap-2" role="group" aria-label="Answer">
        {choices.map((c) => (
          <Button
            key={c.value}
            type="button"
            variant="secondary"
            className="h-auto min-h-9 whitespace-normal py-1.5 text-left"
            disabled={busy}
            onClick={() => onAnswer(c.value)}
          >
            {c.label}
          </Button>
        ))}
      </div>
    );
  function send(ev: FormEvent) {
    ev.preventDefault();
    if (control.kind === "MULTI_CHOICE") {
      if (picked.length === 0) return setProblem("Choose at least one answer.");
      return onAnswer(picked);
    }
    const value = text.trim();
    if (value === "") return setProblem("Type an answer first.");
    if (control.kind === "NUMBER") {
      const n = Number(value);
      const whole = control.whole_number !== false;
      if (!Number.isFinite(n) || (whole && !Number.isInteger(n)))
        return setProblem(whole ? "Enter a whole number." : "Enter a number.");
      return onAnswer(n);
    }
    onAnswer(value);
  }
  const range =
    control.minimum != null && control.maximum != null
      ? `A number from ${control.minimum} to ${control.maximum}`
      : "A number";
  // A short whole-number scale (0 to 10, 1 to 5) is answered with one click. The box below
  // stays, so an exact number can always be typed and the service still checks the range.
  const scale =
    control.kind === "NUMBER" &&
    !privately &&
    control.whole_number !== false &&
    Number.isInteger(control.minimum) &&
    Number.isInteger(control.maximum) &&
    control.maximum! - control.minimum! >= 1 &&
    control.maximum! - control.minimum! <= 10
      ? Array.from(
          { length: control.maximum! - control.minimum! + 1 },
          (_, i) => control.minimum! + i,
        )
      : [];
  return (
    <form onSubmit={send} noValidate className="flex flex-col gap-2">
      {scale.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={`${range}: choose one`}>
          {scale.map((n) => (
            <Button
              key={n}
              type="button"
              variant="secondary"
              className="min-w-10 px-2"
              disabled={busy}
              onClick={() => onAnswer(n)}
            >
              {n}
            </Button>
          ))}
        </div>
      )}
      {control.kind === "MULTI_CHOICE" ? (
        <fieldset className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
          <legend className="p-0 pb-1 text-small font-medium text-ink-2">
            Choose every answer that applies
          </legend>
          {choices.map((c) => (
            <label key={c.value} className="flex items-center gap-2 text-body-sm">
              <input
                type="checkbox"
                className="check"
                checked={picked.includes(c.value)}
                disabled={busy}
                onChange={(e) => {
                  setProblem(null);
                  setPicked(
                    e.target.checked ? [...picked, c.value] : picked.filter((v) => v !== c.value),
                  );
                }}
              />
              {c.label}
            </label>
          ))}
        </fieldset>
      ) : (
        <Field
          id={`${idPrefix}-answer`}
          label={
            control.kind === "NUMBER"
              ? scale.length > 0
                ? `Or type the number (${control.minimum} to ${control.maximum})`
                : range
              : privately
                ? "The customer’s answer"
                : "Answer"
          }
          hint={
            privately
              ? "Checked privately. What you type is compared by the platform and is not shown again."
              : control.kind === "TEXT"
                ? "In the customer’s own words. Press Enter to send."
                : control.whole_number !== false
                  ? "A whole number. Press Enter to send."
                  : "Press Enter to send."
          }
          error={problem ?? undefined}
        >
          <input
            id={`${idPrefix}-answer`}
            className="control sm:max-w-md"
            type="text"
            inputMode={control.kind === "NUMBER" ? "decimal" : undefined}
            autoComplete="off"
            maxLength={control.kind === "TEXT" ? (control.max_length ?? 4000) : 12}
            aria-invalid={problem ? true : undefined}
            aria-describedby={problem ? `${idPrefix}-answer-error` : undefined}
            disabled={busy}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setProblem(null);
            }}
          />
        </Field>
      )}
      {control.kind === "MULTI_CHOICE" && problem && (
        <span role="alert" className="field-error">
          {problem}
        </span>
      )}
      <div>
        <Button type="submit" disabled={busy}>
          <CornerDownLeft aria-hidden="true" />
          Send
        </Button>
      </div>
    </form>
  );
}

/**
 * The reply area of a conversation (design-system §4.3 `ui/reply-bar`): the question that is
 * waiting, the one control that fits it, and the less common replies kept out of the way under
 * "Something else happened". A tester can also change an earlier answer from here. It only
 * reports what the tester chose; the service decides what the reply means.
 */
export function ReplyBar(props: ReplyBarProps) {
  // A new turn starts from empty controls: the whole area is remounted for it.
  return <ReplyArea key={props.turnKey} {...props} />;
}

type ReplyBarProps = {
  /** Changes on every turn, so the controls start empty and focus returns to them. */
  turnKey: string;
  /** The question's own title, and the words the assistant used to ask it. */
  title: string;
  question: string;
  mandatory: boolean;
  options: ReplyOptions;
  answered: EarlierAnswer[];
  busy: boolean;
  onReply: (reply: Reply) => void;
};

function ReplyArea({
  turnKey,
  title,
  question,
  mandatory,
  options,
  answered,
  busy,
  onReply,
}: ReplyBarProps) {
  const area = useRef<HTMLDivElement>(null);
  const [changing, setChanging] = useState(false);
  const [ref, setRef] = useState("");
  const [callback, setCallback] = useState(false);
  const [when, setWhen] = useState("");
  const [typing, setTyping] = useState(false);
  // After every turn the keyboard is back on the reply control (AC-F006-067).
  useEffect(() => {
    // The answer control itself, not the secondary actions around it: a box to type in when
    // there is one (a number can be typed at once even when a scale is offered), otherwise the
    // first answer button.
    const root = area.current;
    const first = (selector: string) => root?.querySelector<HTMLElement>(selector);
    (
      first("form input:not([disabled])") ??
      first('[role="group"][aria-label="Answer"] button:not([disabled])') ??
      first("form button:not([disabled])") ??
      first("input:not([disabled]), button:not([disabled])")
    )?.focus();
  }, [turnKey]);
  const earlier = answered.find((a) => a.ref === ref) ?? answered[0];
  const others = OTHER.filter(([code]) => options.other_replies.includes(code));

  if (changing && earlier)
    return (
      <div ref={area} className="flex flex-col gap-3">
        <p className="m-0 text-body-sm text-ink-secondary">
          The customer changes an earlier answer. The first answer is kept on record, and the
          questions asked next may change.
        </p>
        <Field id="reply-earlier" label="Which answer changes">
          <select
            id="reply-earlier"
            className="control sm:max-w-xl"
            value={earlier.ref}
            disabled={busy}
            onChange={(e) => setRef(e.target.value)}
          >
            {answered.map((a) => (
              <option key={a.ref} value={a.ref}>
                {a.question} (now: {a.answer_label})
              </option>
            ))}
          </select>
        </Field>
        <Answer
          key={earlier.ref}
          control={earlier.control}
          idPrefix="reply-change"
          busy={busy}
          onAnswer={(value) => onReply({ kind: "CORRECTION", ref: earlier.ref, value })}
        />
        <div>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => setChanging(false)}>
            <Undo2 aria-hidden="true" />
            Back to the current question
          </Button>
        </div>
      </div>
    );

  if (callback)
    return (
      <form
        ref={area as never}
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          onReply({
            kind: "EVENT",
            event: "CALLBACK_REQUEST",
            ...(when.trim() ? { preferred_time_text: when.trim() } : {}),
          });
        }}
      >
        <Field
          id="reply-callback"
          label="When the customer would like to be called (optional)"
          hint="Recorded as the customer’s words. Nothing is booked or promised."
        >
          <input
            id="reply-callback"
            className="control sm:max-w-md"
            maxLength={200}
            autoComplete="off"
            disabled={busy}
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            Record the request
          </Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={() => setCallback(false)}>
            <Undo2 aria-hidden="true" />
            Back to the current question
          </Button>
        </div>
      </form>
    );

  return (
    <div ref={area} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <p className="m-0 flex min-w-0 flex-col gap-0.5">
          <span className="text-small text-ink-muted">
            {title} · {mandatory ? "Mandatory" : "Optional"}
          </span>
          <span className="break-words text-body font-semibold text-ink">{question}</span>
        </p>
        {answered.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => {
              setRef(answered[answered.length - 1]!.ref);
              setChanging(true);
            }}
          >
            <Undo2 aria-hidden="true" />
            Change an earlier answer
          </Button>
        )}
      </div>
      {options.checked_privately && !typing ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Answer">
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => onReply({ kind: "ON_FILE", value: true })}
            >
              Simulate a correct answer
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={() => onReply({ kind: "ON_FILE", value: false })}
            >
              Simulate an incorrect answer
            </Button>
            <Button type="button" variant="ghost" disabled={busy} onClick={() => setTyping(true)}>
              Enter an answer manually
            </Button>
          </div>
          <p className="m-0 text-caption text-ink-muted">
            Shortcuts for a test. The platform still compares the answer with the customer’s record
            and decides the result; the answer on file is never shown.
          </p>
        </div>
      ) : (
        <Answer
          key={turnKey}
          control={options}
          idPrefix="reply"
          busy={busy}
          privately={options.checked_privately}
          onAnswer={(value) => onReply({ kind: "ANSWER", value })}
        />
      )}
      <div
        role="group"
        aria-label="Other replies"
        className="flex flex-wrap items-center gap-x-1 gap-y-1 border-t border-line-soft pt-2"
      >
        <span className="pr-1 text-small text-ink-muted">Or the customer:</span>
        {options.can_decline && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => onReply({ kind: "DECLINE" })}
          >
            Declines to answer
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => onReply({ kind: "UNCLEAR" })}
        >
          Answer is unclear
        </Button>
        {others.length > 0 && (
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button type="button" variant="ghost" size="sm" disabled={busy}>
                Something else happened
                <ChevronDown aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top">
              {others.map(([code, label]) => (
                <DropdownMenuItem
                  key={code}
                  onSelect={() =>
                    code === "CALLBACK_REQUEST"
                      ? setCallback(true)
                      : onReply({ kind: "EVENT", event: code })
                  }
                >
                  {label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </div>
  );
}
