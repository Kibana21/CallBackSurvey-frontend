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
  return { status: res.status, data };
}
