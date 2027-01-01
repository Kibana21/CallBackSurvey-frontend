import { randomUUID } from "node:crypto";
import { backendJson } from "@/server/backend";
import { guardedMutation, problemJson, relay } from "@/server/route-helpers";
import { UUID } from "@/server/studio-data";

export const dynamic = "force-dynamic";

/**
 * The protected, condition-by-condition detail of one decision. It is fetched only when the
 * person asks to see it, because each view is recorded in the audit log by the service.
 */
export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string; decisionId: string }> },
) {
  const { id, decisionId } = await ctx.params;
  if (!UUID.test(id) || !UUID.test(decisionId)) return problemJson(404, "NOT_FOUND");
  return guardedMutation(request, async (session) => {
    const { status, data } = await backendJson(
      session.accessToken,
      "GET",
      `/api/v1/callback-cases/${id}/assignment-decisions/${decisionId}`,
      undefined,
      randomUUID(),
    );
    return relay(status, data);
  });
}
