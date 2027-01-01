import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { components } from "@/lib/api/schema";
import { backend } from "./backend";
import { rememberPerson } from "./people";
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

// The layout and the page both need the signed-in person. Within one page load the answer is
// the same, so it is asked for once (React's per-request cache; nothing is kept between loads).
const meFor = cache(async (accessToken: string): Promise<Me> => {
  const { data, response } = await backend(accessToken).GET("/api/v1/me");
  if (response.status === 401) redirect("/signin?error=session_expired");
  if (!data) throw new Error(`DEPENDENCY_UNAVAILABLE:${response.status}`);
  rememberPerson(data.principal_id, data.display_name);
  return data;
});

export async function loadMe(session: ActiveSession): Promise<Me> {
  return meFor(session.accessToken);
}

/** Map backend status codes to the right page outcome. */
export function handleStatus(status: number): void {
  if (status === 401) redirect("/signin?error=session_expired");
  if (status === 403) redirect("/forbidden");
}
