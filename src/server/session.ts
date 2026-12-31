import "server-only";
import { cookies } from "next/headers";
import { config, isSyntheticEnv } from "./config";
import { decrypt, encrypt, randomToken, safeEqual, sha256 } from "./crypto";
import { client, oidc } from "./oidc";
import {
  deleteSession,
  findSession,
  insertSession,
  purgeExpired,
  updateSession,
} from "./session-store";

export const SESSION_COOKIE = "__Host-cbs_session";
export const OIDC_COOKIE = "__Host-cbs_oidc";
const TOUCH_INTERVAL_MS = 60_000;
const REFRESH_SKEW_SECONDS = 60;

interface TokenSet {
  accessToken: string;
  refreshToken?: string;
  idToken?: string;
  expiresAt: number; // epoch seconds
  csrfToken: string;
}

export interface ActiveSession {
  idHash: Buffer;
  accessToken: string;
  idToken?: string;
  refreshToken?: string;
  csrfToken: string;
  displayName: string | null;
}

export function cookieOptions(maxAgeSeconds?: number) {
  return {
    httpOnly: true,
    // Secure always; browsers accept Secure cookies on http://localhost (local/test only).
    secure: true,
    sameSite: "lax" as const,
    path: "/",
    ...(maxAgeSeconds !== undefined ? { maxAge: maxAgeSeconds } : {}),
  };
}

export async function createSession(
  tokens: client.TokenEndpointResponse & client.TokenEndpointResponseHelpers,
): Promise<string> {
  const env = config();
  const now = new Date();
  await purgeExpired(now);
  const sessionId = randomToken(32); // rotated on every sign-in
  const claims = tokens.claims();
  const csrfToken = randomToken(32);
  const set: TokenSet = {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    idToken: tokens.id_token,
    expiresAt: Math.floor(now.getTime() / 1000) + (tokens.expires_in ?? 300),
    csrfToken,
  };
  await insertSession({
    idHash: sha256(sessionId),
    principalRef: String(claims?.sub ?? "unknown"),
    displayName: typeof claims?.name === "string" ? claims.name.slice(0, 128) : null,
    tokenCiphertext: encrypt(JSON.stringify(set), env.BFF_SESSION_KEY),
    keyId: env.BFF_SESSION_KEY_ID,
    csrfHash: sha256(csrfToken),
    lastSeenAt: now,
    idleExpiresAt: new Date(now.getTime() + env.SESSION_IDLE_SECONDS * 1000),
    absoluteExpiresAt: new Date(now.getTime() + env.SESSION_ABSOLUTE_SECONDS * 1000),
  });
  return sessionId;
}

/** Returns the active session or null (expired/missing/invalid sessions are destroyed). */
export async function getSession(): Promise<ActiveSession | null> {
  const env = config();
  const jar = await cookies();
  const raw = jar.get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  const idHash = sha256(raw);
  const row = await findSession(idHash);
  const now = new Date();
  if (
    !row ||
    row.idleExpiresAt <= now ||
    row.absoluteExpiresAt <= now ||
    row.keyId !== env.BFF_SESSION_KEY_ID
  ) {
    if (row) await deleteSession(idHash);
    return null;
  }
  let set: TokenSet;
  try {
    set = JSON.parse(decrypt(row.tokenCiphertext, env.BFF_SESSION_KEY)) as TokenSet;
  } catch {
    await deleteSession(idHash);
    return null;
  }
  let ciphertext: Buffer | undefined;
  if (set.expiresAt - REFRESH_SKEW_SECONDS <= Math.floor(now.getTime() / 1000)) {
    if (!set.refreshToken) {
      await deleteSession(idHash);
      return null;
    }
    try {
      const refreshed = await client.refreshTokenGrant(await oidc(), set.refreshToken);
      set = {
        ...set,
        accessToken: refreshed.access_token,
        refreshToken: refreshed.refresh_token ?? set.refreshToken,
        idToken: refreshed.id_token ?? set.idToken,
        expiresAt: Math.floor(now.getTime() / 1000) + (refreshed.expires_in ?? 300),
      };
      ciphertext = encrypt(JSON.stringify(set), env.BFF_SESSION_KEY);
    } catch {
      await deleteSession(idHash); // refresh failure destroys the session
      return null;
    }
  }
  if (
    ciphertext ||
    now.getTime() - row.lastSeenAt.getTime() >= TOUCH_INTERVAL_MS ||
    isSyntheticEnv(env)
  ) {
    await updateSession(idHash, {
      tokenCiphertext: ciphertext,
      lastSeenAt: now,
      idleExpiresAt: new Date(
        Math.min(now.getTime() + env.SESSION_IDLE_SECONDS * 1000, row.absoluteExpiresAt.getTime()),
      ),
    });
  }
  return {
    idHash,
    accessToken: set.accessToken,
    idToken: set.idToken,
    refreshToken: set.refreshToken,
    csrfToken: set.csrfToken,
    displayName: row.displayName,
  };
}

export async function destroySession(session: ActiveSession): Promise<void> {
  await deleteSession(session.idHash);
}

export function csrfMatches(session: ActiveSession, header: string | null): boolean {
  return !!header && safeEqual(header, session.csrfToken);
}
