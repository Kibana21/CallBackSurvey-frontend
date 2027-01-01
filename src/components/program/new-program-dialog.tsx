"use client";

import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { bffPost, useCsrf } from "@/components/csrf";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { problemMessage } from "@/lib/problems";

/** The program code is generated from the name; authors never have to invent one (§11.1). */
export function programCode(name: string): string {
  return name
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/^[^A-Z]+/, "")
    .slice(0, 64);
}

export function NewProgramDialog({ markets }: { markets: string[] }) {
  const csrf = useCsrf();
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(ev: FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    const form = new FormData(ev.currentTarget);
    const title = String(form.get("title") ?? "").trim();
    const market = String(form.get("market_code") ?? "")
      .trim()
      .toUpperCase();
    const code = programCode(title);
    if (!title || !code) return setError("Enter a name for the program.");
    if (!/^[A-Z]{2}$/.test(market)) return setError("Enter the market as two letters.");
    setBusy(true);
    const { status, data } = await bffPost("/bff/programs", csrf, {
      program_code: code,
      market_code: market,
      title,
    });
    setBusy(false);
    if (status === 201 && typeof data.program_id === "string") {
      dialog.current?.close();
      router.push(`/setup/programs/${data.program_id}`);
      router.refresh();
      return;
    }
    setError(
      data.code === "CONFLICT"
        ? "A program with this name already exists in that market."
        : data.code === "NOT_FOUND"
          ? "You cannot set up programs in that market."
          : problemMessage(typeof data.code === "string" ? data.code : undefined),
    );
  }

  return (
    <>
      <Button
        type="button"
        onClick={() => {
          setError(null);
          dialog.current?.showModal();
        }}
      >
        <Plus aria-hidden="true" />
        New program
      </Button>
      <Dialog
        dialogRef={dialog}
        titleId="new-program-title"
        title="New program"
        description="A program is a kind of callback and the customer fields a sending system provides for it. It starts as a test-only draft."
        error={error}
        onSubmit={onSubmit}
        actions={
          <>
            <Button type="button" variant="secondary" onClick={() => dialog.current?.close()}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Creating…" : "Create program"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-1.5">
          <label htmlFor="np-title" className="text-small font-medium text-ink-2">
            Program name
          </label>
          <input id="np-title" name="title" maxLength={120} required className="control" />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="np-market" className="text-small font-medium text-ink-2">
            Market
          </label>
          {markets.length > 0 ? (
            <select id="np-market" name="market_code" className="control" defaultValue={markets[0]}>
              {markets.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          ) : (
            <input id="np-market" name="market_code" maxLength={2} required className="control" />
          )}
        </div>
      </Dialog>
    </>
  );
}
