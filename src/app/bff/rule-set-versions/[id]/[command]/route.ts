import { randomUUID } from "node:crypto";
import { backendJson } from "@/server/backend";
import { guardedMutation, problemJson, relay } from "@/server/route-helpers";
import { UUID } from "@/server/studio-data";

export const dynamic = "force-dynamic";

// Each command maps to exactly one backend operation of a survey selection version.
const COMMANDS = new Set([
  "validate",
  "submit",
  "cancel-submission",
  "discard",
  "approve",
  "reject",
  "publish",
  "retire",
]);

export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string; command: string }> },
) {
  const { id, command } = await ctx.params;
  if (!UUID.test(id) || !COMMANDS.has(command)) return problemJson(404, "NOT_FOUND");
  return guardedMutation(request, async (session) => {
    const body = command === "validate" ? undefined : await request.json().catch(() => null);
    const { status, data } = await backendJson(
      session.accessToken,
      "POST",
      `/api/v1/rule-set-versions/${id}/${command}`,
      body,
      randomUUID(),
    );
    return relay(status, data);
  });
}
