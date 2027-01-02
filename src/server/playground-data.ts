import "server-only";
import type { Flow, Summary, TestCustomers, TestPage, Trace, Turn } from "@/lib/playground";
import { backendJson } from "./backend";

// Reads for the Conversation Playground. Every path is a contract operation (CP-04); the
// service decides what each person may see, and the page shows what comes back.
const TESTS = "/api/v1/conversation-tests";
const VERSIONS = "/api/v1/survey-versions";
export type Read<T> = { status: number; data: T | null; code?: string };

async function read<T>(token: string, path: string): Promise<Read<T>> {
  const { status, data } = await backendJson<T & { code?: string }>(token, "GET", path);
  return status === 200 ? { status, data } : { status, data: null, code: data?.code };
}

export const listTests = (token: string) => read<TestPage>(token, `${TESTS}?limit=8`);
export const getTest = (token: string, id: string) => read<Turn>(token, `${TESTS}/${id}`);
export const getSummary = (token: string, id: string) =>
  read<Summary>(token, `${TESTS}/${id}/summary`);
export const getTrace = (token: string, id: string) => read<Trace>(token, `${TESTS}/${id}/trace`);
export const getCustomers = (token: string, versionId: string) =>
  read<TestCustomers>(token, `${VERSIONS}/${versionId}/test-customers`);
export const getFlow = (token: string, versionId: string) =>
  read<Flow>(token, `${VERSIONS}/${versionId}/conversation-flow`);

export type Generated = {
  view: "CANONICAL" | "PROVIDER";
  size: { characters: number; approx_tokens: number };
  text: string;
  delivery_mode?: string;
  release?: string;
};

function generated(body: Record<string, unknown> | null): Generated | null {
  if (!body || !body.size) return null;
  const document = body.prompt ?? body.context ?? body.snapshot;
  return {
    view: body.view as Generated["view"],
    size: body.size as Generated["size"],
    text: typeof document === "string" ? document : JSON.stringify(document, null, 2),
    delivery_mode: body.delivery_mode as string | undefined,
    release: body.release as string | undefined,
  };
}

/** What a model would be given for this test now (advanced permission; audited by the service). */
export async function getTestContext(token: string, id: string, mode: string, format: string) {
  const r = await read<Record<string, unknown>>(
    token,
    `${TESTS}/${id}/context?mode=${mode}&format=${format}`,
  );
  return { ...r, data: generated(r.data) };
}

/** The workflow of a survey version for no particular customer (advanced permission). */
export async function getWorkflow(
  token: string,
  versionId: string,
  view: "CANONICAL" | "PROVIDER",
  mode: string,
  format: string,
  release: string,
) {
  const query =
    view === "CANONICAL"
      ? "view=CANONICAL&format=json"
      : `view=PROVIDER&mode=${mode}&format=${format}&release=${release}`;
  const r = await read<Record<string, unknown>>(
    token,
    `${VERSIONS}/${versionId}/workflow-snapshot?${query}`,
  );
  return { ...r, data: generated(r.data) };
}
