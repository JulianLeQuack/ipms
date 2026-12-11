import { randomBytes } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, inject } from "vitest";
import { adminDatabaseUrl, urlForDatabase } from "./db-global-setup";
import { fixtureHash } from "./fixture-hash";

export type Role = "admin" | "bearbeiter" | "lesen";

export type NewUser = {
  email?: string;
  password?: string;
  role?: Role;
  active?: boolean;
  mustChangePassword?: boolean;
  failedAttempts?: number;
  lockedUntil?: Date | null;
};

export type UserRecord = {
  id: number;
  email: string;
  password_hash: string;
  role: Role;
  active: boolean;
  must_change_password: boolean;
  failed_attempts: number;
  locked_until: Date | null;
};

export type AuditChange = { feld: string; alt?: string | null; neu?: string | null };

export type AuditRow = {
  id: string; // bigint als Text
  occurred_at: Date;
  actor_id: number | null;
  actor_label: string;
  action: string;
  object_type: string;
  object_id: number | null;
  object_label: string | null;
  parent_type: string | null;
  parent_id: number | null;
  changes: AuditChange[];
};

/** Rohzeile für `insertAuditEntry` (direktes INSERT, nur für Tests der Lese- und Filterlogik). */
export type RawAuditEntry = {
  occurredAt: Date;
  actorId?: number | null;
  actorLabel?: string;
  action?: string;
  objectType?: string;
  objectId?: number | null;
  objectLabel?: string | null;
  parentType?: string | null;
  parentId?: number | null;
  changes?: AuditChange[];
};

export type SessionUserLike = {
  id: number;
  email: string;
  role: Role;
  mustChangePassword: boolean;
};

let counter = 0;
export function uniqueEmail(prefix = "benutzer"): string {
  counter += 1;
  return `${prefix}-${counter}-${randomBytes(3).toString("hex")}@example.test`;
}

export const STANDARD_PASSWORD = ["Ein", "Passwort", "123"].join("-"); // Testwert, kein Geheimnis

function databaseName(prefix: string): string {
  return `${prefix}_${process.pid}_${randomBytes(4).toString("hex")}`;
}

async function withAdmin<T>(fn: (c: pg.Client) => Promise<T>): Promise<T> {
  const admin = new pg.Client({ connectionString: adminDatabaseUrl() });
  await admin.connect();
  try {
    return await fn(admin);
  } finally {
    await admin.end();
  }
}

async function createDatabase(template: string | null): Promise<{ name: string; url: string }> {
  const name = databaseName(template ? "ipms_f" : "ipms_e");
  const clause = template ? ` TEMPLATE "${template}"` : "";
  let lastError: unknown;
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      await withAdmin((c) => c.query(`CREATE DATABASE "${name}"${clause}`));
      return { name, url: urlForDatabase(adminDatabaseUrl(), name) };
    } catch (error) {
      lastError = error;
      await new Promise((r) => setTimeout(r, 100 * (attempt + 1)));
    }
  }
  throw lastError;
}

/** Schließt den Pool der Anwendung (falls vorhanden), damit die Datenbank gelöscht werden kann. */
async function closeApplicationPool(): Promise<void> {
  try {
    const specifier = "../../src/lib/db/pool";
    const mod = (await import(/* @vite-ignore */ specifier)) as {
      getPool: () => { end: () => Promise<void> };
    };
    await mod.getPool().end();
  } catch {
    // Modul fehlt noch oder Pool war nie nötig.
  }
}

/**
 * Pool für Tests. Der `error`-Listener ist nötig: `pool.end()` kehrt zurück, bevor die Sockets
 * geschlossen sind; bricht `DROP DATABASE … WITH (FORCE)` sie dann ab, würde der Pool sonst ein
 * `error` ohne Listener emittieren (unbehandelter Fehler, BUG-1). Fehler bei Abfragen
 * erreichen den Aufrufer weiterhin.
 */
export function createTestPool(connectionString: string, max: number): pg.Pool {
  const pool = new pg.Pool({ connectionString, max });
  pool.on("error", () => undefined);
  return pool;
}

async function dropDatabase(name: string): Promise<void> {
  await withAdmin((c) => c.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`));
}

export type TestDb = {
  readonly name: string;
  readonly url: string;
  /** Eigener Pool für direkte SQL-Zugriffe der Tests. */
  readonly pool: pg.Pool;
  /** Leert audit_log, users und sessions (Identity beginnt wieder bei 1). */
  reset(): Promise<void>;
  /** Alle Zeilen von audit_log, nach id aufsteigend. */
  auditEntries(): Promise<AuditRow[]>;
  /** Fügt eine Zeile direkt in audit_log ein (vorgegebener Zeitpunkt); liefert die id. */
  insertAuditEntry(raw: RawAuditEntry): Promise<string>;
  /** Test-Trigger: jeder INSERT in audit_log scheitert mit SQLSTATE IPT01 (echte Datenbank). */
  failAuditInserts(): Promise<void>;
  /** Test-Trigger: beendet die eigene Verbindung genau beim Schreiben eines Eintrags. */
  dropConnectionOnAuditInsert(): Promise<void>;
  /** Entfernt beide Test-Trigger (immer in finally aufrufen). */
  restoreAuditInserts(): Promise<void>;
  insertUser(user?: NewUser): Promise<UserRecord & { password: string }>;
  getUser(id: number): Promise<UserRecord | undefined>;
  getUserByEmail(email: string): Promise<UserRecord | undefined>;
  allUsers(): Promise<UserRecord[]>;
  sessionCount(userId?: number): Promise<number>;
  /** Als SessionUser, wie ihn die Anwendung an die Logik übergibt (Rolle usw. aus der Zeile). */
  asActor(user: UserRecord): SessionUserLike;
};

/**
 * Leert audit_log, users und sessions. Die Einträge sind für die Anwendung unveränderlich
 * (Trigger); in der Rolle `replica` feuern normale Trigger nicht, auch nicht für TRUNCATE.
 * Der Testserver-Benutzer ist Superuser. Nur hier, nur zum Aufräumen (Art. 10).
 *
 * Übergangsweise (bis I1, Migration 0002_audit.sql): existiert audit_log noch nicht, wird nur
 * users/sessions geleert, damit die bestehenden Tests grün bleiben. Diese Weiche wird in I1
 * entfernt.
 */
async function clearTables(pool: pg.Pool): Promise<void> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL session_replication_role = replica");
    const { rows } = await client.query<{ present: boolean }>(
      "SELECT to_regclass('audit_log') IS NOT NULL AS present",
    );
    const tables = rows[0]?.present ? "audit_log, users, sessions" : "users, sessions";
    await client.query(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

function makeHandle(getState: () => { name: string; url: string; pool: pg.Pool }): TestDb {
  const handle: TestDb = {
    get name() {
      return getState().name;
    },
    get url() {
      return getState().url;
    },
    get pool() {
      return getState().pool;
    },
    async reset() {
      await clearTables(getState().pool);
    },
    async auditEntries() {
      const { rows } = await getState().pool.query<AuditRow>("SELECT * FROM audit_log ORDER BY id");
      return rows;
    },
    async insertAuditEntry(raw) {
      const { rows } = await getState().pool.query<{ id: string }>(
        `INSERT INTO audit_log (occurred_at, actor_id, actor_label, action, object_type,
                                object_id, object_label, parent_type, parent_id, changes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb) RETURNING id`,
        [
          raw.occurredAt,
          raw.actorId ?? null,
          raw.actorLabel ?? "test@example.test",
          raw.action ?? "updated",
          raw.objectType ?? "beispiel",
          raw.objectId ?? null,
          raw.objectLabel ?? null,
          raw.parentType ?? null,
          raw.parentId ?? null,
          JSON.stringify(raw.changes ?? []),
        ],
      );
      return (rows[0] as { id: string }).id;
    },
    async failAuditInserts() {
      await getState().pool.query(`
        CREATE OR REPLACE FUNCTION test_audit_insert_fails() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN
          RAISE EXCEPTION 'Test: Eintrag nicht speicherbar' USING ERRCODE = 'IPT01';
        END;
        $$;
        DROP TRIGGER IF EXISTS test_audit_insert_fails ON audit_log;
        CREATE TRIGGER test_audit_insert_fails BEFORE INSERT ON audit_log
          FOR EACH ROW EXECUTE FUNCTION test_audit_insert_fails();
      `);
    },
    async dropConnectionOnAuditInsert() {
      await getState().pool.query(`
        CREATE OR REPLACE FUNCTION test_audit_insert_disconnects() RETURNS trigger
          LANGUAGE plpgsql AS $$
        BEGIN
          PERFORM pg_terminate_backend(pg_backend_pid());
          RETURN NEW;
        END;
        $$;
        DROP TRIGGER IF EXISTS test_audit_insert_disconnects ON audit_log;
        CREATE TRIGGER test_audit_insert_disconnects BEFORE INSERT ON audit_log
          FOR EACH ROW EXECUTE FUNCTION test_audit_insert_disconnects();
      `);
    },
    async restoreAuditInserts() {
      await getState().pool.query(`
        DROP TRIGGER IF EXISTS test_audit_insert_fails ON audit_log;
        DROP TRIGGER IF EXISTS test_audit_insert_disconnects ON audit_log;
        DROP FUNCTION IF EXISTS test_audit_insert_fails();
        DROP FUNCTION IF EXISTS test_audit_insert_disconnects();
      `);
    },
    async insertUser(user = {}) {
      const password = user.password ?? STANDARD_PASSWORD;
      const { rows } = await getState().pool.query<UserRecord>(
        `INSERT INTO users (email, password_hash, role, active, must_change_password,
                            failed_attempts, locked_until)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [
          user.email ?? uniqueEmail(),
          fixtureHash(password),
          user.role ?? "lesen",
          user.active ?? true,
          user.mustChangePassword ?? false,
          user.failedAttempts ?? 0,
          user.lockedUntil ?? null,
        ],
      );
      return { ...(rows[0] as UserRecord), password };
    },
    async getUser(id) {
      const { rows } = await getState().pool.query<UserRecord>(
        "SELECT * FROM users WHERE id = $1",
        [id],
      );
      return rows[0];
    },
    async getUserByEmail(email) {
      const { rows } = await getState().pool.query<UserRecord>(
        "SELECT * FROM users WHERE email = $1",
        [email],
      );
      return rows[0];
    },
    async allUsers() {
      const { rows } = await getState().pool.query<UserRecord>("SELECT * FROM users ORDER BY id");
      return rows;
    },
    async sessionCount(userId) {
      const { rows } = await getState().pool.query<{ n: number }>(
        userId === undefined
          ? "SELECT count(*)::int AS n FROM sessions"
          : "SELECT count(*)::int AS n FROM sessions WHERE user_id = $1",
        userId === undefined ? [] : [userId],
      );
      return rows[0]?.n ?? 0;
    },
    asActor(user) {
      return {
        id: user.id,
        email: user.email,
        role: user.role,
        mustChangePassword: user.must_change_password,
      };
    },
  };
  return handle;
}

/**
 * Registriert beforeAll/afterAll für eine eigene Datenbank dieser Testdatei (aus der
 * Vorlage mit allen Migrationen), setzt `DATABASE_URL` vor dem ersten Zugriff der
 * Anwendung und räumt am Ende auf. Mit `reset: true` (Standard) werden audit_log, users und
 * sessions vor jedem Test geleert.
 */
export function setupTestDb(options: { reset?: boolean } = {}): TestDb {
  let state: { name: string; url: string; pool: pg.Pool } | undefined;
  let previousUrl: string | undefined;

  beforeAll(async () => {
    const migrationError = inject("ipmsMigrationError");
    if (migrationError) throw new Error(migrationError);
    const { name, url } = await createDatabase(inject("ipmsTemplateDb"));
    previousUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = url;
    state = { name, url, pool: createTestPool(url, 4) };
  });

  afterAll(async () => {
    if (!state) return;
    await closeApplicationPool();
    await state.pool.end();
    await dropDatabase(state.name);
    if (previousUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousUrl;
  });

  if (options.reset !== false) {
    beforeEach(async () => {
      if (state) await clearTables(state.pool);
    });
  }

  return makeHandle(() => {
    if (!state) throw new Error("Testdatenbank ist noch nicht bereit (nur in Tests verwenden).");
    return state;
  });
}

/** Leere Datenbank ohne Schema (für Tests des Migrationsrunners). */
export function setupEmptyDb(): { readonly url: string; readonly pool: pg.Pool } {
  let state: { name: string; url: string; pool: pg.Pool } | undefined;
  beforeAll(async () => {
    const { name, url } = await createDatabase(null);
    state = { name, url, pool: createTestPool(url, 2) };
  });
  afterAll(async () => {
    if (!state) return;
    await state.pool.end();
    await dropDatabase(state.name);
  });
  return {
    get url() {
      if (!state) throw new Error("Datenbank ist noch nicht bereit.");
      return state.url;
    },
    get pool() {
      if (!state) throw new Error("Datenbank ist noch nicht bereit.");
      return state.pool;
    },
  };
}

/** Findet einen Port, auf dem niemand lauscht (für "Datenbank nicht erreichbar"). */
export async function closedPort(): Promise<number> {
  const { createServer } = await import("node:net");
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
    server.on("error", reject);
  });
}
