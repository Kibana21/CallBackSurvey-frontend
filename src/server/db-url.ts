import "server-only";

// Mirrors the backend resolver (callbacksurvey.core.dbtarget; ADR-016 amended):
// same APP_DATABASE_URL, search_path pinned to exactly one fixed schema, destination guards.
export const DEV_SCHEMA = "callbacksurvey";
export const TEST_SCHEMA = "callbacksurvey_test";
const FORBIDDEN_QUERY = new Set([
  "host",
  "hostaddr",
  "port",
  "dbname",
  "service",
  "servicefile",
  "target_session_attrs",
  "options",
]);
const FORBIDDEN_ENV = ["PGHOSTADDR", "PGSERVICE", "PGSERVICEFILE"];
const LOOPBACK = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export class DatabaseTargetError extends Error {}

export interface PgTarget {
  connectionString: string;
  database: string;
  schema: string;
  isTest: boolean;
}

export function resolvePgTarget(
  appDatabaseUrl: string,
  testMode: boolean,
  env: Record<string, string | undefined> = process.env,
): PgTarget {
  let url: URL;
  try {
    url = new URL(appDatabaseUrl);
  } catch {
    throw new DatabaseTargetError("APP_DATABASE_URL is not a valid database URL");
  }
  if (url.protocol !== "postgresql+psycopg:") {
    throw new DatabaseTargetError("APP_DATABASE_URL must use the postgresql+psycopg driver");
  }
  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!url.hostname || !database) {
    throw new DatabaseTargetError("APP_DATABASE_URL must include an explicit host and database");
  }
  const bad = [...url.searchParams.keys()].filter((k) => FORBIDDEN_QUERY.has(k.toLowerCase()));
  if (bad.length) {
    throw new DatabaseTargetError(`connection parameters not allowed: ${bad.sort().join(", ")}`);
  }
  if (testMode) {
    if (!LOOPBACK.has(url.hostname.toLowerCase())) {
      throw new DatabaseTargetError("test database host must be local");
    }
    const present = FORBIDDEN_ENV.filter((v) => env[v]);
    if (present.length) {
      throw new DatabaseTargetError(
        `environment variables that can redirect libpq are set: ${present.join(", ")}`,
      );
    }
  }
  // Node `pg` expects postgresql:// (driver suffix removed); credentials stay server-side.
  const connectionString = appDatabaseUrl.replace(/^postgresql\+psycopg:/, "postgresql:");
  return {
    connectionString,
    database,
    schema: testMode ? TEST_SCHEMA : DEV_SCHEMA,
    isTest: testMode,
  };
}

/** Validate a live identity row (current_database, current_schema, server addr). */
export function checkIdentity(
  row: { db: string; schema: string | null; addr: string | null },
  target: PgTarget,
): void {
  if (row.db !== target.database) throw new DatabaseTargetError("connected database mismatch");
  if (row.schema === null) throw new DatabaseTargetError(`schema ${target.schema} does not exist`);
  if (row.schema !== target.schema)
    throw new DatabaseTargetError(`effective schema is not ${target.schema}`);
  if (target.isTest && row.addr !== null && !["127.0.0.1", "::1"].includes(row.addr)) {
    throw new DatabaseTargetError("connected server address is not local");
  }
}
