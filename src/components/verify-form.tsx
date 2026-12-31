"use client";

import { useState, type FormEvent } from "react";
import { problemMessage } from "@/lib/problems";
import { bffPost, useCsrf } from "./csrf";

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
      <form onSubmit={onSubmit} noValidate className="filters">
        <label>
          From sequence <input name="from_sequence" inputMode="numeric" />
        </label>
        <label>
          To sequence <input name="to_sequence" inputMode="numeric" />
        </label>
        <button type="submit" disabled={busy}>
          {busy ? "Verifying…" : "Verify chain"}
        </button>
      </form>
      {error && (
        <p role="alert" className="status status-error">
          {error}
        </p>
      )}
      <div aria-live="polite">
        {result && (
          <dl className="details" data-testid="verification-result">
            <dt>Result</dt>
            <dd>
              <strong>{result.status}</strong>
            </dd>
            <dt>Checked</dt>
            <dd>
              {result.checked_count} events ({result.from_sequence}–{result.to_sequence})
            </dd>
            {result.status === "BROKEN" && (
              <>
                <dt>First broken sequence</dt>
                <dd>
                  {result.first_broken_sequence} ({result.failure_reason})
                </dd>
              </>
            )}
            <dt>Latest checkpoint</dt>
            <dd>
              {result.latest_checkpoint_sequence ?? "none"} — anchored:{" "}
              {result.latest_checkpoint_anchored
                ? "yes"
                : "no (independent anchoring is a production requirement)"}
            </dd>
          </dl>
        )}
      </div>
    </>
  );
}
