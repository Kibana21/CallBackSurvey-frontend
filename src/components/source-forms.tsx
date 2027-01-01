"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { problemMessage } from "@/lib/problems";
import { bffPost, useCsrf } from "./csrf";
import { Button } from "./ui/button";
import { Card, SectionLabel } from "./ui/card";

const CODE = /^[A-Z][A-Z0-9_]{0,63}$/;
const GRANT = /^([A-Z][A-Z0-9_]{0,63})\/([A-Z]{2})$/;
export const SOURCE_REASONS = [
  "ONBOARDING",
  "CONFIGURATION_CHANGE",
  "OFFBOARDING",
  "SECURITY_INCIDENT",
  "SYNTHETIC_TEST_SETUP",
] as const;

export function parseGrants(raw: string): { program_code: string; market_code: string }[] | null {
  const parts = raw
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const out = [];
  for (const p of parts) {
    const m = GRANT.exec(p);
    if (!m) return null;
    out.push({ program_code: m[1]!, market_code: m[2]! });
  }
  return out;
}

function ReasonSelect({ id }: { id: string }) {
  return (
    <>
      <label htmlFor={id} className="text-[12.5px] font-medium text-ink-2">
        Reason
      </label>
      <select id={id} name="reason_code" defaultValue="SYNTHETIC_TEST_SETUP" className="control">
        {SOURCE_REASONS.map((r) => (
          <option key={r}>{r}</option>
        ))}
      </select>
    </>
  );
}

function useSubmit() {
  const csrf = useCsrf();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function send(
    path: string,
    body: unknown,
    ok: number,
    next?: (d: Record<string, unknown>) => string,
  ) {
    setBusy(true);
    setError(null);
    const { status, data } = await bffPost(path, csrf, body);
    setBusy(false);
    if (status === ok) {
      if (next) router.push(next(data));
      else router.refresh();
      return;
    }
    setError(problemMessage(typeof data.code === "string" ? data.code : undefined));
  }
  return { error, setError, busy, send };
}

export function RegisterSourceForm({ issuer }: { issuer: string }) {
  const { error, setError, busy, send } = useSubmit();
  const [type, setType] = useState<"API" | "MANUAL">("API");
  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.currentTarget)) as Record<string, string>;
    const code = (f.source_code ?? "").trim();
    const grants = parseGrants(f.grants ?? "");
    if (!CODE.test(code))
      return setError("Source code must be an uppercase code, e.g. SYNTH_SOURCE_X.");
    if (grants === null)
      return setError("Grants must be PROGRAM_CODE/MARKET entries, e.g. PROGRAM_CODE/SG.");
    if (type === "API" && !(f.client_id ?? "").trim())
      return setError("Enter the machine client id.");
    await send(
      "/bff/sources",
      {
        source_code: code,
        source_type: type,
        is_synthetic: true,
        identity_binding: type === "API" ? { issuer, client_id: f.client_id!.trim() } : null,
        program_grants: grants,
        reason_code: f.reason_code,
      },
      201,
      (d) => `/admin/sources/${String(d.source_id)}`,
    );
  }
  return (
    <form onSubmit={onSubmit} noValidate className="flex max-w-3xl flex-col gap-5">
      {error && (
        <p
          role="alert"
          className="m-0 rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-[13px] font-medium text-danger-deep"
        >
          {error}
        </p>
      )}
      <Card className="flex flex-col gap-4 p-5">
        <SectionLabel>Identity</SectionLabel>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="source_code" className="text-[12.5px] font-medium text-ink-2">
            Source code
          </label>
          <input
            id="source_code"
            name="source_code"
            maxLength={64}
            autoComplete="off"
            className="control font-mono"
            placeholder="e.g. SYNTH_SOURCE_X"
          />
        </div>
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-2 text-[12.5px] font-medium text-ink-2">Source type</legend>
          <label className="flex items-center gap-2.5 text-[13.5px]">
            <input
              type="radio"
              name="source_type"
              className="check"
              checked={type === "API"}
              onChange={() => setType("API")}
            />
            API (machine credential)
          </label>
          <label className="flex items-center gap-2.5 text-[13.5px]">
            <input
              type="radio"
              name="source_type"
              className="check"
              checked={type === "MANUAL"}
              onChange={() => setType("MANUAL")}
            />
            Manual (staff intake)
          </label>
        </fieldset>
        {type === "API" && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="client_id" className="text-[12.5px] font-medium text-ink-2">
              Machine client id (issuer {issuer})
            </label>
            <input
              id="client_id"
              name="client_id"
              maxLength={256}
              autoComplete="off"
              className="control font-mono"
            />
          </div>
        )}
      </Card>
      <Card className="flex flex-col gap-4 p-5">
        <SectionLabel>Access</SectionLabel>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="grants" className="text-[12.5px] font-medium text-ink-2">
            Program grants (PROGRAM_CODE/MARKET, comma-separated)
          </label>
          <input id="grants" name="grants" autoComplete="off" className="control font-mono" />
        </div>
        <div className="flex max-w-sm flex-col gap-1.5">
          <ReasonSelect id="register-reason" />
        </div>
      </Card>
      <div className="flex justify-end">
        <Button type="submit" disabled={busy}>
          {busy ? "Registering…" : "Register source"}
        </Button>
      </div>
    </form>
  );
}

export function SourceStatusForm({
  sourceId,
  active,
  rowVersion,
}: {
  sourceId: string;
  active: boolean;
  rowVersion: number;
}) {
  const { error, busy, send } = useSubmit();
  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const reason = String(new FormData(ev.currentTarget).get("reason_code"));
    await send(
      `/bff/sources/${sourceId}/status`,
      { active: !active, reason_code: reason, expected_row_version: rowVersion },
      200,
    );
  }
  return (
    <form onSubmit={onSubmit} noValidate aria-label="Source status" className="flex flex-col gap-3">
      {error && (
        <p
          role="alert"
          className="m-0 rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-[13px] font-medium text-danger-deep"
        >
          {error}
        </p>
      )}
      <div className="flex flex-col gap-1.5">
        <ReasonSelect id="status-reason" />
      </div>
      <div className="flex justify-end">
        <Button type="submit" variant={active ? "danger" : "secondary"} disabled={busy}>
          {active ? "Disable source" : "Enable source"}
        </Button>
      </div>
    </form>
  );
}

export function SourceGrantsForm({
  sourceId,
  grants,
  rowVersion,
}: {
  sourceId: string;
  grants: { program_code: string; market_code: string }[];
  rowVersion: number;
}) {
  const { error, setError, busy, send } = useSubmit();
  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const f = Object.fromEntries(new FormData(ev.currentTarget)) as Record<string, string>;
    const parsed = parseGrants(f.grants ?? "");
    if (parsed === null) return setError("Grants must be PROGRAM_CODE/MARKET entries.");
    await send(
      `/bff/sources/${sourceId}/program-grants`,
      { program_grants: parsed, reason_code: f.reason_code, expected_row_version: rowVersion },
      200,
    );
  }
  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-label="Program grants"
      className="flex flex-col gap-3"
    >
      {error && (
        <p
          role="alert"
          className="m-0 rounded-lg border border-danger-line bg-danger-soft px-3 py-2 text-[13px] font-medium text-danger-deep"
        >
          {error}
        </p>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="edit-grants" className="text-[12.5px] font-medium text-ink-2">
          Program grants (PROGRAM_CODE/MARKET)
        </label>
        <input
          id="edit-grants"
          name="grants"
          defaultValue={grants.map((g) => `${g.program_code}/${g.market_code}`).join(", ")}
          autoComplete="off"
          className="control font-mono"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <ReasonSelect id="grants-reason" />
      </div>
      <div className="flex justify-end">
        <Button type="submit" variant="secondary" disabled={busy}>
          Save grants
        </Button>
      </div>
    </form>
  );
}
