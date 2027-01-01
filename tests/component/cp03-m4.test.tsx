// Covers (component level, owner decisions at the close of Milestone 3): decision 3.8 (a
// synthetic customer's repeating groups can be added, edited and removed with the shared entry
// form; optional values and the whole list may be left out; the size limit is applied; nothing
// in the form knows a particular program) and AC-F005-027 (the form used by the simulator and by
// test examples).
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { CustomerForm } from "@/components/customer-form";
import { customerFields } from "@/lib/conditions";
import type { Doc } from "@/lib/customer";

// A synthetic program that is neither of the demonstration programs.
const SCHEMA = {
  type: "object",
  properties: {
    order: {
      type: "object",
      title: "Order",
      properties: {
        channel: {
          type: "string",
          title: "Channel",
          enum: ["SHOP", "WEB"],
          "x-classification": "INTERNAL",
        },
        parcels: {
          type: "array",
          title: "Parcels",
          maxItems: 2,
          items: {
            type: "object",
            title: "Parcel",
            properties: {
              label: {
                type: "string",
                title: "Label",
                maxLength: 20,
                "x-classification": "INTERNAL",
              },
              value: {
                type: "string",
                title: "Declared value",
                pattern: "^[0-9]{1,9}(\\.[0-9]{1,2})?$",
                "x-value-type": "decimal",
                "x-classification": "INTERNAL",
              },
              fragile: { type: "boolean", title: "Fragile", "x-classification": "INTERNAL" },
            },
            required: ["label"],
          },
        },
      },
      required: ["channel"],
    },
  },
  required: ["order"],
};
const FIELDS = customerFields(SCHEMA);

// The customer as the form last reported it.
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
function show(start: Doc) {
  latest = start;
  render(<Harness start={start} />);
}
const parcels = () => (latest.order as { parcels?: unknown }).parcels;

describe("a synthetic customer's repeating group", () => {
  it("is left out until provided, then entries are added, edited and removed", () => {
    show({ order: { channel: "SHOP" } });
    // Optional list: not provided is different from an empty list.
    const provided = screen.getByRole("checkbox", { name: /Parcels provided/ });
    expect(provided).not.toBeChecked();
    expect(parcels()).toBeUndefined();
    expect(screen.queryByRole("button", { name: /Add parcel/i })).not.toBeInTheDocument();
    fireEvent.click(provided);
    expect(parcels()).toEqual([]);

    // Add two entries; the program allows at most two.
    fireEvent.click(screen.getByRole("button", { name: /Add parcel/i }));
    fireEvent.click(screen.getByRole("button", { name: /Add parcel/i }));
    expect(screen.queryByRole("button", { name: /Add parcel/i })).not.toBeInTheDocument();
    expect(screen.getByText(/2 of at most 2/)).toBeInTheDocument();

    // Edit: a required value, a decimal kept exactly as typed, an optional value left empty.
    const labels = screen.getAllByLabelText(/^Label/);
    fireEvent.change(labels[0]!, { target: { value: "First" } });
    fireEvent.change(labels[1]!, { target: { value: "Second" } });
    const values = screen.getAllByLabelText(/^Declared value/);
    fireEvent.change(values[0]!, { target: { value: "500000.00" } });
    expect(parcels()).toEqual([{ label: "First", value: "500000.00" }, { label: "Second" }]);
    expect(typeof (parcels() as { value: unknown }[])[0]!.value).toBe("string");

    // Clearing an optional value leaves it out again ("not provided").
    fireEvent.change(screen.getAllByLabelText(/^Declared value/)[0]!, { target: { value: "" } });
    expect((parcels() as object[])[0]).toEqual({ label: "First" });

    // Remove the first entry; the other keeps its content.
    fireEvent.click(screen.getByRole("button", { name: "Remove Parcel 1" }));
    expect(parcels()).toEqual([{ label: "Second" }]);
    expect(screen.getByRole("button", { name: /Add parcel/i })).toBeInTheDocument();

    // Remove the last: an empty list, which is still a provided value.
    fireEvent.click(screen.getByRole("button", { name: "Remove Parcel 1" }));
    expect(parcels()).toEqual([]);
    // Leave the list out altogether.
    fireEvent.click(screen.getByRole("checkbox", { name: /Parcels provided/ }));
    expect(parcels()).toBeUndefined();
    expect(latest).toEqual({ order: { channel: "SHOP" } });
  });

  it("shows the entries of a saved example and edits them in place", () => {
    show({ order: { channel: "WEB", parcels: [{ label: "Kept", value: "12.50" }] } });
    expect(screen.getByRole("checkbox", { name: /Parcels provided/ })).toBeChecked();
    const group = screen.getByRole("group", { name: /Parcels \(1 of at most 2\)/ });
    expect(within(group).getByLabelText(/^Label/)).toHaveValue("Kept");
    expect(within(group).getByLabelText(/^Declared value/)).toHaveValue("12.50");
    fireEvent.change(within(group).getByLabelText(/^Declared value/), {
      target: { value: "13.00" },
    });
    expect(parcels()).toEqual([{ label: "Kept", value: "13.00" }]);
    // Single fields of the same customer are untouched by editing the list.
    expect(screen.getByLabelText("Channel")).toHaveValue("WEB");
  });
});
