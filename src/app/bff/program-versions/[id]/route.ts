import { randomUUID } from "node:crypto";
import { backend } from "@/server/backend";
import { guardedMutation, relay } from "@/server/route-helpers";

export const dynamic = "force-dynamic";

/** Save draft: the browser posts to the BFF, which replaces the draft content in the backend. */
export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return guardedMutation(request, async (session) => {
    const body = await request.json().catch(() => null);
    const { data, error, response } = await backend(session.accessToken, randomUUID()).PUT(
      "/api/v1/program-versions/{version_id}",
      { params: { path: { version_id: id } }, body },
    );
    return relay(response.status, data ?? error);
  });
}
