import { NextResponse } from "next/server";
import { config } from "@/server/config";
import { verifyMutation } from "@/server/csrf";
import { client, oidc } from "@/server/oidc";
import { problemJson } from "@/server/route-helpers";
import { SESSION_COOKIE, cookieOptions, destroySession, getSession } from "@/server/session";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const env = config();
  const session = await getSession();
  const signedOut = new URL("/signed-out", env.APP_ORIGIN);
  if (!session) {
    const r = NextResponse.json({ redirect: signedOut.pathname });
    r.cookies.set(SESSION_COOKIE, "", cookieOptions(0));
    return r;
  }
  if (!verifyMutation(request, session)) return problemJson(403, "CSRF_REJECTED");
  await destroySession(session);
  let redirect = signedOut.toString();
  try {
    const cfg = await oidc();
    if (session.refreshToken) await client.tokenRevocation(cfg, session.refreshToken);
    if (cfg.serverMetadata().end_session_endpoint) {
      // client_id (not id_token_hint): the ID token must never travel through the browser
      // (ADR-012; OIDC RP-Initiated Logout 1.0 permits client_id + post_logout_redirect_uri).
      redirect = client
        .buildEndSessionUrl(cfg, {
          post_logout_redirect_uri: signedOut.toString(),
          client_id: env.OIDC_CLIENT_ID,
        })
        .toString();
    }
  } catch {
    // Local sign-out has already succeeded; IdP revocation is best effort.
  }
  const response = NextResponse.json({ redirect }, { headers: { "cache-control": "no-store" } });
  response.cookies.set(SESSION_COOKIE, "", cookieOptions(0));
  return response;
}
