import { randomUUID } from "node:crypto";
import { backendJson } from "@/server/backend";
import { guardedMutation, relay } from "@/server/route-helpers";

export const dynamic = "force-dynamic";

/**
 * Start a synthetic test conversation. The service validates the customer, chooses every
 * technical value and runs the conversation; nothing is decided here. No case is touched, no
 * one is called and no model is contacted.
 */
export async function POST(request: Request) {
  return guardedMutation(request, async (session) => {
    const body = await request.json().catch(() => null);
    const { status, data } = await backendJson(
      session.accessToken,
      "POST",
      "/api/v1/conversation-tests",
      body,
      randomUUID(),
    );
    return relay(status, data);
  });
}
