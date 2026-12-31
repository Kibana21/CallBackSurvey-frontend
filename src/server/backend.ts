import "server-only";
import createClient from "openapi-fetch";
import type { paths } from "@/lib/api/schema";
import { config } from "./config";

/** Typed backend client; the staff access token is sent as bearer (ADR-012). Server-side only. */
export function backend(accessToken: string, correlationId?: string) {
  return createClient<paths>({
    baseUrl: config().BACKEND_BASE_URL,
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
