"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { problemMessage } from "@/lib/problems";
import { bffPost, useCsrf } from "./csrf";

import { ROLES } from "@/lib/roles";

export { ROLES };
const MARKET = /^[A-Z]{2}$/;
const CODE = /^[A-Z][A-Z0-9_]{0,63}$/;

export type GrantErrors = Partial<
  Record<
    "principal_ref" | "role_code" | "markets" | "programs" | "sources" | "reason" | "expires_at",
    string
  >
>;

function codes(raw: string): string[] | null {
  const list = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return list.length ? list : null;
}

export function validateGrant(v: Record<string, string>, now: Date = new Date()): GrantErrors {
  const e: GrantErrors = {};
  if (!v.principal_ref?.trim()) e.principal_ref = "Enter the principal reference.";
  else if (v.principal_ref.length > 256) e.principal_ref = "Use at most 256 characters.";
  if (!ROLES.includes(v.role_code as (typeof ROLES)[number])) e.role_code = "Choose a role.";
  if (codes(v.markets ?? "")?.some((c) => !MARKET.test(c)))
    e.markets = "Markets must be 2-letter uppercase codes, comma-separated.";
  if (codes(v.programs ?? "")?.some((c) => !CODE.test(c)))
    e.programs = "Program codes must be uppercase codes.";
  if (codes(v.sources ?? "")?.some((c) => !CODE.test(c)))
    e.sources = "Source codes must be uppercase codes.";
  if (!v.reason?.trim()) e.reason = "Enter a reason.";
  else if (v.reason.length > 500) e.reason = "Use at most 500 characters.";
  if (v.expires_at && !(new Date(v.expires_at) > now))
    e.expires_at = "Expiry must be in the future.";
  return e;
}

export function GrantForm({ organisationCode }: { organisationCode: string }) {
  const csrf = useCsrf();
  const router = useRouter();
  const [errors, setErrors] = useState<GrantErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const v = Object.fromEntries(new FormData(ev.currentTarget)) as Record<string, string>;
    const errs = validateGrant(v);
    setErrors(errs);
    setProblem(null);
    if (Object.keys(errs).length) return;
    setBusy(true);
    const { status, data } = await bffPost("/bff/role-assignments", csrf, {
      principal_type: v.principal_type === "GROUP" ? "GROUP" : "USER",
      principal_ref: v.principal_ref!.trim(),
      role_code: v.role_code,
      scope: {
        organisation_code: organisationCode,
        market_codes: codes(v.markets ?? ""),
        program_codes: codes(v.programs ?? ""),
        source_codes: codes(v.sources ?? ""),
      },
      reason: v.reason!.trim(),
      expires_at: v.expires_at ? new Date(v.expires_at).toISOString() : null,
    });
    setBusy(false);
    if (status === 201 && typeof data.assignment_id === "string") {
      router.push(`/admin/access/assignments/${data.assignment_id}`);
      return;
    }
    setProblem(problemMessage(typeof data.code === "string" ? data.code : undefined));
  }

  const err = (k: keyof GrantErrors) =>
    errors[k] && (
      <span id={`${k}-error`} className="field-error">
        {errors[k]}
      </span>
    );
  const describedBy = (k: keyof GrantErrors) => (errors[k] ? `${k}-error` : undefined);
  return (
    <form onSubmit={onSubmit} noValidate aria-describedby={problem ? "form-problem" : undefined}>
      {problem && (
        <p id="form-problem" role="alert" className="status status-error">
          {problem}
        </p>
      )}
      <fieldset>
        <legend>Principal</legend>
        <label>
          <input type="radio" name="principal_type" value="USER" defaultChecked /> User
        </label>
        <label>
          <input type="radio" name="principal_type" value="GROUP" /> Group
        </label>
        <label htmlFor="principal_ref">Principal reference (IdP subject or group ID)</label>
        <input
          id="principal_ref"
          name="principal_ref"
          aria-invalid={!!errors.principal_ref}
          aria-describedby={describedBy("principal_ref")}
        />
        {err("principal_ref")}
      </fieldset>
      <label htmlFor="role_code">Role</label>
      <select
        id="role_code"
        name="role_code"
        defaultValue=""
        aria-invalid={!!errors.role_code}
        aria-describedby={describedBy("role_code")}
      >
        <option value="" disabled>
          Choose a role
        </option>
        {ROLES.map((r) => (
          <option key={r}>{r}</option>
        ))}
      </select>
      {err("role_code")}
      <fieldset>
        <legend>Scope (organisation {organisationCode}; leave blank for all)</legend>
        <label htmlFor="markets">Markets</label>
        <input
          id="markets"
          name="markets"
          placeholder="e.g. SG"
          aria-invalid={!!errors.markets}
          aria-describedby={describedBy("markets")}
        />
        {err("markets")}
        <label htmlFor="programs">Programs</label>
        <input
          id="programs"
          name="programs"
          aria-invalid={!!errors.programs}
          aria-describedby={describedBy("programs")}
        />
        {err("programs")}
        <label htmlFor="sources">Sources</label>
        <input
          id="sources"
          name="sources"
          aria-invalid={!!errors.sources}
          aria-describedby={describedBy("sources")}
        />
        {err("sources")}
      </fieldset>
      <label htmlFor="reason">Reason</label>
      <textarea
        id="reason"
        name="reason"
        maxLength={500}
        aria-invalid={!!errors.reason}
        aria-describedby={describedBy("reason")}
      />
      {err("reason")}
      <label htmlFor="expires_at">Expiry (optional)</label>
      <input
        id="expires_at"
        name="expires_at"
        type="datetime-local"
        aria-invalid={!!errors.expires_at}
        aria-describedby={describedBy("expires_at")}
      />
      {err("expires_at")}
      <button type="submit" disabled={busy}>
        {busy ? "Granting…" : "Grant role"}
      </button>
    </form>
  );
}
