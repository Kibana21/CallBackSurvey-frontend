import { randomUUID } from "node:crypto";
import { backendJson } from "@/server/backend";
import { guardedMutation, problemJson, relay } from "@/server/route-helpers";
import { UUID } from "@/server/studio-data";

export const dynamic = "force-dynamic";

/** Start a new survey selection draft for a program version. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return problemJson(404, "NOT_FOUND");
  return guardedMutation(request, async (session) => {
    const body = await request.json().catch(() => null);
    const { status, data } = await backendJson(
      session.accessToken,
      "POST",
      `/api/v1/program-versions/${id}/rule-sets`,
      body,
      randomUUID(),
    );
    return relay(status, data);
  });
}
