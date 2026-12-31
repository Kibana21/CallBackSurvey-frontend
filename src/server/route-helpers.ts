import "server-only";
import { NextResponse } from "next/server";
import { verifyMutation } from "./csrf";
import { getSession, type ActiveSession } from "./session";

export function problemJson(status: number, code: string): NextResponse {
  return NextResponse.json(
    { type: `urn:callbacksurvey:problem:${code.toLowerCase()}`, title: code, status, code },
    {
      status,
      headers: { "content-type": "application/problem+json", "cache-control": "no-store" },
    },
  );
}

/** Session + Origin + anti-CSRF guard for every BFF mutation (AC-F001-022). */
export async function guardedMutation(
  request: Request,
  handler: (session: ActiveSession) => Promise<NextResponse>,
): Promise<NextResponse> {
  const session = await getSession();
  if (!session) return problemJson(401, "AUTH_REQUIRED");
  if (!verifyMutation(request, session)) return problemJson(403, "CSRF_REJECTED");
  return handler(session);
}

export function relay(status: number, body: unknown): NextResponse {
  const isProblem = status >= 400;
  return NextResponse.json(body ?? {}, {
    status,
    headers: {
      "content-type": isProblem ? "application/problem+json" : "application/json",
      "cache-control": "no-store",
    },
  });
}
