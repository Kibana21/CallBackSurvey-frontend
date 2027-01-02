"use client";

import { ChevronRight, Lock } from "lucide-react";
import { useState } from "react";
import { SectionLabel } from "@/components/ui/card";
import { Tag } from "@/components/ui/status";
import { cn } from "@/lib/cn";

export type ConversationEntry = {
  who: "ASSISTANT" | "CUSTOMER" | "EVENT";
  text: string;
  /** The part of the conversation the entry belongs to, in the survey's own words. */
  group: string;
  exact?: boolean;
  question?: string;
  kind?: "ANSWER" | "DECLINE" | "UNCLEAR" | "EVENT" | "CORRECTION";
  checked_privately?: boolean;
  note?: string;
};

const SPEAKER = { ASSISTANT: "Assistant", CUSTOMER: "Customer", EVENT: "Platform" } as const;

function parts(entries: ConversationEntry[]) {
  const out: { title: string; entries: ConversationEntry[] }[] = [];
  for (const entry of entries) {
    const last = out[out.length - 1];
    if (last && last.title === entry.group) last.entries.push(entry);
    else out.push({ title: entry.group, entries: [entry] });
  }
  return out;
}

/**
 * The turns of a conversation (design-system §4.3 `ui/conversation-turns`), laid out as a
 * conversation: what the assistant says on the left, what the customer says on the right, and
 * what the platform checked or decided as a plain line between them. The speaker is always
 * named in words, so the sides and tints are never the only cue. Turns are grouped by the part
 * of the conversation; earlier parts fold to one line each and can be opened, so a long
 * conversation stays short on the screen, and the part in progress is open. The question that
 * is waiting for a reply is marked. It shows what it is given and decides nothing.
 */
export function ConversationTurns({
  entries,
  highlightLast = false,
}: {
  entries: ConversationEntry[];
  /** Mark the newest assistant turn as the question that is waiting for a reply. */
  highlightLast?: boolean;
}) {
  const groups = parts(entries);
  const [opened, setOpened] = useState<Record<number, boolean>>({});
  const lastAssistant = entries.map((e) => e.who).lastIndexOf("ASSISTANT");
  // Where each part starts in the whole conversation, so the newest assistant turn is found.
  const starts = groups.map((_, i) => groups.slice(0, i).reduce((n, g) => n + g.entries.length, 0));
  return (
    <div className="flex flex-col gap-2">
      {groups.map((group, index) => {
        const start = starts[index]!;
        const current = index === groups.length - 1;
        const open = current || opened[index] === true;
        const count = group.entries.length;
        return (
          <section
            key={`${index}-${group.title}`}
            aria-label={group.title}
            className={cn(
              "flex flex-col gap-2",
              !current && "rounded-inner border border-line-soft bg-surface-muted",
            )}
          >
            {current ? (
              <SectionLabel as="h3" className="pt-1">
                {group.title}
              </SectionLabel>
            ) : (
              <h3 className="m-0">
                <button
                  type="button"
                  aria-expanded={open}
                  onClick={() => setOpened((o) => ({ ...o, [index]: !open }))}
                  className="flex w-full items-center gap-2 rounded-inner border-0 bg-transparent px-3 py-2 text-left text-body-sm font-semibold text-ink hover:bg-neutral-soft"
                >
                  <ChevronRight
                    aria-hidden="true"
                    className={cn("size-4 shrink-0 transition-transform", open && "rotate-90")}
                  />
                  <span className="min-w-0 truncate">{group.title}</span>
                  <span className="shrink-0 font-normal text-ink-secondary">
                    · {count} {count === 1 ? "turn" : "turns"}
                  </span>
                </button>
              </h3>
            )}
            {open && (
              <ol className={cn("m-0 flex list-none flex-col gap-2 p-0", !current && "px-3 pb-3")}>
                {group.entries.map((entry, i) => {
                  const waiting = highlightLast && start + i === lastAssistant;
                  // Consecutive turns of one speaker read as one: the name is shown once.
                  const named = i === 0 || group.entries[i - 1]!.who !== entry.who;
                  if (entry.who === "EVENT")
                    return (
                      <li
                        key={i}
                        data-who="EVENT"
                        className="flex items-center gap-2 text-small text-ink-secondary"
                      >
                        <span aria-hidden="true" className="h-px flex-1 bg-line" />
                        <span className="min-w-0 break-words text-center">
                          <span className="font-semibold">{SPEAKER.EVENT}:</span> {entry.text}
                        </span>
                        <span aria-hidden="true" className="h-px flex-1 bg-line" />
                      </li>
                    );
                  const customer = entry.who === "CUSTOMER";
                  return (
                    <li
                      key={i}
                      data-who={entry.who}
                      className={cn(
                        "flex flex-col gap-0.5",
                        customer ? "items-end" : "items-start",
                      )}
                    >
                      <span
                        className={cn(
                          "text-label font-semibold uppercase tracking-chip text-ink-secondary",
                          !named && "sr-only",
                        )}
                      >
                        {SPEAKER[entry.who]}
                        {waiting && <span className="sr-only"> (waiting for a reply)</span>}
                      </span>
                      <span
                        className={cn(
                          "flex max-w-[85%] min-w-0 flex-col gap-1 rounded-card border px-3 py-2 text-body-sm max-sm:max-w-[92%]",
                          customer
                            ? "border-info-line bg-info-soft font-medium text-ink"
                            : waiting
                              ? "border-brand bg-brand-tint text-ink"
                              : "border-line bg-surface text-ink",
                        )}
                      >
                        <span className="flex min-w-0 flex-wrap items-center gap-2 break-words">
                          {entry.checked_privately ? (
                            <Tag>
                              <Lock aria-hidden="true" className="size-3 shrink-0" />
                              Checked privately
                            </Tag>
                          ) : entry.kind === "CORRECTION" ? (
                            <span>
                              Changed the answer to “{entry.question}” to: {entry.text}
                            </span>
                          ) : (
                            <span>{entry.text}</span>
                          )}
                        </span>
                        {entry.exact && (
                          <span>
                            <Tag>Exact wording required</Tag>
                          </span>
                        )}
                      </span>
                      {entry.note && (
                        <span className="max-w-[85%] text-small text-ink-secondary">
                          <span className="font-semibold">{SPEAKER.EVENT}:</span> {entry.note}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        );
      })}
    </div>
  );
}
