// Covers the frontend part of AC-F006-076, 077, 079, 082, 083 and 084 (CP-04 Milestone 3
// closure): customer values presented without changing them; status words for a version and a
// recent test; the conversation laid out with each speaker named; the reply controls (number
// scale with an exact entry, verification shortcuts in words); the numbered steps and counts.
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConversationTurns } from "@/components/ui/conversation-turns";
import { ReplyBar, type ReplyOptions } from "@/components/ui/reply-bar";
import { Stat, StatGrid } from "@/components/ui/stat";
import { Step, Steps } from "@/components/ui/steps";
import { utcInputValue } from "@/lib/customer";
import {
  availabilityStatus,
  CONNECTION_LOST,
  presentValue,
  PROGRESS_WORDS,
  recentStatus,
  surveyGroup,
  TEST_PROBLEMS,
} from "@/lib/playground";

describe("customer values are presented, never changed (AC-F006-082)", () => {
  it("shows a date as a date and keeps the day that was stored", () => {
    expect(presentValue("DATE", "2026-12-01")).toBe("1 Dec 2026");
    expect(presentValue("DATE", "not a date")).toBe("not a date");
  });
  it("shows a date and time as written, with its own offset named", () => {
    expect(presentValue("DATE_TIME", "2026-12-18T09:30:00+08:00")).toBe(
      "18 Dec 2026, 09:30 (UTC+08:00)",
    );
    expect(presentValue("DATE_TIME", "2026-12-18T01:30:00Z")).toBe("18 Dec 2026, 01:30 (UTC)");
    expect(presentValue("DATE_TIME", "yesterday")).toBe("yesterday");
  });
  it("groups digits and keeps every decimal place, including zero", () => {
    expect(presentValue("NUMBER", "800.00")).toBe("800.00");
    expect(presentValue("NUMBER", "1250000.50")).toBe("1,250,000.50");
    expect(presentValue("NUMBER", "0")).toBe("0");
    expect(presentValue("NUMBER", "12 months")).toBe("12 months");
  });
  it("keeps No, zero and an empty list apart and shows codes as written", () => {
    expect(presentValue("YES_NO", "No")).toBe("No");
    expect(presentValue("LIST", "")).toBe("None (an empty list)");
    expect(presentValue("TEXT", "NFTF")).toBe("NFTF");
  });
  it("gives an empty picker for a date and time that is missing or unreadable", () => {
    expect(utcInputValue(undefined)).toBe("");
    expect(utcInputValue("")).toBe("");
    expect(utcInputValue("soon")).toBe("");
    expect(utcInputValue("2026-12-18T09:30:00+08:00")).toBe("2026-12-18T01:30");
  });
});

describe("status words (AC-F006-082)", () => {
  it("never calls a published synthetic survey live", () => {
    expect(surveyGroup("ACTIVE")).toBe("Published");
    expect(surveyGroup("PENDING_APPROVAL")).toBe("Awaiting approval");
    expect(surveyGroup("DRAFT")).toBe("Draft");
  });
  it("says a hold or a withdrawal beside the status, and nothing for an available version", () => {
    expect(availabilityStatus("AVAILABLE")).toBeNull();
    expect(availabilityStatus("NOT_PUBLISHED")).toBeNull();
    expect(availabilityStatus("ON_HOLD")?.label).toBe("On hold · not for calls to customers");
    expect(availabilityStatus("WITHDRAWN")?.label).toBe("Withdrawn · not for calls to customers");
  });
  it("tells in progress, completed and ended for another reason apart", () => {
    expect(recentStatus(false, null, null).label).toBe("In progress");
    expect(recentStatus(true, true, "Completed").label).toBe("Completed");
    expect(recentStatus(true, false, "Not a good time").label).toBe("Ended — Not a good time");
    expect(PROGRESS_WORDS.ENDED_HERE).toBe("The conversation ended here");
  });
  it("never claims that nothing was recorded when the outcome is not known (AC-F006-078)", () => {
    expect(CONNECTION_LOST).toMatch(/could not confirm whether your reply arrived/);
    for (const text of [CONNECTION_LOST, ...Object.values(TEST_PROBLEMS)])
      expect(text).not.toMatch(/nothing was recorded|nothing was changed/i);
  });
});

describe("the conversation reads as a conversation", () => {
  const entries = [
    { who: "ASSISTANT", text: "Fixed text", group: "Opening", exact: true },
    { who: "ASSISTANT", text: "Is now a good time?", group: "Opening" },
    { who: "CUSTOMER", text: "Yes", group: "Opening", kind: "ANSWER" },
    { who: "ASSISTANT", text: "What is your name?", group: "Check" },
    {
      who: "CUSTOMER",
      text: "Checked privately",
      group: "Check",
      checked_privately: true,
      note: "Did not match. The assistant asks again",
    },
    { who: "EVENT", text: "The tester ended the test", group: "Check" },
  ] as const;
  it("names each speaker in words and keeps platform decisions apart", () => {
    render(<ConversationTurns entries={[...entries]} highlightLast />);
    const current = screen.getByRole("region", { name: "Check" });
    expect(within(current).getAllByText(/^Assistant/).length).toBeGreaterThanOrEqual(1);
    expect(within(current).getByText("Customer")).toBeInTheDocument();
    expect(within(current).getAllByText("Platform:")).toHaveLength(2);
    expect(within(current).getByText(/waiting for a reply/)).toBeInTheDocument();
    expect(current.querySelectorAll('[data-who="CUSTOMER"]')).toHaveLength(1);
    expect(current.querySelectorAll('[data-who="EVENT"]')).toHaveLength(1);
  });
  it("marks fixed text without claiming it was approved or spoken", async () => {
    render(<ConversationTurns entries={[...entries]} />);
    await userEvent.click(screen.getByRole("button", { name: /Opening.*3 turns/ }));
    expect(screen.getByText("Exact wording required")).toBeInTheDocument();
    expect(screen.queryByText(/word for word/i)).toBeNull();
  });
});

describe("reply controls (AC-F006-079, 084)", () => {
  const base: ReplyOptions = {
    kind: "NUMBER",
    minimum: 0,
    maximum: 10,
    whole_number: true,
    can_decline: true,
    checked_privately: false,
    other_replies: ["CALLBACK_REQUEST", "DISCONNECT"],
  };
  const bar = (options: ReplyOptions, onReply = vi.fn()) => {
    render(
      <ReplyBar
        turnKey="t-0001"
        title="Satisfaction score"
        question="How satisfied are you?"
        mandatory={false}
        options={options}
        answered={[]}
        busy={false}
        onReply={onReply}
      />,
    );
    return onReply;
  };
  it("offers a short scale and still takes an exact number, which has the focus", async () => {
    const onReply = bar(base);
    const scale = screen.getByRole("group", { name: "A number from 0 to 10: choose one" });
    expect(within(scale).getAllByRole("button")).toHaveLength(11);
    const box = screen.getByRole("textbox", { name: "Or type the number (0 to 10)" });
    expect(box).toHaveFocus();
    await userEvent.click(within(scale).getByRole("button", { name: "0" }));
    expect(onReply).toHaveBeenLastCalledWith({ kind: "ANSWER", value: 0 }); // zero is an answer
    await userEvent.type(box, "7{Enter}");
    expect(onReply).toHaveBeenLastCalledWith({ kind: "ANSWER", value: 7 });
    // Out of range is the service's to refuse: the page sends what was typed.
    await userEvent.clear(box);
    await userEvent.type(box, "99{Enter}");
    expect(onReply).toHaveBeenLastCalledWith({ kind: "ANSWER", value: 99 });
  });
  it("offers no scale for a wide or a decimal range", () => {
    bar({ ...base, maximum: 500 });
    expect(screen.queryByRole("group", { name: /choose one/ })).toBeNull();
    expect(screen.getByRole("textbox", { name: "A number from 0 to 500" })).toBeInTheDocument();
  });
  it("keeps exceptional replies second, and all of them reachable", async () => {
    const onReply = bar(base);
    const others = screen.getByRole("group", { name: "Other replies" });
    await userEvent.click(within(others).getByRole("button", { name: "Declines to answer" }));
    expect(onReply).toHaveBeenLastCalledWith({ kind: "DECLINE" });
    await userEvent.click(within(others).getByRole("button", { name: "Answer is unclear" }));
    expect(onReply).toHaveBeenLastCalledWith({ kind: "UNCLEAR" });
    expect(
      within(others).getByRole("button", { name: "Something else happened" }),
    ).toBeInTheDocument();
  });
  it("words the verification shortcuts as simulations and never sets a result itself", async () => {
    const onReply = bar({
      kind: "TEXT",
      can_decline: false,
      checked_privately: true,
      other_replies: [],
    });
    await userEvent.click(screen.getByRole("button", { name: "Simulate a correct answer" }));
    expect(onReply).toHaveBeenLastCalledWith({ kind: "ON_FILE", value: true });
    await userEvent.click(screen.getByRole("button", { name: "Simulate an incorrect answer" }));
    expect(onReply).toHaveBeenLastCalledWith({ kind: "ON_FILE", value: false });
    expect(screen.getByText(/The platform still compares the\s+answer/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Enter an answer manually" }));
    expect(screen.getByRole("textbox", { name: "The customer’s answer" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Declines to answer" })).toBeNull();
  });
});

describe("numbered steps and counts (design-system §4.4)", () => {
  it("is an ordered list whose steps are named for assistive technology", () => {
    render(
      <Steps>
        <Step number={1} title="Choose the survey" done />
        <Step number={2} title="Choose the synthetic customer" />
      </Steps>,
    );
    expect(screen.getByRole("list").tagName).toBe("OL");
    expect(
      screen.getByRole("heading", { name: /Step 1:\s*Choose the survey/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Step 2:\s*Choose the synthetic customer/ }),
    ).toBeInTheDocument();
  });
  it("states a count with the words for it, and links to its detail only when asked", () => {
    render(
      <StatGrid label="Counts">
        <Stat label="Not reached" value={5} href="#detail" />
        <Stat label="Answered" value={0} />
      </StatGrid>,
    );
    expect(screen.getByRole("link", { name: "Not reached" })).toHaveAttribute("href", "#detail");
    expect(screen.getAllByRole("definition").map((d) => d.textContent)).toEqual(["5", "0"]);
    expect(screen.queryByRole("link", { name: "Answered" })).toBeNull();
  });
});
