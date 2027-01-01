import { Lock } from "lucide-react";
import { Tag } from "./ui/status";

// Generic, schema-driven rendering of versioned business context (ADR-017): sections, labels,
// classification and masking come entirely from the API payload (AC-F003-013).

export type ContextField = {
  pointer: string;
  label: string;
  classification: string;
  masked?: boolean;
  value?: unknown;
};

function humanise(segment: string): string {
  const s = segment.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Section from the pointer's parent path: /a/b/c -> "A › B". */
export function sectionFor(pointer: string): string {
  if (pointer === "/phone_number") return "Contact";
  const parts = pointer
    .split("/")
    .filter(Boolean)
    .slice(0, -1)
    .filter((p) => !/^\d+$/.test(p));
  return parts.length ? parts.map(humanise).join(" › ") : "General";
}

function show(value: unknown): string {
  if (Array.isArray(value)) return value.map(show).join(", ");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (value === null || value === undefined) return "Not provided";
  return String(value); // decimal strings are shown verbatim
}

export function ContextFields({ fields, caption }: { fields: ContextField[]; caption: string }) {
  if (fields.length === 0)
    return (
      <p className="m-0 px-5 pb-4 text-[13px] text-ink-secondary">
        No context fields were supplied.
      </p>
    );
  const groups: { title: string; items: ContextField[] }[] = [];
  for (const f of fields) {
    const title = sectionFor(f.pointer);
    const g = groups.find((x) => x.title === title);
    if (g) g.items.push(f);
    else groups.push({ title, items: [f] });
  }
  return (
    <div className="flex flex-col gap-4" aria-label={caption} role="group">
      {groups.map((g) => (
        <div key={g.title} className="flex flex-col gap-1">
          <h3 className="m-0 px-5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
            {g.title}
          </h3>
          <table className="w-full border-separate border-spacing-0 text-[13.5px]">
            <caption className="sr-only">
              {caption}: {g.title}
            </caption>
            <tbody>
              {g.items.map((f) => (
                <tr key={f.pointer}>
                  <th
                    scope="row"
                    className="w-[40%] border-b border-line-soft px-5 py-2.5 text-left font-medium text-ink-2"
                  >
                    {f.label}
                  </th>
                  <td className="border-b border-line-soft px-5 py-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                      {f.masked ? (
                        <span className="inline-flex items-center gap-1.5 text-ink-secondary">
                          <Lock aria-hidden="true" className="size-3.5 text-ink-muted" />
                          Protected
                        </span>
                      ) : (
                        <span className="min-w-0 break-words font-medium">{show(f.value)}</span>
                      )}
                      <Tag>{f.classification}</Tag>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
