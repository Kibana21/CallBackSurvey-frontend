import "server-only";
import { NextResponse } from "next/server";
import { RateLimitedError } from "./backend";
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
  try {
    return await handler(session);
  } catch (error) {
    if (!(error instanceof RateLimitedError)) throw error;
    // The person is told how long to wait. The request is not repeated for them: a command
    // that changes something is only ever sent when they choose to send it.
    const response = problemJson(429, "RATE_LIMITED");
    response.headers.set("retry-after", String(error.retryAfterSeconds));
    return response;
  }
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
