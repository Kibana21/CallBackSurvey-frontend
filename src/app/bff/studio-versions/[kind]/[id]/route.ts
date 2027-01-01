import { randomUUID } from "node:crypto";
import { backendJson } from "@/server/backend";
import { guardedMutation, problemJson, relay } from "@/server/route-helpers";
import { isKind, PATHS, UUID } from "@/server/studio-data";

export const dynamic = "force-dynamic";

/** Save draft: the browser posts to the BFF, which replaces the draft content in the backend. */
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
      "PUT",
      `${PATHS[kind].versions}/${id}`,
      body,
      randomUUID(),
    );
    return relay(status, data);
  });
}
