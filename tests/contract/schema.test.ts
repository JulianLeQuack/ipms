import path from "node:path";
import pg from "pg";
import { describe, expect, it } from "vitest";
import { migrate } from "../../src/lib/db/migrate";
import { setupEmptyDb } from "../support/db";

const MIGRATIONS = path.resolve("db/migrations");

const db = setupEmptyDb();

async function migrateOnce(): Promise<void> {
  const client = await db.pool.connect();
  try {
    await client.query("BEGIN");
    await migrate(client, MIGRATIONS);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

type Column = {
  column_name: string;
  data_type: string;
  is_nullable: "YES" | "NO";
  column_default: string | null;
  is_identity: "YES" | "NO";
  identity_generation: string | null;
};

async function columns(table: string): Promise<Record<string, Column>> {
  const { rows } = await db.pool.query<Column>(
    `SELECT column_name, data_type, is_nullable, column_default, is_identity, identity_generation
     FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = $1`,
    [table],
  );
  return Object.fromEntries(rows.map((r) => [r.column_name, r]));
}

async function expectSqlState(promise: Promise<unknown>, code: string): Promise<void> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error, `erwartet SQLSTATE ${code}`).toBeInstanceOf(Error);
  expect((error as pg.DatabaseError).code).toBe(code);
}

describe("Schema nach migrate", () => {
  it("REQ-005: [1] migrate legt users, sessions und schema_migrations an", async () => {
    await migrateOnce();
    const { rows } = await db.pool.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`,
    );
    const names = rows.map((r) => r.table_name);
    expect(names).toEqual(expect.arrayContaining(["users", "sessions", "schema_migrations"]));
  });

  it("REQ-001: [3] users hat die Spalten, Typen und Vorgaben aus design.md", async () => {
    const c = await columns("users");
    expect(Object.keys(c).sort()).toEqual(
      [
        "active",
        "created_at",
        "email",
        "failed_attempts",
        "id",
        "locked_until",
        "must_change_password",
        "password_hash",
        "role",
      ].sort(),
    );
    expect(c.id).toMatchObject({
      data_type: "integer",
      is_identity: "YES",
      identity_generation: "ALWAYS",
    });
    for (const name of ["email", "password_hash", "role"]) {
      expect(c[name]).toMatchObject({ data_type: "text", is_nullable: "NO" });
    }
    expect(c.active).toMatchObject({ data_type: "boolean", is_nullable: "NO" });
    expect(c.active?.column_default).toBe("true");
    expect(c.must_change_password).toMatchObject({ data_type: "boolean", is_nullable: "NO" });
    expect(c.must_change_password?.column_default).toBe("true");
    expect(c.failed_attempts).toMatchObject({ data_type: "integer", is_nullable: "NO" });
    expect(c.failed_attempts?.column_default).toBe("0");
    expect(c.locked_until).toMatchObject({
      data_type: "timestamp with time zone",
      is_nullable: "YES",
    });
    expect(c.created_at).toMatchObject({
      data_type: "timestamp with time zone",
      is_nullable: "NO",
    });
    expect(c.created_at?.column_default).toMatch(/now\(\)/);
  });

  it("REQ-001: [5] sessions hat die Spalten aus design.md", async () => {
    const c = await columns("sessions");
    expect(Object.keys(c).sort()).toEqual(
      ["created_at", "last_activity", "token_hash", "user_id"].sort(),
    );
    expect(c.token_hash).toMatchObject({ data_type: "bytea", is_nullable: "NO" });
    expect(c.user_id).toMatchObject({ data_type: "integer", is_nullable: "NO" });
    expect(c.created_at).toMatchObject({
      data_type: "timestamp with time zone",
      is_nullable: "NO",
    });
    expect(c.last_activity).toMatchObject({
      data_type: "timestamp with time zone",
      is_nullable: "NO",
    });
  });

  it("REQ-005: [1] schema_migrations hat id (Text, Primärschlüssel) und applied_at", async () => {
    const c = await columns("schema_migrations");
    expect(c.id).toMatchObject({ data_type: "text", is_nullable: "NO" });
    expect(c.applied_at).toMatchObject({
      data_type: "timestamp with time zone",
      is_nullable: "NO",
    });
    const { rows } = await db.pool.query(
      `SELECT 1 FROM information_schema.table_constraints
       WHERE table_name = 'schema_migrations' AND constraint_type = 'PRIMARY KEY'`,
    );
    expect(rows).toHaveLength(1);
  });

  it("REQ-004: [2] eindeutiger Index users_email_key auf email", async () => {
    const { rows } = await db.pool.query<{ indexdef: string }>(
      `SELECT indexdef FROM pg_indexes
       WHERE schemaname = 'public' AND tablename = 'users' AND indexname = 'users_email_key'`,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.indexdef).toMatch(
      /CREATE UNIQUE INDEX users_email_key ON public\.users .*\(email\)/,
    );
  });

  it("REQ-004: [2] doppelte E-Mail wird von der Datenbank mit 23505 abgelehnt", async () => {
    await db.pool.query(
      `INSERT INTO users (email, password_hash, role) VALUES ('a@example.test', 'x', 'lesen')`,
    );
    await expectSqlState(
      db.pool.query(
        `INSERT INTO users (email, password_hash, role) VALUES ('a@example.test', 'y', 'admin')`,
      ),
      "23505",
    );
  });

  it("REQ-003: [1] CHECK auf die Rolle: nur admin, bearbeiter, lesen", async () => {
    for (const role of ["admin", "bearbeiter", "lesen"]) {
      await db.pool.query(`INSERT INTO users (email, password_hash, role) VALUES ($1, 'x', $2)`, [
        `rolle-${role}@example.test`,
        role,
      ]);
    }
    await expectSqlState(
      db.pool.query(
        `INSERT INTO users (email, password_hash, role) VALUES ('root@example.test', 'x', 'root')`,
      ),
      "23514",
    );
  });

  it("REQ-001: [3] CHECK auf failed_attempts: 0 bis 4 erlaubt, 5 und -1 abgelehnt", async () => {
    for (const n of [0, 4]) {
      await db.pool.query(
        `INSERT INTO users (email, password_hash, role, failed_attempts)
         VALUES ($1, 'x', 'lesen', $2)`,
        [`fehl-${n}@example.test`, n],
      );
    }
    for (const n of [5, -1]) {
      await expectSqlState(
        db.pool.query(
          `INSERT INTO users (email, password_hash, role, failed_attempts)
           VALUES ($1, 'x', 'lesen', $2)`,
          [`fehl-x${n}@example.test`, n],
        ),
        "23514",
      );
    }
  });

  it("REQ-001: [3] Vorgabewerte: aktiv, Pflicht zum Passwortwechsel, keine Fehlversuche", async () => {
    const { rows } = await db.pool.query(
      `INSERT INTO users (email, password_hash, role)
       VALUES ('defaults@example.test', 'x', 'lesen')
       RETURNING active, must_change_password, failed_attempts, locked_until, created_at`,
    );
    expect(rows[0]).toMatchObject({
      active: true,
      must_change_password: true,
      failed_attempts: 0,
      locked_until: null,
    });
    expect(rows[0].created_at).toBeInstanceOf(Date);
  });

  it("REQ-001: [5] id ist GENERATED ALWAYS: ein vorgegebener Wert wird abgelehnt", async () => {
    await expectSqlState(
      db.pool.query(
        `INSERT INTO users (id, email, password_hash, role)
         VALUES (999, 'id@example.test', 'x', 'lesen')`,
      ),
      "428C9",
    );
  });

  it("REQ-004: [5] Sitzungen verweisen auf Benutzer; Löschen des Benutzers löscht sie (CASCADE)", async () => {
    const { rows } = await db.pool.query<{ id: number }>(
      `INSERT INTO users (email, password_hash, role)
       VALUES ('sess@example.test', 'x', 'lesen') RETURNING id`,
    );
    const id = rows[0]?.id as number;
    await db.pool.query(
      `INSERT INTO sessions (token_hash, user_id, created_at, last_activity)
       VALUES (decode('aa', 'hex'), $1, now(), now())`,
      [id],
    );
    await expectSqlState(
      db.pool.query(
        `INSERT INTO sessions (token_hash, user_id, created_at, last_activity)
         VALUES (decode('bb', 'hex'), 424242, now(), now())`,
      ),
      "23503",
    );
    await db.pool.query("DELETE FROM users WHERE id = $1", [id]);
    const left = await db.pool.query("SELECT 1 FROM sessions WHERE user_id = $1", [id]);
    expect(left.rowCount).toBe(0);
  });

  it("REQ-001: [5] Index sessions_user_id_idx auf user_id und Primärschlüssel token_hash", async () => {
    const { rows } = await db.pool.query<{ indexname: string; indexdef: string }>(
      `SELECT indexname, indexdef FROM pg_indexes
       WHERE schemaname = 'public' AND tablename = 'sessions'`,
    );
    const names = rows.map((r) => r.indexname);
    expect(names).toContain("sessions_user_id_idx");
    const pk = rows.find((r) => r.indexname === "sessions_pkey");
    expect(pk?.indexdef).toMatch(/\(token_hash\)/);
  });

  it("REQ-005: [1] zweiter Lauf von migrate ändert nichts", async () => {
    const before = await db.pool.query("SELECT id, applied_at FROM schema_migrations ORDER BY id");
    expect(before.rowCount).toBeGreaterThanOrEqual(1);
    await migrateOnce();
    const after = await db.pool.query("SELECT id, applied_at FROM schema_migrations ORDER BY id");
    expect(after.rows).toEqual(before.rows);
    const users = await columns("users");
    expect(Object.keys(users)).toHaveLength(9);
  });
});
