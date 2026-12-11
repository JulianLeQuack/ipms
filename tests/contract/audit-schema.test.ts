import path from "node:path";
import pg from "pg";
import { beforeAll, describe, expect, it } from "vitest";
import { migrate } from "../../src/lib/db/migrate";
import { setupEmptyDb } from "../support/db";

// Vertragstest zu design.md "Datenmodell" (Migration 0002_audit.sql, ADR 0005).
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

beforeAll(async () => {
  await migrateOnce();
});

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
     FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`,
    [table],
  );
  return Object.fromEntries(rows.map((r) => [r.column_name, r]));
}

async function sqlState(promise: Promise<unknown>): Promise<string | undefined> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error, "erwartet einen Datenbankfehler").toBeInstanceOf(Error);
  return (error as pg.DatabaseError).code;
}

let counter = 0;
type Row = Partial<{
  actor_id: number | null;
  actor_label: string;
  action: string;
  object_type: string;
  object_id: number | null;
  object_label: string | null;
  parent_type: string | null;
  parent_id: number | null;
  changes: string;
}>;

/** INSERT mit gültigen Vorgaben, einzelne Spalten überschreibbar. */
function insert(row: Row = {}): Promise<pg.QueryResult<{ id: string }>> {
  counter += 1;
  const r = {
    actor_id: null,
    actor_label: `schema-${counter}@example.test`,
    action: "updated",
    object_type: "beispiel",
    object_id: counter,
    object_label: `Objekt ${counter}`,
    parent_type: null,
    parent_id: null,
    changes: "[]",
    ...row,
  };
  return db.pool.query(
    `INSERT INTO audit_log (occurred_at, actor_id, actor_label, action, object_type, object_id,
                            object_label, parent_type, parent_id, changes)
     VALUES (now(), $1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb) RETURNING id`,
    [
      r.actor_id,
      r.actor_label,
      r.action,
      r.object_type,
      r.object_id,
      r.object_label,
      r.parent_type,
      r.parent_id,
      r.changes,
    ],
  );
}

async function snapshot(): Promise<unknown[]> {
  const { rows } = await db.pool.query("SELECT * FROM audit_log ORDER BY id");
  return rows;
}

describe("Schema audit_log", () => {
  it("REQ-011: [1] audit_log hat genau die Spalten, Typen und Vorgaben aus design.md", async () => {
    const c = await columns("audit_log");
    expect(Object.keys(c).sort()).toEqual(
      [
        "action",
        "actor_id",
        "actor_label",
        "changes",
        "id",
        "object_id",
        "object_label",
        "object_type",
        "occurred_at",
        "parent_id",
        "parent_type",
      ].sort(),
    );
    expect(c.id).toMatchObject({
      data_type: "bigint",
      is_identity: "YES",
      identity_generation: "ALWAYS",
      is_nullable: "NO",
    });
    expect(c.occurred_at).toMatchObject({
      data_type: "timestamp with time zone",
      is_nullable: "NO",
    });
    expect(c.actor_id).toMatchObject({ data_type: "integer", is_nullable: "YES" });
    expect(c.actor_label).toMatchObject({ data_type: "text", is_nullable: "NO" });
    expect(c.action).toMatchObject({ data_type: "text", is_nullable: "NO" });
    expect(c.object_type).toMatchObject({ data_type: "text", is_nullable: "NO" });
    expect(c.object_id).toMatchObject({ data_type: "integer", is_nullable: "YES" });
    expect(c.object_label).toMatchObject({ data_type: "text", is_nullable: "YES" });
    expect(c.parent_type).toMatchObject({ data_type: "text", is_nullable: "YES" });
    expect(c.parent_id).toMatchObject({ data_type: "integer", is_nullable: "YES" });
    expect(c.changes).toMatchObject({ data_type: "jsonb", is_nullable: "NO" });
    expect(c.changes?.column_default).toMatch(/'\[\]'::jsonb/);
  });

  it("REQ-011: [1] id ist GENERATED ALWAYS: ein vorgegebener Wert wird abgelehnt", async () => {
    const code = await sqlState(
      db.pool.query(
        `INSERT INTO audit_log (id, occurred_at, actor_label, action, object_type)
         VALUES (999, now(), 'x@example.test', 'created', 'beispiel')`,
      ),
    );
    expect(code).toBe("428C9");
  });

  it("REQ-010: [1] INSERT und SELECT sind erlaubt, changes ist als Objekte lesbar, id fortlaufend", async () => {
    const first = await insert({
      action: "updated",
      changes: JSON.stringify([{ feld: "Rolle", alt: "Lesen", neu: "Admin" }]),
    });
    const second = await insert();
    expect(Number(second.rows[0]?.id)).toBeGreaterThan(Number(first.rows[0]?.id));
    const { rows } = await db.pool.query("SELECT changes FROM audit_log WHERE id = $1", [
      first.rows[0]?.id,
    ]);
    expect(rows[0]?.changes).toEqual([{ feld: "Rolle", alt: "Lesen", neu: "Admin" }]);
  });

  it("REQ-010: [1] actor_id darf leer sein (System, unbekannte E-Mail); sonst muss der Benutzer existieren", async () => {
    await insert({ actor_id: null });
    expect(await sqlState(insert({ actor_id: 424242 }))).toBe("23503");
  });

  it("REQ-010: [1] jede der acht Aktionen ist erlaubt, andere werden abgelehnt (CHECK)", async () => {
    for (const action of [
      "created",
      "updated",
      "deleted",
      "password_changed",
      "login_succeeded",
      "login_failed",
      "account_locked",
      "logout",
    ]) {
      await insert({ action });
    }
    expect(await sqlState(insert({ action: "gelöscht" }))).toBe("23514");
    expect(await sqlState(insert({ action: "" }))).toBe("23514");
  });

  it("REQ-010: [1] Objekttyp muss dem Muster ^[a-z][a-z_]{0,39}$ entsprechen (CHECK)", async () => {
    await insert({ object_type: "a" });
    await insert({ object_type: "beispiel_kind" });
    await insert({ object_type: "a".repeat(40) });
    for (const bad of ["Akte", "1akte", "_akte", "akte-1", "", "a".repeat(41), "akte kind"]) {
      expect(await sqlState(insert({ object_type: bad })), `Typ "${bad}"`).toBe("23514");
    }
  });

  it("REQ-103: [4] actor_label hat 1 bis 254 Zeichen (CHECK)", async () => {
    await insert({ actor_label: "x" });
    await insert({ actor_label: "a".repeat(254) });
    expect(await sqlState(insert({ actor_label: "" }))).toBe("23514");
    expect(await sqlState(insert({ actor_label: "a".repeat(255) }))).toBe("23514");
  });

  it("REQ-010: [1] changes muss ein JSON-Array sein (CHECK)", async () => {
    await insert({ changes: "[]" });
    expect(await sqlState(insert({ changes: "{}" }))).toBe("23514");
    expect(await sqlState(insert({ changes: '"text"' }))).toBe("23514");
    expect(await sqlState(insert({ changes: "null" }))).toBe("23514");
  });

  it("REQ-104: [8] übergeordnetes Objekt: Typ und ID gibt es nur zusammen (CHECK)", async () => {
    await insert({ parent_type: "akte", parent_id: 7 });
    expect(await sqlState(insert({ parent_type: "akte", parent_id: null }))).toBe("23514");
    expect(await sqlState(insert({ parent_type: null, parent_id: 7 }))).toBe("23514");
    expect(await sqlState(insert({ parent_type: "Akte", parent_id: 7 }))).toBe("23514");
  });

  it("REQ-102: [11] Anmelde- und Benutzereinträge haben kein übergeordnetes Objekt (CHECK)", async () => {
    for (const type of ["login", "user"]) {
      await insert({ object_type: type });
      expect(
        await sqlState(insert({ object_type: type, parent_type: "akte", parent_id: 1 })),
        type,
      ).toBe("23514");
    }
  });

  it("REQ-012: [1] Indizes aus design.md sind angelegt", async () => {
    const { rows } = await db.pool.query<{ indexname: string; indexdef: string }>(
      `SELECT indexname, indexdef FROM pg_indexes
       WHERE schemaname = 'public' AND tablename = 'audit_log'`,
    );
    const byName = Object.fromEntries(rows.map((r) => [r.indexname, r.indexdef]));
    expect(byName.audit_log_pkey).toMatch(/\(id\)/);
    expect(byName.audit_log_time_idx).toMatch(/\(occurred_at, id\)/);
    expect(byName.audit_log_object_idx).toMatch(/\(object_type, object_id, occurred_at, id\)/);
    expect(byName.audit_log_parent_idx).toMatch(
      /\(parent_type, parent_id, occurred_at, id\) WHERE \(?parent_type IS NOT NULL\)?/,
    );
    expect(byName.audit_log_actor_idx).toMatch(/\(actor_id\)/);
  });

  it("REQ-011: [2] UPDATE wird mit SQLSTATE IP011 abgelehnt, der Inhalt bleibt unverändert", async () => {
    await insert({ actor_label: "update-ziel@example.test" });
    const before = await snapshot();
    expect(
      await sqlState(
        db.pool.query("UPDATE audit_log SET actor_label = 'manipuliert@example.test'"),
      ),
    ).toBe("IP011");
    expect(
      await sqlState(
        db.pool.query(
          "UPDATE audit_log SET changes = '[]'::jsonb WHERE id = (SELECT min(id) FROM audit_log)",
        ),
      ),
    ).toBe("IP011");
    expect(await snapshot()).toEqual(before);
  });

  it("REQ-011: [2] UPDATE ohne Treffer wird ebenfalls abgelehnt (Statement-Trigger)", async () => {
    const before = await snapshot();
    expect(
      await sqlState(db.pool.query("UPDATE audit_log SET actor_label = 'x' WHERE id = -1")),
    ).toBe("IP011");
    expect(await snapshot()).toEqual(before);
  });

  it("REQ-011: [2] DELETE wird mit SQLSTATE IP011 abgelehnt (mit und ohne Treffer)", async () => {
    await insert();
    const before = await snapshot();
    expect(await sqlState(db.pool.query("DELETE FROM audit_log"))).toBe("IP011");
    expect(await sqlState(db.pool.query("DELETE FROM audit_log WHERE id = -1"))).toBe("IP011");
    expect(await snapshot()).toEqual(before);
  });

  it("REQ-011: [2] TRUNCATE wird mit SQLSTATE IP011 abgelehnt", async () => {
    await insert();
    const before = await snapshot();
    expect(await sqlState(db.pool.query("TRUNCATE audit_log"))).toBe("IP011");
    expect(await snapshot()).toEqual(before);
  });

  it("REQ-011: [4] TRUNCATE users CASCADE scheitert ebenfalls und lässt Benutzer und Einträge stehen", async () => {
    await db.pool.query(
      `INSERT INTO users (email, password_hash, role) VALUES ('cascade@example.test', 'x', 'lesen')`,
    );
    await insert();
    const before = await snapshot();
    const users = await db.pool.query("SELECT id FROM users ORDER BY id");
    expect(await sqlState(db.pool.query("TRUNCATE users CASCADE"))).toBe("IP011");
    expect(await snapshot()).toEqual(before);
    expect((await db.pool.query("SELECT id FROM users ORDER BY id")).rows).toEqual(users.rows);
  });

  it("REQ-011: [4] ein Benutzer mit Einträgen kann nicht gelöscht werden (23503), Einträge bleiben", async () => {
    const { rows } = await db.pool.query<{ id: number }>(
      `INSERT INTO users (email, password_hash, role) VALUES ('mit-eintrag@example.test', 'x', 'lesen')
       RETURNING id`,
    );
    const id = rows[0]?.id as number;
    await insert({ actor_id: id, actor_label: "mit-eintrag@example.test" });
    const before = await snapshot();
    expect(await sqlState(db.pool.query("DELETE FROM users WHERE id = $1", [id]))).toBe("23503");
    expect(await snapshot()).toEqual(before);
    // Ein Benutzer ohne Einträge bleibt löschbar.
    const other = await db.pool.query<{ id: number }>(
      `INSERT INTO users (email, password_hash, role) VALUES ('ohne-eintrag@example.test', 'x', 'lesen')
       RETURNING id`,
    );
    await db.pool.query("DELETE FROM users WHERE id = $1", [other.rows[0]?.id]);
  });

  it("REQ-011: [2] ein fehlerhafter Befehl (Typfehler) ändert ebenfalls nichts", async () => {
    const before = await snapshot();
    await expect(
      db.pool.query("UPDATE audit_log SET occurred_at = 'kein Zeitpunkt'"),
    ).rejects.toBeInstanceOf(Error);
    expect(await snapshot()).toEqual(before);
  });

  it("REQ-010: [1] zweiter Lauf von migrate ändert nichts", async () => {
    const before = await db.pool.query("SELECT id, applied_at FROM schema_migrations ORDER BY id");
    expect(before.rows.map((r: { id: string }) => r.id)).toContain("0002_audit.sql");
    const entries = await snapshot();
    await migrateOnce();
    const after = await db.pool.query("SELECT id, applied_at FROM schema_migrations ORDER BY id");
    expect(after.rows).toEqual(before.rows);
    expect(await snapshot()).toEqual(entries);
    expect(Object.keys(await columns("audit_log"))).toHaveLength(11);
  });
});
