import { describe, expect, it } from "vitest";
import { createTestPool, setupEmptyDb } from "../../support/db";

const db = setupEmptyDb();

describe("Test-Pool", () => {
  it("BUG-1: ein Abbruch ruhender Verbindungen beim Aufräumen löst keinen unbehandelten Fehler aus", async () => {
    const pool = createTestPool(db.url, 2);
    const unhandled: unknown[] = [];
    const record = (e: unknown) => unhandled.push(e);
    process.on("uncaughtException", record);
    try {
      await pool.query("SELECT 1");
      expect(pool.listenerCount("error")).toBeGreaterThan(0);
      await db.pool.query(
        "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE pid <> pg_backend_pid() AND datname = current_database()",
      );
      await new Promise((r) => setTimeout(r, 200));
      await pool.end();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("uncaughtException", record);
    }
  });
});
