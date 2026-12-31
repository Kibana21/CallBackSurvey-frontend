export declare const SYNTHETIC_ENVIRONMENTS: Set<string>;
export interface BffEnv {
  APP_ENV: "local" | "test" | "staging" | "production";
  APP_DATABASE_URL: string;
  APP_ORIGIN: string;
  BACKEND_BASE_URL: string;
  OIDC_ISSUER: string;
  OIDC_CLIENT_ID: string;
  OIDC_CLIENT_SECRET: string;
  OIDC_SCOPES: string;
  AUTH_SYNTHETIC_ENABLED: boolean;
  BFF_SESSION_KEY: string;
  BFF_SESSION_KEY_ID: string;
  SESSION_IDLE_SECONDS: number;
  SESSION_ABSOLUTE_SECONDS: number;
}
export declare function parseEnv(
  source: Record<string, string | undefined>,
): { ok: true; env: BffEnv } | { ok: false; fields: string[] };
