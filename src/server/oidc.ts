import "server-only";
import * as client from "openid-client";
import { config, isSyntheticEnv } from "./config";

let configuration: Promise<client.Configuration> | undefined;

/** Confidential OIDC client (Authorization Code + PKCE), server-side only (ADR-012). */
export function oidc(): Promise<client.Configuration> {
  const env = config();
  configuration ??= client.discovery(
    new URL(env.OIDC_ISSUER),
    env.OIDC_CLIENT_ID,
    undefined,
    client.ClientSecretBasic(env.OIDC_CLIENT_SECRET),
    // Plain-HTTP issuers are accepted only for the local/test synthetic issuer.
    isSyntheticEnv(env) ? { execute: [client.allowInsecureRequests] } : undefined,
  );
  return configuration;
}

export function redirectUri(): string {
  return new URL("/auth/callback", config().APP_ORIGIN).toString();
}

export { client };
