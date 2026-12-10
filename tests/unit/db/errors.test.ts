import pg from "pg";
import { afterEach, beforeAll, afterAll, describe, expect, it, vi } from "vitest";
import { captureConsole, errorText } from "../../support/console";
import { adminDatabaseUrl, urlForDatabase } from "../../support/db-global-setup";
import { closedPort, setupTestDb } from "../../support/db";

// Klassifizierung von Datenbankfehlern (REQ-001, 8), geprüft am echten Verhalten von withTransaction:
// Verbindungsfehler und Abbrüche → DatabaseUnavailableError, andere Fehler bleiben erkennbar.
type PoolModule = typeof import("../../../src/lib/db/pool");

const db = setupTestDb({ reset: false });
let original: string | undefined;
let loaded: PoolModule | undefined;

async function freshPool(url: string): Promise<PoolModule> {
  process.env.DATABASE_URL = url;
  vi.resetModules();
  loaded = (await import("../../../src/lib/db/pool")) as PoolModule;
  return loaded;
}

beforeAll(() => {
  original = process.env.DATABASE_URL;
});

afterEach(async () => {
  if (loaded)
    await loaded
      .getPool()
      .end()
      .catch(() => undefined);
  loaded = undefined;
});

afterAll(() => {
  if (original === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = original;
});

describe("DatabaseUnavailableError", () => {
  it("REQ-001: [8] ECONNREFUSED (geschlossener Port) wird als DatabaseUnavailableError klassifiziert", async () => {
    const port = await closedPort();
    const mod = await freshPool(`postgres://ipms:Geheim-Passwort-42@127.0.0.1:${port}/ipms`);
    const { error } = await captureConsole(() =>
      mod.withTransaction(async (client) => client.query("SELECT 1")),
    );
    expect(error).toBeInstanceOf(mod.DatabaseUnavailableError);
    expect((error as { cause?: unknown }).cause).toBeDefined();
  });

  it("REQ-001: [8] die URL im Fehlertext und im Protokoll enthält keinen Passwortteil", async () => {
    const port = await closedPort();
    const probe = "Geheim-Passwort-42";
    const mod = await freshPool(`postgres://ipms:${probe}@127.0.0.1:${port}/ipms`);
    const { error, output } = await captureConsole(() =>
      mod.withTransaction(async (client) => client.query("SELECT 1")),
    );
    expect(error).toBeInstanceOf(mod.DatabaseUnavailableError);
    expect(errorText(error)).not.toContain(probe);
    expect(output).not.toContain(probe);
    expect(encodeURIComponent(probe)).toBe(probe);
  });

  it("REQ-001: [8] SQLSTATE 57P (Verbindung vom Server beendet) wird als DatabaseUnavailableError klassifiziert", async () => {
    const mod = await freshPool(db.url);
    const error = await mod
      .withTransaction(async (client) => {
        await client.query("SELECT pg_terminate_backend(pg_backend_pid())");
      })
      .then(
        () => undefined,
        (e: unknown) => e,
      );
    expect(error).toBeInstanceOf(mod.DatabaseUnavailableError);
  });

  it("REQ-001: [8] eine Datenbank, die keine Verbindungen annimmt (SQLSTATE 55000 beim Verbindungsaufbau), ist nicht verfügbar", async () => {
    const admin = new pg.Client({ connectionString: adminDatabaseUrl() });
    await admin.connect();
    const name = `${db.name}_gesperrt`;
    try {
      await admin.query(`CREATE DATABASE "${name}"`);
      await admin.query(`ALTER DATABASE "${name}" ALLOW_CONNECTIONS false`);
      const mod = await freshPool(urlForDatabase(adminDatabaseUrl(), name));
      const error = await mod
        .withTransaction(async (client) => client.query("SELECT 1"))
        .then(
          () => undefined,
          (e: unknown) => e,
        );
      expect(error).toBeInstanceOf(mod.DatabaseUnavailableError);
      await mod
        .getPool()
        .end()
        .catch(() => undefined);
      loaded = undefined;
    } finally {
      await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await admin.end();
    }
  });

  it("REQ-001: [8] andere Datenbankfehler (Division durch null) sind kein DatabaseUnavailableError und bleiben erkennbar", async () => {
    const mod = await freshPool(db.url);
    const error = await mod
      .withTransaction(async (client) => client.query("SELECT 1/0"))
      .then(
        () => undefined,
        (e: unknown) => e,
      );
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(mod.DatabaseUnavailableError);
    const code =
      (error as { code?: string }).code ?? (error as { cause?: { code?: string } }).cause?.code;
    expect(code).toBe("22012");
  });

  it("REQ-001: [8] withTransaction rollt bei einem Fehler zurück und gibt die Verbindung frei", async () => {
    const mod = await freshPool(db.url);
    await mod.withTransaction((c) => c.query("CREATE TABLE tx_probe (x int)"));
    await mod
      .withTransaction(async (c) => {
        await c.query("INSERT INTO tx_probe VALUES (1)");
        throw new Error("Abbruch im Test");
      })
      .catch(() => undefined);
    const { rows } = await db.pool.query("SELECT count(*)::int AS n FROM tx_probe");
    expect(rows[0].n).toBe(0);
    // Viele Durchläufe belegen keine Verbindungen dauerhaft
    for (let i = 0; i < 25; i++) {
      await mod.withTransaction((c) => c.query("SELECT 1")).catch(() => undefined);
    }
  });
});
