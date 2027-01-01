"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { problemMessage } from "@/lib/problems";
import {
  initialValue,
  serverErrors,
  setAt,
  toDocument,
  validateDocument,
  type FieldErrors,
  type FormValue,
  type JsonValue,
  type ObjectNode,
} from "@/lib/schema-form";
import { bffPost, useCsrf } from "./csrf";
import { SchemaFields } from "./schema-fields";
import { Button } from "./ui/button";
import { Card, SectionLabel } from "./ui/card";
import { Callout } from "./ui/feedback";

export type IntakeProgram = {
  program_code: string;
  market_code: string;
  title: string;
  version_no: number;
  input_schema: ObjectNode;
  eligible_source_codes: string[];
};

const REFERENCE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const PHONE = /^\+[1-9][0-9]{7,14}$/;

/** Manual synthetic intake: the form is generated from the program's input schema (ADR-017). */
export function IntakeForm({ programs }: { programs: IntakeProgram[] }) {
  const csrf = useCsrf();
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const program = programs[index]!;
  const [value, setValue] = useState<FormValue>(() => initialValue(program.input_schema));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = useMemo(() => `${program.program_code}/${program.market_code}`, [program]);

  function choose(i: number) {
    setIndex(i);
    setValue(initialValue(programs[i]!.input_schema));
    setErrors({});
    setProblem(null);
  }

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = new FormData(ev.currentTarget);
    const reference = String(form.get("external_reference_id") ?? "").trim();
    const phone = String(form.get("phone_number") ?? "").trim();
    const source = String(form.get("source_code") ?? "");
    const variables = toDocument(program.input_schema, value, true) as FormValue;
    const errs = validateDocument(program.input_schema, variables);
    if (!REFERENCE.test(reference))
      errs["#reference"] = "Use an opaque reference (letters, digits, . _ : -), no personal data.";
    if (phone && !PHONE.test(phone))
      errs["#phone"] = "Use E.164, e.g. +6580000000 (synthetic only).";
    setErrors(errs);
    setProblem(null);
    if (Object.keys(errs).length) {
      setProblem("Some fields need attention.");
      return;
    }
    setBusy(true);
    const { status, data } = await bffPost("/bff/manual-callback-requests", csrf, {
      source_code: source,
      external_reference_id: reference,
      program_code: program.program_code,
      market_code: program.market_code,
      ...(phone ? { phone_number: phone } : {}),
      variables,
    });
    setBusy(false);
    if ((status === 201 || status === 200) && typeof data.case_id === "string") {
      router.push(`/cases/${data.case_id}${status === 200 ? "?replayed=1" : ""}`);
      return;
    }
    const list = Array.isArray(data.errors)
      ? (data.errors as { pointer: string; code: string }[])
      : [];
    setErrors(serverErrors(list));
    setProblem(problemMessage(typeof data.code === "string" ? data.code : undefined));
  }

  const label = "text-[12.5px] font-medium text-ink-2";
  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-describedby={problem ? "intake-problem" : undefined}
      className="flex max-w-4xl flex-col gap-5"
    >
      {problem && (
        <div
          id="intake-problem"
          role="alert"
          className="rounded-[10px] border border-danger-line bg-danger-soft px-3.5 py-3 text-[13px] font-medium text-danger-deep"
        >
          {problem}
        </div>
      )}
      <Callout kind="warning" role="note">
        Synthetic data only. Never enter real customer information.
      </Callout>
      <Card className="flex flex-col gap-4 p-5">
        <SectionLabel>Request</SectionLabel>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-1.5 md:col-span-2">
            <label htmlFor="program" className={label}>
              Program
            </label>
            <select
              id="program"
              className="control"
              value={index}
              onChange={(e) => choose(Number(e.target.value))}
            >
              {programs.map((p, i) => (
                <option key={`${p.program_code}/${p.market_code}`} value={i}>
                  {p.title} ({p.program_code} · {p.market_code} · v{p.version_no})
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="source_code" className={label}>
              Manual source
            </label>
            <select id="source_code" name="source_code" key={`src-${key}`} className="control">
              {program.eligible_source_codes.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="external_reference_id" className={label}>
              External reference (required)
            </label>
            <input
              id="external_reference_id"
              name="external_reference_id"
              maxLength={128}
              required
              autoComplete="off"
              className="control font-mono"
              aria-invalid={!!errors["#reference"]}
              aria-describedby={errors["#reference"] ? "reference-error" : "reference-hint"}
            />
            {errors["#reference"] ? (
              <span id="reference-error" className="field-error">
                {errors["#reference"]}
              </span>
            ) : (
              <span id="reference-hint" className="text-[12px] text-ink-muted">
                Opaque identifier from the source system; no personal data.
              </span>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="phone_number" className={label}>
              Phone number (optional, synthetic)
            </label>
            <input
              id="phone_number"
              name="phone_number"
              inputMode="tel"
              autoComplete="off"
              className="control"
              aria-invalid={!!errors["#phone"]}
              aria-describedby={errors["#phone"] ? "phone-error" : undefined}
            />
            {errors["#phone"] && (
              <span id="phone-error" className="field-error">
                {errors["#phone"]}
              </span>
            )}
          </div>
        </div>
      </Card>
      <Card className="flex flex-col gap-4 p-5">
        <fieldset
          key={key}
          className="m-0 grid min-w-0 grid-cols-1 gap-4 border-0 p-0 md:grid-cols-2"
        >
          <legend className="mb-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
            {program.input_schema.title}
          </legend>
          <SchemaFields
            node={program.input_schema}
            name="variables"
            pointer=""
            value={value}
            required
            errors={errors}
            path={[]}
            onChange={(path, v: JsonValue) => setValue((cur) => setAt(cur, path, v) as FormValue)}
          />
        </fieldset>
      </Card>
      <div className="flex justify-end">
        <Button type="submit" disabled={busy}>
          {busy ? "Submitting…" : "Submit synthetic callback request"}
        </Button>
      </div>
    </form>
  );
}
