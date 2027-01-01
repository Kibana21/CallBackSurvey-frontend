// Covers AC-F003-013, AC-F003-014, AC-F003-016 (component level) / TC-F003-013, TC-F003-014:
// schema-generated intake form, generic context rendering, navigation gating, cancel reasons.
import { fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { vi } from "vitest";
import { AppShell } from "@/components/app-shell";
import { CANCEL_REASONS, CancelDialog } from "@/components/cancel-dialog";
import { ContextFields } from "@/components/context-fields";
import { CsrfProvider } from "@/components/csrf";
import { IntakeForm, type IntakeProgram } from "@/components/intake-form";
import type { ObjectNode } from "@/lib/schema-form";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
  usePathname: () => "/",
}));

const SPECS =
  process.env.CALLBACKSURVEY_SPECS_PATH ?? path.resolve(__dirname, "../../../CallBackSurvey-specs");
const schema = (name: string) =>
  JSON.parse(
    readFileSync(
      path.join(SPECS, "04-contracts/program-schemas", `${name}.input.schema.json`),
      "utf8",
    ),
  ) as ObjectNode;

// A schema the frontend has never seen (no code knows its fields): AC-F003-013/014.
const UNSEEN: ObjectNode = {
  type: "object",
  title: "Unseen synthetic program",
  properties: {
    visit: {
      type: "object",
      title: "Visit",
      properties: {
        slot: {
          type: "string",
          title: "Slot",
          format: "date-time",
          "x-classification": "CONFIDENTIAL",
        },
        room: {
          type: "string",
          title: "Room",
          pattern: "^[A-Z]{3}$",
          maxLength: 3,
          "x-classification": "INTERNAL",
        },
      },
      required: ["slot"],
    },
    guests: {
      type: "array",
      title: "Guests",
      maxItems: 2,
      items: {
        type: "object",
        title: "Guest",
        properties: {
          label: { type: "string", title: "Label", maxLength: 20, "x-classification": "PII" },
        },
        required: ["label"],
      },
    },
    priority: {
      type: "integer",
      title: "Priority",
      minimum: 1,
      maximum: 5,
      "x-classification": "INTERNAL",
    },
    confirmed: { type: "boolean", title: "Confirmed", "x-classification": "INTERNAL" },
  },
  required: ["visit", "confirmed"],
};

function program(code: string, s: ObjectNode): IntakeProgram {
  return {
    program_code: code,
    market_code: "SG",
    title: s.title,
    version_no: 1,
    input_schema: s,
    eligible_source_codes: ["SYNTH_MANUAL"],
  };
}

function renderForm(p: IntakeProgram) {
  return render(
    <CsrfProvider token="csrf-token">
      <IntakeForm programs={[p]} />
    </CsrfProvider>,
  );
}

describe("schema-generated manual intake form", () => {
  it.each([["POST_SALE_VERIFICATION.v1"], ["POST_SALE_VERIFICATION.v2"], ["SERVICE_FOLLOW_UP.v1"]])(
    "renders %s from its schema",
    (name) => {
      const s = schema(name);
      renderForm(program("PROGRAM", s));
      // every object becomes a fieldset with its title as legend
      for (const node of Object.values(s.properties)) {
        if (node.type === "object")
          expect(screen.getByRole("group", { name: node.title })).toBeInTheDocument();
      }
    },
  );

  it("maps constraints to native controls for an unseen schema", () => {
    renderForm(program("UNSEEN", UNSEEN));
    expect(screen.getByLabelText(/Slot \(required\)/)).toHaveAttribute("type", "datetime-local");
    expect(screen.getByLabelText(/Room \(optional\)/)).toHaveAttribute("pattern", "^[A-Z]{3}$");
    expect(screen.getByLabelText(/Room \(optional\)/)).toHaveAttribute("maxLength", "3");
    const priority = screen.getByLabelText(/Priority/);
    expect(priority).toHaveAttribute("type", "number");
    expect(priority).toHaveAttribute("min", "1");
    expect(priority).toHaveAttribute("max", "5");
    expect(screen.getByLabelText("Confirmed")).toHaveAttribute("type", "checkbox");
    const guests = screen.getByRole("group", { name: /Guests \(0 of at most 2\)/ });
    fireEvent.click(within(guests).getByRole("button", { name: "Add guest" }));
    fireEvent.click(within(guests).getByRole("button", { name: "Add guest" }));
    expect(screen.getByRole("group", { name: /Guests \(2 of at most 2\)/ })).toBeInTheDocument();
    expect(within(guests).queryByRole("button", { name: "Add guest" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Remove Guest 1" }));
    expect(screen.getByRole("group", { name: /Guests \(1 of at most 2\)/ })).toBeInTheDocument();
  });

  it("uses enum selects and decimal text inputs (never numeric parsing)", () => {
    renderForm(program("PSV", schema("POST_SALE_VERIFICATION.v1")));
    expect(screen.getByLabelText(/Product type/).tagName).toBe("SELECT");
    const amount = screen.getByLabelText(/Premium amount/);
    expect(amount).toHaveAttribute("type", "text");
    expect(amount).toHaveAttribute("inputMode", "decimal");
    expect(screen.getByLabelText(/Purchase date/)).toHaveAttribute("type", "date");
  });

  it("submits the schema-shaped document and blocks invalid input client-side", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 201,
      json: async () => ({ case_id: "11111111-1111-4111-8111-111111111111" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    renderForm(program("UNSEEN", UNSEEN));
    fireEvent.change(screen.getByLabelText(/External reference/), { target: { value: "bad ref" } });
    fireEvent.click(screen.getByRole("button", { name: /Submit synthetic/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Some fields need attention.");
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/External reference/), {
      target: { value: "UNSEEN-1" },
    });
    fireEvent.change(screen.getByLabelText(/Slot/), { target: { value: "2027-01-05T10:00" } });
    fireEvent.change(screen.getByLabelText(/Room/), { target: { value: "ORC" } });
    fireEvent.click(screen.getByLabelText("Confirmed"));
    fireEvent.click(screen.getByRole("button", { name: /Submit synthetic/ }));
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/bff/manual-callback-requests");
    expect((init as RequestInit).headers).toMatchObject({ "x-csrf-token": "csrf-token" });
    const body = JSON.parse(String((init as RequestInit).body));
    expect(body).toMatchObject({
      source_code: "SYNTH_MANUAL",
      external_reference_id: "UNSEEN-1",
      program_code: "UNSEEN",
    });
    expect(body.variables.visit.room).toBe("ORC");
    expect(body.variables.visit.slot).toMatch(/Z$/);
    expect(body.variables.confirmed).toBe(true);
    expect(body.variables).not.toHaveProperty("guests");
    expect(body.variables).not.toHaveProperty("priority");
    await vi.waitFor(() =>
      expect(push).toHaveBeenCalledWith("/cases/11111111-1111-4111-8111-111111111111"),
    );
    vi.unstubAllGlobals();
  });

  it("shows server-side field errors by pointer (backend authoritative)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        status: 422,
        json: async () => ({
          code: "VALIDATION_FAILED",
          errors: [{ pointer: "/variables/visit/room", code: "pattern" }],
        }),
      }),
    );
    renderForm(program("UNSEEN", UNSEEN));
    fireEvent.change(screen.getByLabelText(/External reference/), {
      target: { value: "UNSEEN-2" },
    });
    fireEvent.change(screen.getByLabelText(/Slot/), { target: { value: "2027-01-05T10:00" } });
    fireEvent.click(screen.getByRole("button", { name: /Submit synthetic/ }));
    expect(await screen.findByText(/Rejected by the service \(pattern\)/)).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});

describe("generic context rendering", () => {
  it("renders masked and clear fields from the payload only", () => {
    render(
      <ContextFields
        caption="Business context"
        fields={[
          {
            pointer: "/customer/name",
            label: "Customer name",
            classification: "PII",
            masked: true,
          },
          {
            pointer: "/campaign_code",
            label: "Campaign code",
            classification: "INTERNAL",
            masked: false,
            value: "SYN_X",
          },
          {
            pointer: "/policy/premium/amount",
            label: "Premium amount",
            classification: "CONFIDENTIAL",
            masked: false,
            value: "800.10",
          },
          {
            pointer: "/follow_up/topics",
            label: "Topics",
            classification: "INTERNAL",
            masked: false,
            value: ["A", "B"],
          },
        ]}
      />,
    );
    const name = screen.getByRole("rowheader", { name: /Customer name/ }).closest("tr")!;
    expect(within(name).getByText("Protected")).toBeInTheDocument();
    expect(screen.getByText("SYN_X")).toBeInTheDocument();
    expect(screen.getByText("800.10")).toBeInTheDocument(); // decimal strings verbatim
    expect(screen.getByText("A, B")).toBeInTheDocument();
    // section derived from the JSON-pointer parent path, not from program code
    expect(screen.getByRole("heading", { name: "Policy › Premium" })).toBeInTheDocument();
  });
});

describe("CP-02 navigation gating", () => {
  const me = (perms: string[]) => ({
    display_name: "Synthetic",
    auth_mode: "SYNTHETIC" as const,
    effective_permissions: perms.map((permission) => ({ permission })),
  });
  it.each([
    [
      ["case.read", "case.create", "source.read"],
      ["Callback cases", "New synthetic intake", "Source systems"],
      [],
    ],
    [["case.read"], ["Callback cases"], ["New synthetic intake", "Source systems"]],
    [["source.read", "access.read"], ["Source systems"], ["Callback cases"]],
    [[], [], ["Callback cases", "Source systems"]],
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

describe("cancel dialog", () => {
  it("offers structured reason codes only", () => {
    render(
      <CsrfProvider token="t">
        <CancelDialog caseId="c" rowVersion={0} />
      </CsrfProvider>,
    );
    const select = screen.getByLabelText("Reason", { selector: "select" });
    const values = Array.from((select as HTMLSelectElement).options)
      .map((o) => o.value)
      .filter(Boolean);
    expect(values).toEqual(CANCEL_REASONS.map(([code]) => code));
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
