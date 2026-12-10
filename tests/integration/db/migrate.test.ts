import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type pg from "pg";
import { afterAll, describe, expect, it } from "vitest";
import { migrate } from "../../../src/lib/db/migrate";
import { setupEmptyDb } from "../../support/db";

const db = setupEmptyDb();
const dirs: string[] = [];

afterAll(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});

function migrationsDir(files: Record<string, string>): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), "ipms-migrations-"));
  dirs.push(dir);
  // absichtlich in "falscher" Reihenfolge schreiben
  for (const name of Object.keys(files).reverse())
    writeFileSync(path.join(dir, name), files[name]!);
  return dir;
}

// Der Runner läuft in der Transaktion des Aufrufers (Design: Start, ein Advisory Lock).
async function run(dir: string, client?: pg.PoolClient): Promise<void> {
  const own = client ?? (await db.pool.connect());
  try {
    await own.query("BEGIN");
    await migrate(own, dir);
    await own.query("COMMIT");
  } catch (error) {
    await own.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    if (!client) own.release();
  }
}

async function log(): Promise<string[]> {
  const { rows } = await db.pool.query<{ name: string }>("SELECT name FROM mig_log ORDER BY n");
  return rows.map((r) => r.name);
}

describe("Migrationsrunner", () => {
  it("REQ-005: [1] wendet Dateien in der Reihenfolge des Dateinamens an", async () => {
    const dir = migrationsDir({
      "0001_basis.sql":
        "CREATE TABLE mig_log (n serial PRIMARY KEY, name text NOT NULL); INSERT INTO mig_log (name) VALUES ('a');",
      "0002_zwei.sql": "INSERT INTO mig_log (name) VALUES ('b');",
      "0010_zehn.sql": "INSERT INTO mig_log (name) VALUES ('c');",
      "0003_drei.sql": "INSERT INTO mig_log (name) VALUES ('d');",
    });
    await run(dir);
    expect(await log()).toEqual(["a", "b", "d", "c"]);
    const { rows } = await db.pool.query("SELECT id FROM schema_migrations");
    expect(rows).toHaveLength(4);
  });

  it("REQ-005: [1] bereits angewandte Migrationen werden übersprungen, neue ergänzt", async () => {
    const before = await db.pool.query("SELECT id, applied_at FROM schema_migrations ORDER BY id");
    const dir = migrationsDir({
      "0001_basis.sql":
        "CREATE TABLE mig_log (n serial PRIMARY KEY, name text NOT NULL); INSERT INTO mig_log (name) VALUES ('a');",
      "0002_zwei.sql": "INSERT INTO mig_log (name) VALUES ('b');",
      "0010_zehn.sql": "INSERT INTO mig_log (name) VALUES ('c');",
      "0003_drei.sql": "INSERT INTO mig_log (name) VALUES ('d');",
      "0011_neu.sql": "INSERT INTO mig_log (name) VALUES ('e');",
    });
    await run(dir);
    expect(await log()).toEqual(["a", "b", "d", "c", "e"]);
    const after = await db.pool.query("SELECT id, applied_at FROM schema_migrations ORDER BY id");
    expect(after.rowCount).toBe((before.rowCount ?? 0) + 1);
    for (const row of before.rows) {
      expect(after.rows.find((r) => r.id === row.id)?.applied_at).toEqual(row.applied_at);
    }
    // ein weiterer Lauf ändert nichts
    await run(dir);
    expect(await log()).toEqual(["a", "b", "d", "c", "e"]);
  });

  it("REQ-005: [1] eine fehlerhafte Migration wirft mit Dateinamen und wird zurückgerollt", async () => {
    const tableCountBefore = (
      await db.pool.query(
        "SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public'",
      )
    ).rows[0].n;
    const dir = migrationsDir({
      "0001_basis.sql":
        "CREATE TABLE mig_log (n serial PRIMARY KEY, name text NOT NULL); INSERT INTO mig_log (name) VALUES ('a');",
      "0002_zwei.sql": "INSERT INTO mig_log (name) VALUES ('b');",
      "0010_zehn.sql": "INSERT INTO mig_log (name) VALUES ('c');",
      "0003_drei.sql": "INSERT INTO mig_log (name) VALUES ('d');",
      "0011_neu.sql": "INSERT INTO mig_log (name) VALUES ('e');",
      "0012_kaputt.sql":
        "CREATE TABLE mig_halb (x int); INSERT INTO mig_log (name) VALUES ('f'); SELECT 1/0;",
    });
    const error = await run(dir).then(
      () => undefined,
      (e: unknown) => e,
    );
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toContain("0012_kaputt.sql");
    // nichts von der fehlerhaften Migration bleibt übrig
    const exists = await db.pool.query("SELECT to_regclass('public.mig_halb') AS t");
    expect(exists.rows[0].t).toBeNull();
    expect(await log()).toEqual(["a", "b", "d", "c", "e"]);
    const tableCountAfter = (
      await db.pool.query(
        "SELECT count(*)::int AS n FROM information_schema.tables WHERE table_schema = 'public'",
      )
    ).rows[0].n;
    expect(tableCountAfter).toBe(tableCountBefore);
    const { rows } = await db.pool.query(
      "SELECT id FROM schema_migrations WHERE id LIKE '%kaputt%'",
    );
    expect(rows).toHaveLength(0);
  });

  it("REQ-005: [1] ein leeres Verzeichnis ist kein Fehler", async () => {
    const dir = migrationsDir({});
    await expect(run(dir)).resolves.toBeUndefined();
  });
});
