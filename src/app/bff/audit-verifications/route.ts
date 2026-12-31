import { randomUUID } from "node:crypto";
import { backend } from "@/server/backend";
import { guardedMutation, relay } from "@/server/route-helpers";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return guardedMutation(request, async (session) => {
    const body = await request.json().catch(() => ({}));
    const { data, error, response } = await backend(session.accessToken, randomUUID()).POST(
      "/api/v1/audit-integrity/verifications",
      { body },
    );
    return relay(response.status, data ?? error);
  });
}
