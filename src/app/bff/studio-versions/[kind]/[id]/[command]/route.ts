import { randomUUID } from "node:crypto";
import { backendJson } from "@/server/backend";
import { guardedMutation, problemJson, relay } from "@/server/route-helpers";
import { isKind, PATHS, UUID } from "@/server/studio-data";

export const dynamic = "force-dynamic";

// Each command maps to exactly one backend operation of the artefact type.
const WITH_BODY = new Set([
  "submit",
  "cancel-submission",
  "discard",
  "approve",
  "reject",
  "publish",
  "retire",
]);
// A published survey version can be put on hold, released or withdrawn (checker only).
const HOLD_PATHS: Record<string, string> = {
  hold: "hold",
  "release-hold": "hold/release",
  withdraw: "withdraw",
};
const SURVEY_ONLY = new Set(["preview", "graph", ...Object.keys(HOLD_PATHS)]);

export async function POST(
  request: Request,
  ctx: { params: Promise<{ kind: string; id: string; command: string }> },
) {
  const { kind, id, command } = await ctx.params;
  if (!isKind(kind) || !UUID.test(id)) return problemJson(404, "NOT_FOUND");
  const known = WITH_BODY.has(command) || command === "validate" || SURVEY_ONLY.has(command);
  if (!known || (SURVEY_ONLY.has(command) && kind !== "survey"))
    return problemJson(404, "NOT_FOUND");
  return guardedMutation(request, async (session) => {
    const body = await request.json().catch(() => null);
    const path = `${PATHS[kind].versions}/${id}/${HOLD_PATHS[command] ?? command}`;
    const { status, data } =
      command === "graph"
        ? await backendJson(session.accessToken, "GET", path, undefined, randomUUID())
        : command === "validate"
          ? await backendJson(session.accessToken, "POST", path, undefined, randomUUID())
          : await backendJson(session.accessToken, "POST", path, body, randomUUID());
    return relay(status, data);
  });
}
