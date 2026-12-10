import { randomBytes } from "node:crypto";
import pg from "pg";
import { fixtureHash } from "../../support/fixture-hash";
import { adminDatabaseUrl, e2eDatabaseUrl, urlForDatabase } from "./env";

export type Role = "admin" | "bearbeiter" | "lesen";

export const STANDARD_PASSWORD = ["Ein", "Passwort", "123"].join("-"); // Testwert, kein Geheimnis

let counter = 0;
export function uniqueEmail(prefix = "benutzer"): string {
  counter += 1;
  return `${prefix}-${counter}-${randomBytes(3).toString("hex")}@example.test`;
}

async function withClient<T>(url: string, fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

export type CreatedUser = { id: number; email: string; password: string; role: Role };

/** Legt einen Benutzer direkt in der Datenbank an (Testdaten, ohne die Anwendung). */
export async function createUser(
  options: {
    email?: string;
    password?: string;
    role?: Role;
    active?: boolean;
    mustChangePassword?: boolean;
  } = {},
  databaseUrl: string = e2eDatabaseUrl(),
): Promise<CreatedUser> {
  const email = options.email ?? uniqueEmail();
  const password = options.password ?? STANDARD_PASSWORD;
  const role = options.role ?? "lesen";
  const { rows } = await withClient(databaseUrl, (c) =>
    c.query<{ id: number }>(
      `INSERT INTO users (email, password_hash, role, active, must_change_password)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [
        email,
        fixtureHash(password),
        role,
        options.active ?? true,
        options.mustChangePassword ?? false,
      ],
    ),
  );
  return { id: (rows[0] as { id: number }).id, email, password, role };
}

export async function userIdByEmail(
  email: string,
  databaseUrl = e2eDatabaseUrl(),
): Promise<number> {
  const { rows } = await withClient(databaseUrl, (c) =>
    c.query<{ id: number }>("SELECT id FROM users WHERE email = $1", [email]),
  );
  if (!rows[0]) throw new Error(`Benutzer ${email} existiert nicht`);
  return rows[0].id;
}

export async function getUser(email: string, databaseUrl = e2eDatabaseUrl()) {
  const { rows } = await withClient(databaseUrl, (c) =>
    c.query<{
      id: number;
      email: string;
      role: Role;
      active: boolean;
      must_change_password: boolean;
      failed_attempts: number;
      locked_until: Date | null;
    }>(
      `SELECT id, email, role, active, must_change_password, failed_attempts, locked_until
       FROM users WHERE email = $1`,
      [email],
    ),
  );
  return rows[0];
}

/** Sperrzustand lesen (REQ-001, 3). */
export async function getLockState(email: string, databaseUrl = e2eDatabaseUrl()) {
  const user = await getUser(email, databaseUrl);
  if (!user) throw new Error(`Benutzer ${email} existiert nicht`);
  return { failedAttempts: user.failed_attempts, lockedUntil: user.locked_until };
}

/** Setzt `last_activity` aller Sitzungen des Benutzers auf "vor `hours` Stunden" (REQ-001, 7). */
export async function setLastActivityHoursAgo(
  email: string,
  hours: number,
  databaseUrl = e2eDatabaseUrl(),
): Promise<number> {
  const when = new Date(Date.now() - hours * 60 * 60 * 1000);
  const { rowCount } = await withClient(databaseUrl, (c) =>
    c.query(
      `UPDATE sessions SET last_activity = $2
       WHERE user_id = (SELECT id FROM users WHERE email = $1)`,
      [email, when],
    ),
  );
  return rowCount ?? 0;
}

export async function countActiveAdmins(databaseUrl = e2eDatabaseUrl()): Promise<number> {
  const { rows } = await withClient(databaseUrl, (c) =>
    c.query<{ n: number }>("SELECT count(*)::int AS n FROM users WHERE role = 'admin' AND active"),
  );
  return rows[0]?.n ?? 0;
}

/**
 * Macht `email` zum einzigen aktiven Admin, indem alle anderen aktiven Admins vorübergehend
 * deaktiviert werden. Die Rückgabefunktion stellt sie wieder her.
 */
export async function isolateAdmin(
  email: string,
  databaseUrl = e2eDatabaseUrl(),
): Promise<() => Promise<void>> {
  const { rows } = await withClient(databaseUrl, (c) =>
    c.query<{ id: number }>(
      "UPDATE users SET active = false WHERE role = 'admin' AND active AND email <> $1 RETURNING id",
      [email],
    ),
  );
  const ids = rows.map((r) => r.id);
  return async () => {
    await withClient(databaseUrl, (c) =>
      c.query("UPDATE users SET active = true WHERE id = ANY($1::int[])", [ids]),
    );
  };
}

export async function createDatabase(name: string): Promise<string> {
  await withClient(adminDatabaseUrl(), async (c) => {
    await c.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
    await c.query(`CREATE DATABASE "${name}"`);
  });
  return urlForDatabase(name);
}

export async function dropDatabase(name: string): Promise<void> {
  await withClient(adminDatabaseUrl(), (c) =>
    c.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`),
  );
}

/** Neue Verbindungen sperren und bestehende beenden (Datenbankausfall, REQ-001, 8). */
export async function blockConnections(name: string): Promise<void> {
  await withClient(adminDatabaseUrl(), async (c) => {
    await c.query(`ALTER DATABASE "${name}" ALLOW_CONNECTIONS false`);
    await c.query(
      "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()",
      [name],
    );
  });
}

export async function unblockConnections(name: string): Promise<void> {
  await withClient(adminDatabaseUrl(), (c) =>
    c.query(`ALTER DATABASE "${name}" ALLOW_CONNECTIONS true`),
  );
}

/** Benutzer- und Sitzungsdaten als Momentaufnahme (zum Vergleich vor/nach dem Ausfall). */
export async function snapshot(databaseUrl: string): Promise<unknown> {
  return withClient(databaseUrl, async (c) => {
    const users = await c.query(
      `SELECT id, email, password_hash, role, active, must_change_password, failed_attempts,
              locked_until FROM users ORDER BY id`,
    );
    const sessions = await c.query(
      `SELECT encode(token_hash, 'hex') AS token_hash, user_id, created_at, last_activity
       FROM sessions ORDER BY token_hash`,
    );
    return { users: users.rows, sessions: sessions.rows };
  });
}

export async function setRole(email: string, role: Role, databaseUrl = e2eDatabaseUrl()) {
  await withClient(databaseUrl, (c) =>
    c.query("UPDATE users SET role = $2 WHERE email = $1", [email, role]),
  );
}

/** Anzahl der Benutzer; 0, wenn die Tabelle nicht existiert (z. B. Start abgebrochen und zurückgerollt). */
export async function countUsers(databaseUrl = e2eDatabaseUrl()): Promise<number> {
  return withClient(databaseUrl, async (c) => {
    try {
      const { rows } = await c.query<{ n: number }>("SELECT count(*)::int AS n FROM users");
      return rows[0]?.n ?? 0;
    } catch (error) {
      if ((error as { code?: string }).code === "42P01") return 0;
      throw error;
    }
  });
}
