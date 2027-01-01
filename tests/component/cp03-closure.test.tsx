// Covers AC-F005-052 (a hold is shown beside the published status it does not change) and
// AC-F005-051 (component level, CP-03 final closure): an optional Yes/No value, at the
// top level or inside a repeating group, is Yes, No or not provided in the shared schema form;
// a value that was not provided is left out of what is sent (manual intake) and of the synthetic
// customer (simulator and test examples), never turned into No. Required Yes/No values keep
// their tick box. Nothing here knows a particular program.
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { vi } from "vitest";
import { CsrfProvider } from "@/components/csrf";
import { CustomerForm } from "@/components/customer-form";
import { IntakeForm } from "@/components/intake-form";
import { customerFields } from "@/lib/conditions";
import type { Doc } from "@/lib/customer";
import { ReadOnlyBanner, VersionStatusPill } from "@/components/version-status";
import type { ObjectNode } from "@/lib/schema-form";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/",
}));

// A synthetic program that is neither of the demonstration programs.
const SCHEMA: ObjectNode = {
  type: "object",
  title: "Synthetic delivery program",
  properties: {
    gift: { type: "boolean", title: "Gift", "x-classification": "INTERNAL" },
    insured: { type: "boolean", title: "Insured", "x-classification": "INTERNAL" },
    parcels: {
      type: "array",
      title: "Parcels",
      maxItems: 3,
      items: {
        type: "object",
        title: "Parcel",
        properties: {
          label: { type: "string", title: "Label", maxLength: 20, "x-classification": "INTERNAL" },
          fragile: { type: "boolean", title: "Fragile", "x-classification": "INTERNAL" },
          signed: { type: "boolean", title: "Signed for", "x-classification": "INTERNAL" },
        },
        required: ["label", "signed"],
      },
    },
  },
  required: ["insured", "parcels"],
};

describe("optional Yes/No values in manual intake", () => {
  async function submitted(act: () => void) {
    const fetchMock = vi.fn().mockResolvedValue({
      status: 201,
      json: async () => ({ case_id: "11111111-1111-4111-8111-111111111111" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    render(
      <CsrfProvider token="csrf-token">
        <IntakeForm
          programs={[
            {
              program_code: "DELIVERY",
              market_code: "SG",
              title: SCHEMA.title,
              version_no: 1,
              input_schema: SCHEMA,
              eligible_source_codes: ["SYNTH_MANUAL"],
            },
          ]}
        />
      </CsrfProvider>,
    );
    fireEvent.change(screen.getByLabelText(/External reference/), { target: { value: "DEL-1" } });
    act();
    // Adding an entry to a list changes the form only; it never sends the request.
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Submit synthetic/ }));
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = JSON.parse(String((fetchMock.mock.calls[0]![1] as RequestInit).body));
    vi.unstubAllGlobals();
    return body.variables as { gift?: boolean; insured?: boolean; parcels: Doc[] };
  }
  const addParcels = (n: number) => {
    for (let i = 0; i < n; i++)
      fireEvent.click(screen.getByRole("button", { name: /Add parcel/i }));
    screen
      .getAllByLabelText(/^Label/)
      .forEach((el, i) => fireEvent.change(el, { target: { value: `P${i + 1}` } }));
  };

  it("offers Yes, No and Not provided, and starts as not provided", async () => {
    const sent = await submitted(() => {
      addParcels(1);
      const gift = screen.getByLabelText(/^Gift \(optional\)/);
      expect(gift.tagName).toBe("SELECT");
      expect(
        within(gift)
          .getAllByRole("option")
          .map((o) => o.textContent),
      ).toEqual(["Not provided", "Yes", "No"]);
      expect(gift).toHaveValue("");
      expect(screen.getByLabelText(/^Fragile \(optional\)/)).toHaveValue("");
      // Required Yes/No values keep the tick box they always had.
      expect(screen.getByLabelText("Insured")).toHaveAttribute("type", "checkbox");
      expect(screen.getByLabelText("Signed for")).toHaveAttribute("type", "checkbox");
    });
    // Nothing chosen: the optional values are missing, not false. Required ones are No.
    expect(sent).toEqual({ insured: false, parcels: [{ label: "P1", signed: false }] });
    expect(sent).not.toHaveProperty("gift");
    expect(sent.parcels[0]).not.toHaveProperty("fragile");
  });

  it("sends Yes, No and not provided as three different things", async () => {
    const sent = await submitted(() => {
      addParcels(3);
      const fragile = screen.getAllByLabelText(/^Fragile \(optional\)/);
      fireEvent.change(fragile[0]!, { target: { value: "yes" } });
      fireEvent.change(fragile[1]!, { target: { value: "no" } });
      // The third is chosen and then put back to "Not provided".
      fireEvent.change(fragile[2]!, { target: { value: "no" } });
      fireEvent.change(fragile[2]!, { target: { value: "" } });
      fireEvent.change(screen.getByLabelText(/^Gift \(optional\)/), { target: { value: "no" } });
    });
    expect(sent.gift).toBe(false);
    expect(sent.parcels).toEqual([
      { label: "P1", fragile: true, signed: false },
      { label: "P2", fragile: false, signed: false },
      { label: "P3", signed: false },
    ]);
  });
});

describe("optional Yes/No values of a synthetic customer (simulator and test examples)", () => {
  const FIELDS = customerFields(SCHEMA);
  let latest: Doc = {};
  function Harness({ start }: { start: Doc }) {
    const [value, setValue] = useState<Doc>(start);
    return (
      <CustomerForm
        fields={FIELDS}
        value={value}
        onChange={(next) => {
          latest = next;
          setValue(next);
        }}
        idPrefix="t"
      />
    );
  }

  it("keeps a missing value missing when an entry is added and edited", () => {
    render(<Harness start={{ insured: true, parcels: [] }} />);
    fireEvent.click(screen.getByRole("button", { name: /Add parcel/i }));
    fireEvent.change(screen.getByLabelText(/^Label/), { target: { value: "One" } });
    expect(latest.parcels).toEqual([{ label: "One", signed: false }]);
    const fragile = () => screen.getByLabelText(/^Fragile \(optional\)/);
    expect(fragile()).toHaveValue("");
    fireEvent.change(fragile(), { target: { value: "no" } });
    expect(latest.parcels).toEqual([{ label: "One", fragile: false, signed: false }]);
    expect(fragile()).toHaveValue("no");
    fireEvent.change(fragile(), { target: { value: "yes" } });
    expect(latest.parcels).toEqual([{ label: "One", fragile: true, signed: false }]);
    fireEvent.change(fragile(), { target: { value: "" } });
    expect(latest.parcels).toEqual([{ label: "One", signed: false }]);
    expect(fragile()).toHaveValue("");
  });

  it("shows a saved example as it was saved: Yes, No or not provided", () => {
    render(
      <Harness
        start={{
          insured: false,
          parcels: [
            { label: "A", fragile: true, signed: true },
            { label: "B", fragile: false, signed: true },
            { label: "C", signed: true },
          ],
        }}
      />,
    );
    expect(screen.getAllByLabelText(/^Fragile \(optional\)/).map((el) => el)).toHaveLength(3);
    const values = screen
      .getAllByLabelText(/^Fragile \(optional\)/)
      .map((el) => (el as HTMLSelectElement).value);
    expect(values).toEqual(["yes", "no", ""]);
    // Editing another value of the third entry does not invent an answer for it.
    fireEvent.change(screen.getAllByLabelText(/^Label/)[2]!, { target: { value: "C2" } });
    expect((latest.parcels as Doc[])[2]).toEqual({ label: "C2", signed: true });
    expect((latest.parcels as Doc[])[1]).toEqual({ label: "B", fragile: false, signed: true });
  });
});

describe("a published survey version that is on hold", () => {
  it("keeps its published status and adds the hold beside it", () => {
    const { unmount } = render(<VersionStatusPill state="ACTIVE" availability="ON_HOLD" />);
    expect(screen.getByText("Live")).toBeInTheDocument();
    expect(screen.getByText("On hold · not in use")).toBeInTheDocument();
    unmount();
    render(<VersionStatusPill state="SUPERSEDED" availability="ON_HOLD" />);
    expect(screen.getByText("Replaced")).toBeInTheDocument();
    expect(screen.getByText("On hold · not in use")).toBeInTheDocument();
  });

  it("says nothing about a hold when there is none, or for a version never published", () => {
    for (const [state, availability] of [
      ["ACTIVE", "AVAILABLE"],
      ["ACTIVE", undefined],
      ["DRAFT", "ON_HOLD"],
      ["WITHDRAWN", "WITHDRAWN"],
    ] as const) {
      const { unmount } = render(<VersionStatusPill state={state} availability={availability} />);
      expect(screen.queryByText(/On hold/)).not.toBeInTheDocument();
      unmount();
    }
  });

  it("is described as live and on hold where it cannot be edited", () => {
    const { unmount } = render(
      <ReadOnlyBanner state="ACTIVE" versionNo={2} availability="ON_HOLD" />,
    );
    expect(
      screen.getByText("Version 2 is live, currently on hold, and cannot be edited."),
    ).toBeInTheDocument();
    unmount();
    render(<ReadOnlyBanner state="ACTIVE" versionNo={2} availability="AVAILABLE" />);
    expect(screen.getByText("Version 2 is live and cannot be edited.")).toBeInTheDocument();
  });
});
