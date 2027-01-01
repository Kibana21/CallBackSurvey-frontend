import { randomUUID } from "node:crypto";
import { backendJson } from "@/server/backend";
import { guardedMutation, problemJson, relay } from "@/server/route-helpers";
import { isKind, PATHS } from "@/server/studio-data";

export const dynamic = "force-dynamic";

/** Create a survey, library module or conversation style (with its first draft). */
export async function POST(request: Request, ctx: { params: Promise<{ kind: string }> }) {
  const { kind } = await ctx.params;
  if (!isKind(kind)) return problemJson(404, "NOT_FOUND");
  return guardedMutation(request, async (session) => {
    const body = await request.json().catch(() => null);
    const { status, data } = await backendJson(
      session.accessToken,
      "POST",
      PATHS[kind].collection,
      body,
      randomUUID(),
    );
    return relay(status, data);
  });
}
