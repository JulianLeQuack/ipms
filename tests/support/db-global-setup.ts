import path from "node:path";
import pg from "pg";
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    /** Name der Vorlagen-Datenbank dieses Laufs (mit allen Migrationen). */
    ipmsTemplateDb: string;
    /** Leer, wenn die Migrationen angewandt werden konnten; sonst die Fehlermeldung. */
    ipmsMigrationError: string;
  }
}

export const DEFAULT_TEST_DATABASE_URL = "postgres://postgres@127.0.0.1:5432/postgres";

export function adminDatabaseUrl(): string {
  return process.env.IPMS_TEST_DATABASE_URL || DEFAULT_TEST_DATABASE_URL;
}

export function urlForDatabase(base: string, name: string): string {
  const url = new URL(base);
  url.pathname = `/${name}`;
  return url.toString();
}

/** Ohne Passwortteil, für Meldungen. */
function redact(base: string): string {
  const url = new URL(base);
  url.password = "";
  return url.toString();
}

export default async function setup(project: TestProject) {
  const base = adminDatabaseUrl();
  const admin = new pg.Client({ connectionString: base });
  try {
    await admin.connect();
  } catch (error) {
    // Kein Überspringen (Art. 10): ohne Datenbank schlagen die Tests fehl.
    throw new Error(
      `PostgreSQL ist nicht erreichbar (IPMS_TEST_DATABASE_URL=${redact(base)}). ` +
        `Lokal mit "make db-up" starten oder die Variable setzen. Ursache: ${
          error instanceof Error ? error.message : String(error)
        }`,
    );
  }

  const template = `ipms_t_${process.pid}_${Date.now().toString(36)}`;
  await admin.query(`CREATE DATABASE "${template}"`);

  let migrationError = "";
  const client = new pg.Client({ connectionString: urlForDatabase(base, template) });
  await client.connect();
  try {
    // Echter Migrationsrunner der Anwendung. Fehlt er noch (rote Phase) oder ist er fehlerhaft,
    // wird das nicht hier, sondern in jedem Test gemeldet, der die Datenbank braucht.
    const specifier = "../../src/lib/db/migrate";
    const { migrate } = (await import(/* @vite-ignore */ specifier)) as {
      migrate: (c: pg.ClientBase, dir: string) => Promise<unknown>;
    };
    const dir = path.resolve("db/migrations");
    await client.query("BEGIN");
    await migrate(client, dir);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    migrationError = `Migrationen der Vorlagen-Datenbank fehlgeschlagen: ${
      error instanceof Error ? error.message : String(error)
    }`;
  } finally {
    await client.end();
  }

  project.provide("ipmsTemplateDb", template);
  project.provide("ipmsMigrationError", migrationError);

  return async () => {
    await admin.query(`DROP DATABASE IF EXISTS "${template}" WITH (FORCE)`);
    await admin.end();
  };
}
