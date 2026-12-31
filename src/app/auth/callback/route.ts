import { NextResponse, type NextRequest } from "next/server";
import { config } from "@/server/config";
import { decrypt } from "@/server/crypto";
import { client, oidc } from "@/server/oidc";
import { safeReturnTo } from "@/server/return-to";
import { OIDC_COOKIE, SESSION_COOKIE, cookieOptions, createSession } from "@/server/session";

export const dynamic = "force-dynamic";

function fail(origin: string) {
  const r = NextResponse.redirect(new URL("/signin?error=signin_failed", origin));
  r.cookies.set(OIDC_COOKIE, "", cookieOptions(0));
  return r;
}

export async function GET(request: NextRequest) {
  const env = config();
  const raw = request.cookies.get(OIDC_COOKIE)?.value;
  if (!raw) return fail(env.APP_ORIGIN);
  let pending: { verifier: string; state: string; nonce: string; returnTo: string; t: number };
  try {
    pending = JSON.parse(decrypt(Buffer.from(raw, "base64url"), env.BFF_SESSION_KEY));
  } catch {
    return fail(env.APP_ORIGIN);
  }
  if (Date.now() - pending.t > 300_000) return fail(env.APP_ORIGIN);
  try {
    const currentUrl = new URL(request.nextUrl.pathname + request.nextUrl.search, env.APP_ORIGIN);
    const tokens = await client.authorizationCodeGrant(await oidc(), currentUrl, {
      pkceCodeVerifier: pending.verifier,
      expectedState: pending.state,
      expectedNonce: pending.nonce,
      idTokenExpected: true,
    });
    const sessionId = await createSession(tokens);
    const response = NextResponse.redirect(new URL(safeReturnTo(pending.returnTo), env.APP_ORIGIN));
    response.cookies.set(OIDC_COOKIE, "", cookieOptions(0));
    response.cookies.set(SESSION_COOKIE, sessionId, cookieOptions(env.SESSION_ABSOLUTE_SECONDS));
    response.headers.set("cache-control", "no-store");
    return response;
  } catch (err) {
    // Safe diagnostics only: error class and OAuth/OIDC code, never tokens or values.
    const e = err as { name?: string; code?: string; error?: string; message?: string };
    console.error(
      JSON.stringify({
        event: "auth.callback_failed",
        type: e?.name,
        code: e?.code ?? e?.error,
        check: process.env.APP_ENV === "test" ? e?.message : undefined,
      }),
    );
    return fail(env.APP_ORIGIN);
  }
}
