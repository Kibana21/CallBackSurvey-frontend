import "server-only";
import { Pool } from "pg";
import { config } from "./config";
import { checkIdentity, resolvePgTarget, type PgTarget } from "./db-url";

let pool: Pool | undefined;
let verified: Promise<void> | undefined;
let target: PgTarget | undefined;

function getPool(): Pool {
  if (pool) return pool;
  const env = config();
  target = resolvePgTarget(env.APP_DATABASE_URL, env.APP_ENV === "test");
  pool = new Pool({
    connectionString: target.connectionString,
    max: 5,
    connectionTimeoutMillis: 2000,
    options: `-c search_path=${target.schema} -c statement_timeout=5000`,
  });
  return pool;
}

async function ready(): Promise<Pool> {
  const p = getPool();
  verified ??= (async () => {
    const r = await p.query(
      "SELECT current_database() AS db, current_schema() AS schema, host(inet_server_addr()) AS addr",
    );
    checkIdentity(r.rows[0], target as PgTarget);
  })();
  await verified;
  return p;
}

export interface SessionRow {
  idHash: Buffer;
  principalRef: string;
  displayName: string | null;
  tokenCiphertext: Buffer;
  keyId: string;
  csrfHash: Buffer;
  lastSeenAt: Date;
  idleExpiresAt: Date;
  absoluteExpiresAt: Date;
}

export async function insertSession(s: SessionRow): Promise<void> {
  const p = await ready();
  await p.query(
    `INSERT INTO bff_sessions (id_hash, principal_ref, display_name, token_ciphertext, key_id,
       csrf_hash, last_seen_at, idle_expires_at, absolute_expires_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      s.idHash,
      s.principalRef,
      s.displayName,
      s.tokenCiphertext,
      s.keyId,
      s.csrfHash,
      s.lastSeenAt,
      s.idleExpiresAt,
      s.absoluteExpiresAt,
    ],
  );
}

export async function findSession(idHash: Buffer): Promise<SessionRow | null> {
  const p = await ready();
  const r = await p.query(
    `SELECT id_hash, principal_ref, display_name, token_ciphertext, key_id, csrf_hash,
            last_seen_at, idle_expires_at, absolute_expires_at FROM bff_sessions WHERE id_hash = $1`,
    [idHash],
  );
  const row = r.rows[0];
  if (!row) return null;
  return {
    idHash: row.id_hash,
    principalRef: row.principal_ref,
    displayName: row.display_name,
    tokenCiphertext: row.token_ciphertext,
    keyId: row.key_id,
    csrfHash: row.csrf_hash,
    lastSeenAt: row.last_seen_at,
    idleExpiresAt: row.idle_expires_at,
    absoluteExpiresAt: row.absolute_expires_at,
  };
}

export async function updateSession(
  idHash: Buffer,
  fields: { tokenCiphertext?: Buffer; lastSeenAt: Date; idleExpiresAt: Date },
): Promise<void> {
  const p = await ready();
  await p.query(
    `UPDATE bff_sessions SET token_ciphertext = COALESCE($2, token_ciphertext),
       last_seen_at = $3, idle_expires_at = $4 WHERE id_hash = $1`,
    [idHash, fields.tokenCiphertext ?? null, fields.lastSeenAt, fields.idleExpiresAt],
  );
}

export async function deleteSession(idHash: Buffer): Promise<void> {
  const p = await ready();
  await p.query("DELETE FROM bff_sessions WHERE id_hash = $1", [idHash]);
}

export async function purgeExpired(now: Date): Promise<void> {
  const p = await ready();
  await p.query(
    "DELETE FROM bff_sessions WHERE absolute_expires_at <= $1 OR idle_expires_at <= $1",
    [now],
  );
}
