import "server-only";
import createClient from "openapi-fetch";
import type { paths } from "@/lib/api/schema";
import { config } from "./config";

/**
 * The service refused a request because this person has made too many in the current minute.
 *
 * It is thrown rather than returned so that no page quietly renders with missing content. Page
 * loads end at the error screen, which reads the wait from `digest` (the one property Next.js
 * keeps on an error crossing to the browser); BFF mutations are answered with 429 and
 * `Retry-After` by `guardedMutation`. Nothing is retried automatically.
 */
export class RateLimitedError extends Error {
  readonly digest: string;
  constructor(readonly retryAfterSeconds: number) {
    super("RATE_LIMITED");
    this.name = "RateLimitedError";
    this.digest = `RATE_LIMITED:${retryAfterSeconds}`;
  }
}

/** Seconds to wait, from the service's `Retry-After` (whole seconds, 1 to 60). */
export function retryAfterSeconds(response: Response): number {
  const value = Number.parseInt(response.headers.get("retry-after") ?? "", 10);
  return Number.isFinite(value) ? Math.min(60, Math.max(1, value)) : 60;
}

const limitedFetch: typeof fetch = async (input, init) => {
  const response = await fetch(input, init);
  if (response.status === 429) throw new RateLimitedError(retryAfterSeconds(response));
  return response;
};

/** Typed backend client; the staff access token is sent as bearer (ADR-012). Server-side only. */
export function backend(accessToken: string, correlationId?: string) {
  return createClient<paths>({
    baseUrl: config().BACKEND_BASE_URL,
    fetch: limitedFetch,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(correlationId ? { "X-Correlation-ID": correlationId } : {}),
    },
    cache: "no-store",
  });
}

export type Problem = { code: string; status: number; correlation_id?: string };

export function isProblem(value: unknown): value is Problem {
  return typeof value === "object" && value !== null && "code" in value && "status" in value;
}

/**
 * One contract operation by method and path, for the routes that serve several artefact types
 * through the same lifecycle (modules, conversation styles, surveys). Paths are always contract
 * paths built in `studio-data.ts`; nothing here invents an endpoint.
 */
export async function backendJson<T = unknown>(
  accessToken: string,
  method: "GET" | "POST" | "PUT",
  path: string,
  body?: unknown,
  correlationId?: string,
): Promise<{ status: number; data: T | null }> {
  const res = await limitedFetch(`${config().BACKEND_BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(correlationId ? { "X-Correlation-ID": correlationId } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const data = (await res.json().catch(() => null)) as T | null;
  return { status: res.status, data };
}
