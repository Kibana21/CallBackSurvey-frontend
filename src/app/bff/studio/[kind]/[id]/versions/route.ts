import { randomUUID } from "node:crypto";
import { backendJson } from "@/server/backend";
import { guardedMutation, problemJson, relay } from "@/server/route-helpers";
import { isKind, PATHS, UUID } from "@/server/studio-data";

export const dynamic = "force-dynamic";

/** Create a new draft of a survey, library module or conversation style. */
export async function POST(
  request: Request,
  ctx: { params: Promise<{ kind: string; id: string }> },
) {
  const { kind, id } = await ctx.params;
  if (!isKind(kind) || !UUID.test(id)) return problemJson(404, "NOT_FOUND");
  return guardedMutation(request, async (session) => {
    const body = await request.json().catch(() => null);
    const { status, data } = await backendJson(
      session.accessToken,
      "POST",
      `${PATHS[kind].collection}/${id}/versions`,
      body,
      randomUUID(),
    );
    return relay(status, data);
  });
}
