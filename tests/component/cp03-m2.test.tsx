// Covers (component level, Milestone 2 screens): AC-F004-072 (a question needs only its
// wording), -075 / -083 (advanced groups inside one collapsed "More options"), -077 (condition
// builder in words), -019 (answer rules), -084 (no technical vocabulary on the editing surface),
// -087 (read-only controls) / TC ids as the criteria.
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { vi } from "vitest";
import { QuestionEditor, type QuestionContext } from "@/components/studio/question-editor";
import { ConditionBuilder } from "@/components/ui/condition-builder";
import type { FieldInfo } from "@/lib/conditions";
import { newQuestion, setType, setWording, type Step } from "@/lib/studio";

const field = (over: Partial<FieldInfo>): FieldInfo => ({
  fact: "input:/policy/product_type",
  label: "Product type",
  group: "Policy",
  kind: "enum",
  options: [
    { value: "ILP", label: "ILP" },
    { value: "TERM", label: "TERM" },
  ],
  optional: false,
  classification: null,
  ...over,
});
const FIELDS = [
  field({}),
  field({
    fact: "input:/policy/replacement",
    label: "Replacement policy",
    kind: "boolean",
    options: [],
  }),
];
const CONTEXT: QuestionContext = {
  fields: FIELDS,
  earlier: [],
  own: null,
  destinations: [
    { value: "special:CONCLUSION", label: "Go to the closing", go_to: { special: "CONCLUSION" } },
    { value: "end:HANDOFF", label: "Hand over to a person", go_to: { end: "HANDOFF" } },
  ],
  takenKeys: [],
  indicators: [],
  clarifications: 1,
};
// Words an author must never need (configuration-authoring.md §11.2 denied terms).
const TECHNICAL =
  /JSON|schema|applicable_if|go_to|node|graph|expression|regex|prompt engineering|state machine|YES_NO|SINGLE_CHOICE/i;

function Editor({ initial, disabled = false }: { initial: Step; disabled?: boolean }) {
  const [step, setStep] = useState(initial);
  const context: QuestionContext = {
    ...CONTEXT,
    own: field({
      fact: `answer:${step.key}`,
      label: "Answer to this question",
      group: "Earlier answers",
      kind: "boolean",
      options: [],
    }),
  };
  return (
    <QuestionEditor
      step={step}
      context={context}
      disabled={disabled}
      position={{ index: 0, count: 2 }}
      onChange={setStep}
      onMove={vi.fn()}
      onDuplicate={vi.fn()}
      onRemove={vi.fn()}
    />
  );
}

describe("question editor", () => {
  it("a new question needs only its wording; the defaults are visible and sensible", () => {
    render(<Editor initial={newQuestion([])} />);
    expect(screen.getByLabelText("Question wording")).toHaveValue("");
    expect(screen.getByLabelText("When to ask")).toHaveValue("always");
    expect(screen.getByRole("radio", { name: "Yes / No" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Mandatory" })).toBeChecked();
    expect(screen.getByText(/What happens next:/)).toHaveTextContent(
      "the next question that applies",
    );
    fireEvent.change(screen.getByLabelText("Question wording"), {
      target: { value: "Did you receive your welcome pack?" },
    });
    expect(screen.getByLabelText("Question wording")).toHaveValue(
      "Did you receive your welcome pack?",
    );
  });

  it("keeps every advanced group inside one collapsed More options", () => {
    render(<Editor initial={setWording(newQuestion([]), "Is this a good time?", [])} />);
    const more = screen.getAllByRole("button", { name: /More options/ });
    expect(more).toHaveLength(1);
    expect(more[0]).toHaveAttribute("aria-expanded", "false");
    for (const group of [
      "What happens next",
      "Clarification",
      "Answer recognition",
      "Response handling",
      "Answer on file (checked privately)",
      "Assistant instructions",
      "Conversation examples",
      "Things to listen for",
      "Answer name",
    ])
      expect(
        screen.queryByRole("button", { name: new RegExp(`^${group.replace(/[()]/g, "\\$&")}`) }),
      ).toBeNull();
    fireEvent.click(more[0]!);
    expect(more[0]).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: /^Answer recognition/ })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.getByRole("button", { name: /^Answer name/ })).toBeInTheDocument();
  });

  it("one step opens the rules for what happens next; a rule is picked, never typed", () => {
    render(<Editor initial={setWording(newQuestion([]), "Is this a good time?", [])} />);
    fireEvent.click(screen.getByRole("button", { name: "Change what happens next" }));
    fireEvent.click(screen.getByRole("button", { name: "Add a rule for an answer" }));
    const answer = screen.getByLabelText("If the answer is");
    expect(
      within(answer)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Yes", "No"]);
    const then = screen.getByLabelText("Then");
    expect(
      within(then)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Go to the closing", "Hand over to a person"]);
    expect(screen.getByText(/What happens next:/)).toHaveTextContent("1 rule by answer");
  });

  it("a choice question asks for its options by label only", () => {
    render(<Editor initial={setType(newQuestion([]), "SINGLE_CHOICE")} />);
    fireEvent.change(screen.getByLabelText("Option 1"), { target: { value: "By post" } });
    expect(screen.getByLabelText("Option 1")).toHaveValue("By post");
    expect(screen.getByRole("button", { name: "Add option" })).toBeInTheDocument();
  });

  it("uses no technical vocabulary, opened or closed", () => {
    const { container } = render(
      <Editor initial={setWording(newQuestion([]), "Is this a good time?", [])} />,
    );
    expect(container.textContent).not.toMatch(TECHNICAL);
    fireEvent.click(screen.getByRole("button", { name: /More options/ }));
    for (const b of screen.getAllByRole("button", { expanded: false })) fireEvent.click(b);
    expect(container.textContent).not.toMatch(TECHNICAL);
  });

  it("is read-only when the version cannot be edited", () => {
    render(<Editor initial={setWording(newQuestion([]), "Is this a good time?", [])} disabled />);
    expect(screen.getByLabelText("Question wording")).toBeDisabled();
    expect(screen.getByLabelText("When to ask")).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Remove question" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Change what happens next" })).toBeNull();
  });
});

describe("condition builder", () => {
  function Builder() {
    const [condition, setCondition] = useState<unknown>({
      fact: "input:/policy/product_type",
      op: "eq",
      value: "ILP",
    });
    return (
      <ConditionBuilder
        lead="Ask when"
        condition={condition}
        fields={FIELDS}
        onChange={setCondition}
      />
    );
  }

  it("states the condition as a sentence and offers values instead of free typing", () => {
    render(<Builder />);
    expect(screen.getByText("Ask when Product type is ILP.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Value"), { target: { value: "TERM" } });
    expect(screen.getByText("Ask when Product type is TERM.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Customer field or earlier answer"), {
      target: { value: "input:/policy/replacement" },
    });
    expect(screen.getByText(/^Ask when Replacement policy is (Yes|No)\.$/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Value")).toBeNull();
  });

  it("adds a second condition joined with 'all' by default", () => {
    render(<Builder />);
    fireEvent.click(screen.getByRole("button", { name: "Add condition" }));
    expect(screen.getAllByLabelText("Customer field or earlier answer")).toHaveLength(2);
    expect(screen.getByText(/^Ask when .* and .*\.$/)).toBeInTheDocument();
  });
});
