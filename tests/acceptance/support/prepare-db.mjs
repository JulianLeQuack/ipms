// Legt die Datenbank ipms_e2e für den Akzeptanzlauf frisch (leer) an. Läuft vor dem Build.
// Migrationen und der erste Admin entstehen beim Start der Anwendung (REQ-005).
import pg from "pg";

const base = process.env.IPMS_TEST_DATABASE_URL || "postgres://postgres@127.0.0.1:5432/postgres";
const name = "ipms_e2e";

const client = new pg.Client({ connectionString: base });
try {
  await client.connect();
} catch (error) {
  const url = new URL(base);
  url.password = "";
  console.error(
    `PostgreSQL ist nicht erreichbar (IPMS_TEST_DATABASE_URL=${url}). Lokal "make db-up" ausführen. ` +
      `Ursache: ${error instanceof Error ? error.message : error}`,
  );
  process.exit(1);
}
try {
  await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  await client.query(`CREATE DATABASE "${name}"`);
} finally {
  await client.end();
}
