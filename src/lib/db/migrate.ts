import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import type { ClientBase } from "pg";

/**
 * Wendet fehlende Migrationen (`*.sql`) in Namensreihenfolge an und vermerkt sie in
 * `schema_migrations`. Läuft in der Transaktion des Aufrufers (und unter dessen Advisory Lock);
 * ein Fehler wird mit dem Dateinamen weitergegeben, der Aufrufer rollt zurück.
 */
export async function migrate(client: ClientBase, dir: string): Promise<void> {
  await client.query(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
       id         text        PRIMARY KEY,
       applied_at timestamptz NOT NULL DEFAULT now()
     )`,
  );
  const { rows } = await client.query<{ id: string }>("SELECT id FROM schema_migrations");
  const applied = new Set(rows.map((r) => r.id));
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    if (applied.has(file)) continue;
    try {
      await client.query(readFileSync(path.join(dir, file), "utf8"));
      await client.query("INSERT INTO schema_migrations (id) VALUES ($1)", [file]);
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`Migration ${file} fehlgeschlagen: ${reason}`, { cause: error });
    }
  }
}
