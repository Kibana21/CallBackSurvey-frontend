import { randomUUID } from "node:crypto";
import { backendJson } from "@/server/backend";
import { guardedMutation, relay } from "@/server/route-helpers";

export const dynamic = "force-dynamic";

/**
 * Try an example: the service's own selection engine evaluates a synthetic customer. Nothing is
 * calculated in the browser or in this BFF, nothing is stored and no case is created.
 */
export async function POST(request: Request) {
  return guardedMutation(request, async (session) => {
    const body = await request.json().catch(() => null);
    const { status, data } = await backendJson(
      session.accessToken,
      "POST",
      "/api/v1/assignment-simulations",
      body,
      randomUUID(),
    );
    return relay(status, data);
  });
}
