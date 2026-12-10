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
  /** Leert users und sessions (Identity beginnt wieder bei 1). */
  reset(): Promise<void>;
  insertUser(user?: NewUser): Promise<UserRecord & { password: string }>;
  getUser(id: number): Promise<UserRecord | undefined>;
  getUserByEmail(email: string): Promise<UserRecord | undefined>;
  allUsers(): Promise<UserRecord[]>;
  sessionCount(userId?: number): Promise<number>;
  /** Als SessionUser, wie ihn die Anwendung an die Logik übergibt (Rolle usw. aus der Zeile). */
  asActor(user: UserRecord): SessionUserLike;
};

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
      await getState().pool.query("TRUNCATE users, sessions RESTART IDENTITY CASCADE");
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
 * Anwendung und räumt am Ende auf. Mit `reset: true` (Standard) werden users und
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
      if (state) await state.pool.query("TRUNCATE users, sessions RESTART IDENTITY CASCADE");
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
