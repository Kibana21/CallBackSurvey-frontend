import { randomUUID } from "node:crypto";
import { backendJson } from "@/server/backend";
import { guardedMutation, problemJson, relay } from "@/server/route-helpers";
import { UUID } from "@/server/studio-data";

export const dynamic = "force-dynamic";

// The simulated customer's reply, and the tester ending the test. Each is one contract
// operation; the reply is passed on exactly as sent and the service decides what it means.
const COMMANDS = new Set(["turns", "end"]);

export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string; command: string }> },
) {
  const { id, command } = await ctx.params;
  if (!UUID.test(id) || !COMMANDS.has(command)) return problemJson(404, "NOT_FOUND");
  return guardedMutation(request, async (session) => {
    const body = await request.json().catch(() => null);
    const { status, data } = await backendJson(
      session.accessToken,
      "POST",
      `/api/v1/conversation-tests/${id}/${command}`,
      body ?? {},
      randomUUID(),
    );
    return relay(status, data);
  });
}
