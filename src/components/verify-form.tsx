"use client";

import { ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { problemMessage } from "@/lib/problems";
import { bffPost, useCsrf } from "./csrf";
import { Button } from "./ui/button";
import { Card, CardHeader } from "./ui/card";
import { Callout } from "./ui/feedback";
import { Field } from "./ui/field";
import { DetailItem, DetailList } from "./ui/page";
import { StatusPill } from "./ui/status";

type Result = {
  status: string;
  checked_count: number;
  from_sequence: number;
  to_sequence: number;
  first_broken_sequence: number | null;
  failure_reason: string | null;
  latest_checkpoint_sequence: number | null;
  latest_checkpoint_anchored: boolean;
};

export function VerifyForm() {
  const csrf = useCsrf();
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const f = new FormData(ev.currentTarget);
    const from = String(f.get("from_sequence") ?? "").trim();
    const to = String(f.get("to_sequence") ?? "").trim();
    if ((from && !/^\d+$/.test(from)) || (to && !/^\d+$/.test(to)))
      return setError("Sequences must be whole numbers.");
    setBusy(true);
    setError(null);
    const { status, data } = await bffPost("/bff/audit-verifications", csrf, {
      ...(from ? { from_sequence: Number(from) } : {}),
      ...(to ? { to_sequence: Number(to) } : {}),
    });
    setBusy(false);
    if (status === 200) setResult(data as unknown as Result);
    else setError(problemMessage(typeof data.code === "string" ? data.code : undefined));
  }

  return (
    <>
      <Card>
        <form
          onSubmit={onSubmit}
          noValidate
          className="grid grid-cols-1 items-end gap-3 p-4 sm:grid-cols-[1fr_1fr_auto]"
        >
          <Field id="from_sequence" label="From sequence" hint="Leave blank for the start">
            <input
              id="from_sequence"
              name="from_sequence"
              inputMode="numeric"
              className="control"
            />
          </Field>
          <Field id="to_sequence" label="To sequence" hint="Leave blank for the latest">
            <input id="to_sequence" name="to_sequence" inputMode="numeric" className="control" />
          </Field>
          <Button type="submit" disabled={busy} className="sm:mb-[22px]">
            <ShieldCheck aria-hidden="true" />
            {busy ? "Verifying…" : "Verify chain"}
          </Button>
        </form>
      </Card>
      {error && <Callout kind="error">{error}</Callout>}
      <div aria-live="polite">
        {result && (
          <Card className="flex flex-col gap-4 p-5" data-testid="verification-result">
            <CardHeader
              title="Verification result"
              actions={
                <StatusPill tone={result.status === "VALID" ? "success" : "danger"}>
                  <strong>{result.status}</strong>
                </StatusPill>
              }
            />
            <DetailList>
              <DetailItem label="Checked">
                {result.checked_count} events ({result.from_sequence}–{result.to_sequence})
              </DetailItem>
              {result.status === "BROKEN" && (
                <DetailItem label="First broken sequence">
                  {result.first_broken_sequence} ({result.failure_reason})
                </DetailItem>
              )}
              <DetailItem label="Latest checkpoint">
                {result.latest_checkpoint_sequence ?? "none"} — anchored:{" "}
                {result.latest_checkpoint_anchored
                  ? "yes"
                  : "no (independent anchoring is a production requirement)"}
              </DetailItem>
            </DetailList>
          </Card>
        )}
      </div>
    </>
  );
}
