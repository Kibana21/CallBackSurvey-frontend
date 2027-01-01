import { randomUUID } from "node:crypto";
import { backend } from "@/server/backend";
import { guardedMutation, problemJson, relay } from "@/server/route-helpers";

export const dynamic = "force-dynamic";

/** Lifecycle commands of a program version. Each maps to exactly one backend operation. */
export async function POST(
  request: Request,
  ctx: { params: Promise<{ id: string; command: string }> },
) {
  const { id, command } = await ctx.params;
  return guardedMutation(request, async (session) => {
    const body = await request.json().catch(() => null);
    const api = backend(session.accessToken, randomUUID());
    const params = { path: { version_id: id } };
    const done = ({
      data,
      error,
      response,
    }: {
      data?: unknown;
      error?: unknown;
      response: Response;
    }) => relay(response.status, data ?? error);
    switch (command) {
      case "validate":
        return done(await api.POST("/api/v1/program-versions/{version_id}/validate", { params }));
      case "submit":
        return done(
          await api.POST("/api/v1/program-versions/{version_id}/submit", { params, body }),
        );
      case "cancel-submission":
        return done(
          await api.POST("/api/v1/program-versions/{version_id}/cancel-submission", {
            params,
            body,
          }),
        );
      case "discard":
        return done(
          await api.POST("/api/v1/program-versions/{version_id}/discard", { params, body }),
        );
      case "approve":
        return done(
          await api.POST("/api/v1/program-versions/{version_id}/approve", { params, body }),
        );
      case "reject":
        return done(
          await api.POST("/api/v1/program-versions/{version_id}/reject", { params, body }),
        );
      case "publish":
        return done(
          await api.POST("/api/v1/program-versions/{version_id}/publish", { params, body }),
        );
      case "retire":
        return done(
          await api.POST("/api/v1/program-versions/{version_id}/retire", { params, body }),
        );
      default:
        return problemJson(404, "NOT_FOUND");
    }
  });
}
