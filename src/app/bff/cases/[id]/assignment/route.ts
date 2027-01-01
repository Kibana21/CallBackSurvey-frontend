import { randomUUID } from "node:crypto";
import { backendJson } from "@/server/backend";
import { guardedMutation, problemJson, relay } from "@/server/route-helpers";
import { UUID } from "@/server/studio-data";

export const dynamic = "force-dynamic";

/** Assign or reassign a survey to a case (supervisor; before any call attempt). */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return problemJson(404, "NOT_FOUND");
  return guardedMutation(request, async (session) => {
    const body = await request.json().catch(() => null);
    const { status, data } = await backendJson(
      session.accessToken,
      "POST",
      `/api/v1/callback-cases/${id}/assignment`,
      body,
      randomUUID(),
    );
    return relay(status, data);
  });
}
