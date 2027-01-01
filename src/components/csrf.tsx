"use client";

import { createContext, useContext, type ReactNode } from "react";

const CsrfContext = createContext<string>("");

export function CsrfProvider({ token, children }: { token: string; children: ReactNode }) {
  return <CsrfContext.Provider value={token}>{children}</CsrfContext.Provider>;
}

export function useCsrf(): string {
  return useContext(CsrfContext);
}

/** POST JSON to a BFF route with the anti-CSRF header (AC-F001-022). */
export async function bffPost(
  path: string,
  csrf: string,
  body: unknown,
): Promise<{ status: number; data: Record<string, unknown> }> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json", "x-csrf-token": csrf },
    body: JSON.stringify(body),
    credentials: "same-origin",
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.status === 429) {
    // The service asked this person to slow down. Say so, with the wait it gave; the request is
    // not sent again for them.
    data.code = "RATE_LIMITED";
    const wait = Number.parseInt(res.headers.get("retry-after") ?? "", 10);
    if (Number.isFinite(wait)) data.retry_after_seconds = wait;
  }
  return { status: res.status, data };
}
