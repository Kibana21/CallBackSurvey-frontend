import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { components } from "@/lib/api/schema";
import { backend } from "./backend";
import { getSession, type ActiveSession } from "./session";

export type Me = components["schemas"]["Principal"];

export async function requireSession(): Promise<ActiveSession> {
  const session = await getSession();
  if (!session) {
    const path = (await headers()).get("x-pathname") ?? "/";
    redirect(`/signin?returnTo=${encodeURIComponent(path)}`);
  }
  return session;
}

export async function loadMe(session: ActiveSession): Promise<Me> {
  const { data, response } = await backend(session.accessToken).GET("/api/v1/me");
  if (response.status === 401) redirect("/signin?error=session_expired");
  if (!data) throw new Error(`DEPENDENCY_UNAVAILABLE:${response.status}`);
  return data;
}

/** Map backend status codes to the right page outcome. */
export function handleStatus(status: number): void {
  if (status === 401) redirect("/signin?error=session_expired");
  if (status === 403) redirect("/forbidden");
}
