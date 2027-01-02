"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const TIME = { hour: "2-digit", minute: "2-digit", hour12: false } as const;

function inZone(at: Date): string {
  const today = new Date();
  const sameDay = at.toDateString() === today.toDateString();
  const day = sameDay
    ? "Today"
    : at.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const zone =
    new Intl.DateTimeFormat("en-GB", { timeZoneName: "short" })
      .formatToParts(at)
      .find((p) => p.type === "timeZoneName")?.value ?? "";
  return `${day}, ${at.toLocaleTimeString("en-GB", TIME)}${zone ? ` ${zone}` : ""}`;
}

/**
 * A moment as a person reads it (design-system §4.4 `ui/local-time`): in the reader's own time
 * zone, with the zone named, once the page is in the browser; in UTC, marked "UTC", before that
 * and whenever the browser cannot say. The exact UTC instant is always the element's `dateTime`
 * and its title, so the stored value is never hidden. Nothing is computed from it.
 */
export function LocalTime({ value }: { value: string | null | undefined }) {
  const local = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  if (!value) return <span>—</span>;
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return <span>{value}</span>;
  const utc = `${at.toISOString().slice(0, 16).replace("T", " ")} UTC`;
  return (
    <time dateTime={at.toISOString()} title={utc}>
      {local ? inZone(at) : utc}
    </time>
  );
}
