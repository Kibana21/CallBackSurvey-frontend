import { randomUUID } from "node:crypto";
import { backend } from "@/server/backend";
import { guardedMutation, relay } from "@/server/route-helpers";

export const dynamic = "force-dynamic";

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  return guardedMutation(request, async (session) => {
    const { id } = await ctx.params;
    const body = await request.json().catch(() => null);
    const { data, error, response } = await backend(session.accessToken, randomUUID()).POST(
      "/api/v1/access/role-assignments/{assignment_id}/revoke",
      { params: { path: { assignment_id: id } }, body },
    );
    return relay(response.status, data ?? error);
  });
}
