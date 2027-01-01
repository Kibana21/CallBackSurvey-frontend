import { randomUUID } from "node:crypto";
import { backend } from "@/server/backend";
import { guardedMutation, relay } from "@/server/route-helpers";

export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return guardedMutation(request, async (session) => {
    const body = await request.json().catch(() => null);
    const { data, error, response } = await backend(session.accessToken, randomUUID()).POST(
      "/api/v1/sources/{source_id}/program-grants",
      { params: { path: { source_id: id } }, body },
    );
    return relay(response.status, data ?? error);
  });
}
