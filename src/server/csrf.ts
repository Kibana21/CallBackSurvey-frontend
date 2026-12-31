import "server-only";
import { config } from "./config";
import { csrfMatches, type ActiveSession } from "./session";

/** BFF mutation guard (AC-F001-022): exact Origin match AND anti-CSRF header token. */
export function verifyMutation(request: Request, session: ActiveSession): boolean {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(config().APP_ORIGIN).origin) return false;
  return csrfMatches(session, request.headers.get("x-csrf-token"));
}
