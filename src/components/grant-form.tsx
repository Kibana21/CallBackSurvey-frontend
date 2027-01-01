"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { problemMessage } from "@/lib/problems";
import { bffPost, useCsrf } from "./csrf";
import { Button } from "./ui/button";
import { Card, SectionLabel } from "./ui/card";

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
  const label = "text-[12.5px] font-medium text-ink-2";
  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-describedby={problem ? "form-problem" : undefined}
      className="flex max-w-3xl flex-col gap-5"
    >
      {problem && (
        <div
          id="form-problem"
          role="alert"
          className="rounded-[10px] border border-danger-line bg-danger-soft px-3.5 py-3 text-[13px] font-medium text-danger-deep"
        >
          {problem}
        </div>
      )}
      <Card className="flex flex-col gap-4 p-5">
        <SectionLabel>Principal</SectionLabel>
        <fieldset className="m-0 flex gap-5 border-0 p-0">
          <legend className="sr-only">Principal type</legend>
          <label className="flex items-center gap-2 text-[13.5px]">
            <input
              type="radio"
              name="principal_type"
              value="USER"
              defaultChecked
              className="check"
            />{" "}
            User
          </label>
          <label className="flex items-center gap-2 text-[13.5px]">
            <input type="radio" name="principal_type" value="GROUP" className="check" /> Group
          </label>
        </fieldset>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="principal_ref" className={label}>
            Principal reference (IdP subject or group ID)
          </label>
          <input
            id="principal_ref"
            name="principal_ref"
            className="control"
            aria-invalid={!!errors.principal_ref}
            aria-describedby={describedBy("principal_ref")}
          />
          {err("principal_ref")}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="role_code" className={label}>
            Role
          </label>
          <select
            id="role_code"
            name="role_code"
            defaultValue=""
            className="control"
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
        </div>
      </Card>
      <Card className="flex flex-col gap-4 p-5">
        <SectionLabel>Scope (organisation {organisationCode}; leave blank for all)</SectionLabel>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {(
            [
              ["markets", "Markets", "e.g. SG"],
              ["programs", "Programs", ""],
              ["sources", "Sources", ""],
            ] as const
          ).map(([k, l, ph]) => (
            <div key={k} className="flex flex-col gap-1.5">
              <label htmlFor={k} className={label}>
                {l}
              </label>
              <input
                id={k}
                name={k}
                placeholder={ph}
                className="control"
                aria-invalid={!!errors[k]}
                aria-describedby={describedBy(k)}
              />
              {err(k)}
            </div>
          ))}
        </div>
      </Card>
      <Card className="flex flex-col gap-4 p-5">
        <SectionLabel>Justification</SectionLabel>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="reason" className={label}>
            Reason
          </label>
          <textarea
            id="reason"
            name="reason"
            maxLength={500}
            className="control"
            aria-invalid={!!errors.reason}
            aria-describedby={describedBy("reason")}
          />
          {err("reason")}
        </div>
        <div className="flex max-w-xs flex-col gap-1.5">
          <label htmlFor="expires_at" className={label}>
            Expiry (optional)
          </label>
          <input
            id="expires_at"
            name="expires_at"
            type="datetime-local"
            className="control"
            aria-invalid={!!errors.expires_at}
            aria-describedby={describedBy("expires_at")}
          />
          {err("expires_at")}
        </div>
      </Card>
      <div className="flex justify-end">
        <Button type="submit" disabled={busy}>
          {busy ? "Granting…" : "Grant role"}
        </Button>
      </div>
    </form>
  );
}
