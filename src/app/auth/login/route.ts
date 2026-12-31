import { NextResponse, type NextRequest } from "next/server";
import { config } from "@/server/config";
import { encrypt } from "@/server/crypto";
import { client, oidc, redirectUri } from "@/server/oidc";
import { safeReturnTo } from "@/server/return-to";
import { OIDC_COOKIE, cookieOptions } from "@/server/session";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const env = config();
  const verifier = client.randomPKCECodeVerifier();
  const state = client.randomState();
  const nonce = client.randomNonce();
  const returnTo = safeReturnTo(request.nextUrl.searchParams.get("returnTo"));
  const url = client.buildAuthorizationUrl(await oidc(), {
    redirect_uri: redirectUri(),
    scope: env.OIDC_SCOPES,
    code_challenge: await client.calculatePKCECodeChallenge(verifier),
    code_challenge_method: "S256",
    state,
    nonce,
  });
  const response = NextResponse.redirect(url);
  const payload = encrypt(
    JSON.stringify({ verifier, state, nonce, returnTo, t: Date.now() }),
    env.BFF_SESSION_KEY,
  );
  response.cookies.set(OIDC_COOKIE, payload.toString("base64url"), cookieOptions(300));
  response.headers.set("cache-control", "no-store");
  return response;
}
