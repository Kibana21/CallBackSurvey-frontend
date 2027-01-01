// Covers (component level, Milestone 1 screens): AC-F004-048, -050, -051, -070, -078, -080 and the
// owner-refinement criteria AC-F004-081 (navigation groups), -085 (sharing limit control),
// -087 (read-only on a small screen) / TC ids as the criteria.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, vi } from "vitest";
import { AppShell } from "@/components/app-shell";
import { CsrfProvider } from "@/components/csrf";
import { CustomerFieldsEditor } from "@/components/program/customer-fields-editor";
import { programCode } from "@/components/program/new-program-dialog";
import { ProgramOverviewForm } from "@/components/program/overview-form";
import { VersionActions } from "@/components/program/version-actions";
import { ReviewActions } from "@/components/review-actions";
import { DiffView } from "@/components/ui/diff-view";
import { DisclosureGroup } from "@/components/ui/disclosure-group";
import { ValidationSummary } from "@/components/ui/validation-summary";
import {
  ReadOnlyBanner,
  SyntheticApprovalNotice,
  VersionStatusPill,
} from "@/components/version-status";
import type { Finding } from "@/lib/findings";
import type { Node } from "@/lib/program-fields";

const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
  usePathname: () => "/",
}));

const SCHEMA: Node = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  title: "Customer fields",
  type: "object",
  properties: {
    customer: {
      type: "object",
      title: "Customer",
      properties: {
        display_name: {
          type: "string",
          title: "Display name",
          maxLength: 100,
          "x-classification": "PII",
        },
      },
      required: ["display_name"],
      additionalProperties: false,
    },
    campaign_code: {
      type: "string",
      title: "Campaign code",
      maxLength: 32,
      "x-classification": "INTERNAL",
    },
  },
  required: ["customer", "campaign_code"],
  additionalProperties: false,
};
const VERSION = {
  version_id: "v1",
  row_version: 3,
  input_schema: SCHEMA,
  program_document: { derived_facts: [], owner_unit: "Synthetic unit" } as Node,
  manual_intake_allowed: true,
};
const finding = (over: Partial<Finding>): Finding => ({
  code: "PRG-002",
  severity: "E",
  document: "input_schema",
  pointer: "/properties/customer/properties/display_name",
  params: { missing: "title" },
  acknowledged: false,
  ...over,
});
const wrap = (ui: React.ReactNode) => render(<CsrfProvider token="t">{ui}</CsrfProvider>);
const compact = (matches: boolean) =>
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
const fetched = () =>
  vi.mocked(fetch).mock.calls.map(([url, init]) => ({
    url: String(url),
    body: JSON.parse(String((init as RequestInit).body)) as Record<string, unknown>,
  }));
const respond = (status: number, body: unknown) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );

beforeEach(() => {
  vi.unstubAllGlobals();
  compact(false);
  push.mockReset();
  refresh.mockReset();
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.removeAttribute("open");
  });
});

describe("navigation groups by responsibility (F-1)", () => {
  const me = (perms: string[]) => ({
    display_name: "Synthetic",
    auth_mode: "SYNTHETIC" as const,
    effective_permissions: perms.map((permission) => ({ permission })),
  });
  const groups = () =>
    within(screen.getByRole("navigation", { name: "Primary" }))
      .getAllByRole("heading", { level: 2 })
      .map((h) => h.textContent);

  it("shows the groups by responsibility, in the approved order", () => {
    render(
      <AppShell me={me(["case.read", "survey.read", "program.read", "source.read"])} synthetic>
        <p>x</p>
      </AppShell>,
    );
    // Authoring arrived with Milestone 2 (Survey Studio, Module library); navigation.md order.
    expect(groups()).toEqual([
      "Operations",
      "Authoring",
      "Review",
      "Program setup",
      "Administration",
    ]);
    expect(screen.getByRole("link", { name: "Survey Studio" })).toHaveAttribute("href", "/studio");
    expect(screen.getByRole("link", { name: "Module library" })).toHaveAttribute(
      "href",
      "/library",
    );
    expect(screen.getByRole("link", { name: "Approvals" })).toHaveAttribute("href", "/approvals");
    expect(screen.getByRole("link", { name: "Programs" })).toHaveAttribute(
      "href",
      "/setup/programs",
    );
    // Survey selection is delivered with Milestone 3 and sits with the authoring workspaces
    // (owner refinement F-1). Nothing of a later checkpoint is linked (VAC-10).
    expect(screen.getByRole("link", { name: "Survey selection" })).toHaveAttribute(
      "href",
      "/selection",
    );
    for (const later of ["Test Lab", "Reports", "Review workbench"])
      expect(screen.queryByRole("link", { name: later })).toBeNull();
  });

  it.each([
    [
      ["survey.read"],
      ["Approvals", "Survey Studio", "Module library"],
      ["Programs", "Survey selection"],
    ],
    [
      ["program.read"],
      ["Programs", "Survey selection"],
      ["Approvals", "Survey Studio", "Module library"],
    ],
    [["source.read", "access.read"], [], ["Approvals", "Programs", "Survey Studio"]],
    [[], [], ["Approvals", "Programs", "Survey Studio", "Module library"]],
  ])("permissions %j", (perms, visible, hidden) => {
    render(
      <AppShell me={me(perms)} synthetic>
        <p>x</p>
      </AppShell>,
    );
    for (const label of visible)
      expect(screen.getByRole("link", { name: label })).toBeInTheDocument();
    for (const label of hidden) expect(screen.queryByRole("link", { name: label })).toBeNull();
  });
});

describe("shared components", () => {
  it("version status is text in the author vocabulary, never an internal code", () => {
    const states = ["DRAFT", "PENDING_APPROVAL", "APPROVED", "ACTIVE", "SUPERSEDED", "REJECTED"];
    const { container } = render(
      <>
        {states.map((s) => (
          <VersionStatusPill key={s} state={s} />
        ))}
        <ReadOnlyBanner state="ACTIVE" versionNo={2} />
        <SyntheticApprovalNotice />
      </>,
    );
    for (const label of ["Draft", "Waiting for approval", "Approved – not yet live", "Live"])
      expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.getByText("Replaced")).toBeInTheDocument();
    expect(screen.getByText("Returned")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/PENDING_APPROVAL|SUPERSEDED|ACTIVE|REJECTED/);
    expect(screen.getByText(/Version 2 is live and cannot be edited/)).toBeInTheDocument();
    expect(screen.getByText(/not a production or compliance approval/)).toBeInTheDocument();
  });

  it("a disclosure group is closed by default, shows its summary and opens with one activation", () => {
    render(
      <DisclosureGroup title="Technical details" summary="Identifiers for support">
        <p>Content fingerprint: abc</p>
      </DisclosureGroup>,
    );
    const button = screen.getByRole("button", { name: /Technical details/ });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("Identifiers for support")).toBeInTheDocument();
    // Closed content is not rendered at all, so it is absent for every kind of user.
    expect(screen.queryByText("Content fingerprint: abc")).toBeNull();
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("Content fingerprint: abc")).toBeVisible();
  });

  it("every finding is a control with a plain message, severity as text and a secondary code", () => {
    const onActivate = vi.fn();
    const findings = [
      finding({ severity: "W", code: "PRG-007", params: { change: "field_removed" } }),
      finding({}),
      finding({ severity: "I", code: "PRG-010", pointer: "" }),
    ];
    render(<ValidationSummary findings={findings} onActivate={onActivate} />);
    const items = screen.getAllByRole("button");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("Must fix:"); // errors first
    expect(items[0]).toHaveTextContent("needs a label");
    expect(items[0]).toHaveTextContent("Ref. PRG-002");
    expect(items[1]).toHaveTextContent("Needs your acceptance:");
    expect(items[2]).toHaveTextContent("For information:");
    fireEvent.click(items[0]!);
    expect(onActivate).toHaveBeenCalledWith(findings[1]);
    for (const item of items)
      expect(item.textContent).not.toMatch(/\/properties\/|x-classification/);
  });

  it("a reader is told that acceptance is the author's, not theirs", () => {
    render(<ValidationSummary findings={[finding({ severity: "W", code: "ASN-008" })]} reader />);
    expect(screen.getByText(/Needs the author’s acceptance/)).toBeInTheDocument();
    expect(screen.queryByText(/Needs your acceptance/)).toBeNull();
  });

  it("the difference view states each change in words with before and after", () => {
    render(
      <DiffView
        beforeLabel="Live version"
        afterLabel="Version 2"
        summary={{ added: 1, changed: 1, removed: 0 }}
        entries={[
          {
            document: "input_schema",
            pointer: "/properties/contact_window",
            change: "ADDED",
            label: "Preferred contact window",
            after: { type: "string", title: "Preferred contact window" },
          },
          {
            document: "input_schema",
            pointer: "/properties/campaign_code/maxLength",
            change: "CHANGED",
            label: null,
            before: 32,
            after: 40,
          },
        ]}
      />,
    );
    expect(screen.getByText("1 added")).toBeInTheDocument();
    expect(screen.getByText("Added")).toBeInTheDocument();
    expect(screen.getByText("Changed")).toBeInTheDocument();
    expect(screen.getByText(/Customer fields › Preferred contact window/)).toBeInTheDocument();
    expect(screen.getByText(/Customer fields › Campaign code › longest text/)).toBeInTheDocument();
    expect(screen.getByText("32")).toBeInTheDocument();
    expect(screen.getByText("40")).toBeInTheDocument();
  });

  it("generates the program code from the name", () => {
    expect(programCode("Appointment confirmation")).toBe("APPOINTMENT_CONFIRMATION");
    expect(programCode("  2nd-line follow up! ")).toBe("ND_LINE_FOLLOW_UP");
  });
});

describe("customer fields editor", () => {
  it("adds a field with working defaults and saves the whole draft", async () => {
    respond(200, {});
    wrap(<CustomerFieldsEditor version={VERSION} editable findings={[]} />);
    expect(screen.getByRole("button", { name: "Save draft" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Add field" }));
    const label = screen.getByLabelText("Label shown to authors");
    expect(label).toHaveFocus(); // the new field is selected and ready to be named
    fireEvent.change(label, { target: { value: "Preferred contact window" } });
    fireEvent.change(screen.getByLabelText("Type"), { target: { value: "CHOICE" } });
    fireEvent.change(screen.getByLabelText("Choices"), { target: { value: "MORNING\nEVENING" } });
    fireEvent.change(screen.getByLabelText("Data protection label"), {
      target: { value: "INTERNAL" },
    });
    expect(screen.getByLabelText("Optional")).toBeChecked(); // new fields never break senders
    expect(screen.getByText("Unsaved changes")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(screen.getByText("Draft saved.")).toBeInTheDocument());
    const call = fetched()[0]!;
    expect(call.url).toBe("/bff/program-versions/v1");
    expect(call.body.expected_row_version).toBe(3);
    expect(call.body.manual_intake_allowed).toBe(true);
    // Other program details are untouched; the order is recorded so the new field stays last
    // (owner correction: the database does not keep the order of fields).
    expect(call.body.program_document).toEqual({
      ...VERSION.program_document,
      field_order: { "": ["customer", "campaign_code", "preferred_contact_window"] },
    });
    const saved = call.body.input_schema as { properties: Record<string, unknown> };
    expect(Object.keys(saved.properties)).toContain("preferred_contact_window");
    expect(saved.properties.new_field).toBeUndefined(); // the name follows the label
    expect(saved.properties.preferred_contact_window).toEqual({
      type: "string",
      title: "Preferred contact window",
      "x-classification": "INTERNAL",
      enum: ["MORNING", "EVENING"],
    });
    expect(refresh).toHaveBeenCalled();
  });

  it("moves a field with Move up / Move down and saves the order explicitly (AC-F004-092)", async () => {
    const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <CsrfProvider token="t">
        <CustomerFieldsEditor version={VERSION} editable findings={[]} />
      </CsrfProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Campaign code/ }));
    expect(screen.getByRole("button", { name: "Move down" })).toBeDisabled();
    expect(screen.getByText("2 of 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Move up" }));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Campaign code moved up. Position 1 of 2.",
    );
    expect(screen.getByRole("button", { name: "Move up" })).toBeDisabled();
    const list = within(screen.getByRole("list", { name: "Customer fields" }));
    expect(list.getAllByRole("button").map((b) => b.textContent)).toEqual([
      expect.stringContaining("Campaign code"),
      expect.stringContaining("Customer"),
      expect.stringContaining("Display name"),
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const body = JSON.parse(
      (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string,
    );
    expect(body.program_document.field_order).toEqual({ "": ["campaign_code", "customer"] });
    expect(Object.keys(body.input_schema.properties)).toEqual(["campaign_code", "customer"]);
    // Technical names are unchanged.
    expect(body.input_schema.required).toEqual(["customer", "campaign_code"]);
  });

  it("offers no move controls on a version that is not a draft", () => {
    render(
      <CsrfProvider token="t">
        <CustomerFieldsEditor version={VERSION} editable={false} findings={[]} />
      </CsrfProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: /Campaign code/ }));
    expect(screen.queryByRole("button", { name: "Move up" })).not.toBeInTheDocument();
  });

  it("stores a sharing limit per field and offers no raw definition input", async () => {
    respond(200, {});
    wrap(<CustomerFieldsEditor version={VERSION} editable findings={[]} />);
    fireEvent.click(screen.getByRole("button", { name: /Display name/ }));
    const sharing = screen.getByLabelText("The most a survey may share with the assistant");
    expect(
      within(sharing)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual([
      "Standard for this label",
      "From the start of the call",
      "Only after the customer is verified",
      "Never (checked privately)",
    ]);
    fireEvent.change(sharing, { target: { value: "BACKEND_ONLY" } });
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(fetched()).toHaveLength(1));
    expect(fetched()[0]!.body.program_document).toEqual({
      ...VERSION.program_document,
      field_sharing_limits: { "input:/customer/display_name": "BACKEND_ONLY" },
    });
    // The technical definition is read-only text inside a closed group: nothing accepts raw input.
    expect(screen.getByRole("button", { name: /View technical definition/ })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    for (const box of screen.getAllByRole("textbox"))
      expect((box as HTMLInputElement).value).not.toContain("{");
  });

  it("a finding takes the user to the affected field and focuses its control", () => {
    wrap(<CustomerFieldsEditor version={VERSION} editable findings={[finding({})]} />);
    fireEvent.click(screen.getByRole("button", { name: /needs a label/ }));
    expect(document.activeElement).toBe(screen.getByLabelText("Label shown to authors"));
    expect(screen.getByLabelText("Label shown to authors")).toHaveValue("Display name");
  });

  it("is read-only for a version that is not a draft", () => {
    wrap(<CustomerFieldsEditor version={VERSION} editable={false} findings={[]} />);
    fireEvent.click(screen.getByRole("button", { name: /Campaign code/ }));
    for (const name of ["Add field", "Add group", "Save draft", "Remove field"])
      expect(screen.queryByRole("button", { name })).toBeNull();
    expect(screen.getByLabelText("Label shown to authors")).toBeDisabled();
    expect(screen.getByLabelText("Type")).toBeDisabled();
    expect(screen.getByLabelText("Required")).toBeDisabled();
  });

  it("is read-only with a notice on a small screen (F-7)", () => {
    compact(true);
    wrap(<CustomerFieldsEditor version={VERSION} editable findings={[]} />);
    expect(screen.getByText(/shown read-only on a small screen/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Campaign code/ }));
    expect(screen.queryByRole("button", { name: "Save draft" })).toBeNull();
    const enabled = screen
      .getAllByRole("textbox")
      .concat(screen.getAllByRole("combobox"), screen.getAllByRole("radio"))
      .filter((el) => !(el as HTMLInputElement).disabled);
    expect(enabled).toEqual([]);
  });
});

describe("program details", () => {
  it("saves details, the verification rule and manual intake without touching the fields", async () => {
    respond(200, {});
    wrap(<ProgramOverviewForm version={VERSION} editable />);
    expect(screen.getByLabelText(/Customer verification is required/)).toBeChecked(); // default
    fireEvent.change(screen.getByLabelText("What this program is for"), {
      target: { value: "Synthetic follow-up" },
    });
    fireEvent.click(screen.getByLabelText(/Staff may enter requests by hand/));
    fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
    await waitFor(() => expect(fetched()).toHaveLength(1));
    expect(fetched()[0]!.body).toEqual({
      expected_row_version: 3,
      input_schema: SCHEMA,
      program_document: {
        derived_facts: [],
        owner_unit: "Synthetic unit",
        description: "Synthetic follow-up",
        verification_required: true,
      },
      manual_intake_allowed: false,
    });
  });

  it("presents read-only controls on a small screen", () => {
    compact(true);
    wrap(<ProgramOverviewForm version={VERSION} editable />);
    expect(screen.queryByRole("button", { name: "Save draft" })).toBeNull();
    for (const el of [...screen.getAllByRole("textbox"), ...screen.getAllByRole("checkbox")])
      expect(el).toBeDisabled();
  });
});

describe("author actions (FR-SUR-004)", () => {
  const base = { programId: "p1", versionId: "v1", versionNo: 2, rowVersion: 3, canEdit: true };

  it("a draft offers Submit for approval and Discard; warnings must be accepted with a note", async () => {
    const warning = finding({
      severity: "W",
      code: "ASN-015",
      document: "rule_document",
      pointer: "/allowed_survey_codes/0",
      params: { survey_code: "SFU_STANDARD" },
    });
    respond(200, { findings: [warning] });
    wrap(<VersionActions {...base} state="DRAFT" hasDraft />);
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Discard draft",
      "Submit for approval",
    ]);
    fireEvent.click(screen.getByRole("button", { name: "Submit for approval" }));
    const dialog = await screen.findByRole("dialog", { name: "Submit for approval?" });
    const accept = await within(dialog).findByRole("checkbox");
    expect(within(dialog).getByText(/is not live yet/)).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText("What changed?"), {
      target: { value: "Added a field" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Submit for approval" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Accept each item");
    fireEvent.click(accept);
    fireEvent.click(within(dialog).getByRole("button", { name: "Submit for approval" }));
    await waitFor(() => expect(fetched()).toHaveLength(2));
    expect(fetched()[1]).toEqual({
      url: "/bff/program-versions/v1/submit",
      body: {
        expected_row_version: 3,
        change_note: "Added a field",
        acknowledged_warnings: [{ code: "ASN-015", pointer: "/allowed_survey_codes/0" }],
      },
    });
  });

  it("errors block submission in the dialog", async () => {
    respond(200, { findings: [finding({})] });
    wrap(<VersionActions {...base} state="DRAFT" hasDraft />);
    fireEvent.click(screen.getByRole("button", { name: "Submit for approval" }));
    const dialog = await screen.findByRole("dialog", { name: "Submit for approval?" });
    expect(await within(dialog).findByText(/needs a label/)).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Submit for approval" })).toBeDisabled();
  });

  it.each([
    ["PENDING_APPROVAL", true, ["Cancel submission"]],
    ["ACTIVE", false, ["Create new draft from this version"]],
    ["REJECTED", false, ["Create new draft from this version"]],
    ["ACTIVE", true, []],
  ])("state %s (draft exists: %s) offers %j", (state, hasDraft, labels) => {
    wrap(<VersionActions {...base} state={state} hasDraft={hasDraft} />);
    expect(screen.queryAllByRole("button").map((b) => b.textContent)).toEqual(labels);
    expect(document.body.textContent).not.toMatch(/freeze|stage|PENDING_APPROVAL/i);
  });

  it("a small screen offers no author actions (F-7)", () => {
    compact(true);
    wrap(<VersionActions {...base} state="DRAFT" hasDraft />);
    expect(screen.queryAllByRole("button")).toEqual([]);
  });

  it("a reader without edit permission gets no actions", () => {
    wrap(<VersionActions {...base} canEdit={false} state="DRAFT" hasDraft />);
    expect(screen.queryAllByRole("button")).toEqual([]);
  });
});

describe("approver actions", () => {
  const props = {
    versionId: "v1",
    rowVersion: 5,
    contentHash: "a".repeat(64),
    acceptedItems: 1,
    canPublish: true,
  };

  it("approval needs the reviewer's confirmation and is bound to the reviewed content", async () => {
    respond(200, {});
    wrap(<ReviewActions {...props} state="PENDING_APPROVAL" canApprove />);
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    const dialog = screen.getByRole("dialog", { name: "Approve this version?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Approve version" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Confirm that you reviewed");
    expect(fetch).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByLabelText(/I reviewed the changes and the 1 item/));
    fireEvent.click(within(dialog).getByRole("button", { name: "Approve version" }));
    await waitFor(() => expect(fetched()).toHaveLength(1));
    expect(fetched()[0]).toEqual({
      url: "/bff/program-versions/v1/approve",
      body: { expected_row_version: 5, expected_content_hash: "a".repeat(64) },
    });
  });

  it("returning needs a reason; an author sees a plain refusal", async () => {
    respond(409, { code: "SOD_CONFLICT" });
    wrap(<ReviewActions {...props} state="PENDING_APPROVAL" canApprove />);
    fireEvent.click(screen.getByRole("button", { name: "Return to author" }));
    const dialog = screen.getByRole("dialog", { name: "Return to the author?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Return version" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Enter a reason");
    fireEvent.change(within(dialog).getByLabelText("What needs to change"), {
      target: { value: "Rename the field" },
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "Return version" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "You edited this version, so you cannot approve it",
    );
  });

  it.each([
    ["PENDING_APPROVAL", false, []],
    ["APPROVED", true, ["Publish"]],
    ["ACTIVE", true, []],
  ])("state %s (can approve: %s) offers %j", (state, canApprove, labels) => {
    wrap(<ReviewActions {...props} state={state} canApprove={canApprove} />);
    expect(screen.queryAllByRole("button").map((b) => b.textContent)).toEqual(labels);
  });
});
