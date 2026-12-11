import { describe, expect, it } from "vitest";
import { login } from "../../../src/lib/auth/login";
import { DatabaseUnavailableError } from "../../../src/lib/db/pool";
import { setupBeispiel } from "../../support/audit-beispiel";
import { captureConsole } from "../../support/console";
import { setupTestDb } from "../../support/db";

// Echter Verbindungsabbruch genau beim Schreiben des Eintrags (design.md "Testaufbau").
const db = setupTestDb();
const bsp = setupBeispiel(db);

const T0 = new Date("2026-03-10T09:00:00.000Z");

describe("Verbindungsabbruch beim Schreiben des Eintrags", () => {
  it("REQ-010: [2] Ändern des Beispielobjekts: DatabaseUnavailableError, nichts gespeichert, der Prozess läuft weiter", async () => {
    const row = await db.insertUser({ role: "bearbeiter" });
    const a = db.asActor(row);
    const created = await bsp.anlegen(a, { name: "Alpha", menge: 1 }, T0);
    if (!created.ok) throw new Error("Anlegen erwartet");
    const entriesBefore = await db.auditEntries();

    await db.dropConnectionOnAuditInsert();
    let changed;
    let createdAgain;
    try {
      changed = await captureConsole(() => bsp.aendern(a, created.id, { menge: 2 }, T0));
      createdAgain = await captureConsole(() => bsp.anlegen(a, { name: "Beta" }, T0));
    } finally {
      await db.restoreAuditInserts();
    }
    expect(changed.error).toBeInstanceOf(DatabaseUnavailableError);
    expect(createdAgain.error).toBeInstanceOf(DatabaseUnavailableError);
    expect(await bsp.get(created.id)).toMatchObject({ menge: 1 });
    expect(await bsp.count()).toBe(1);
    expect(await db.auditEntries()).toEqual(entriesBefore);

    // Der Pool erholt sich: der nächste Vorgang funktioniert.
    expect(await bsp.aendern(a, created.id, { menge: 3 }, T0)).toMatchObject({ ok: true });
    expect(await db.auditEntries()).toHaveLength(entriesBefore.length + 1);
  });

  it("REQ-103: [5] Anmeldung: DatabaseUnavailableError, keine Sitzung, Zähler unverändert", async () => {
    const user = await db.insertUser({ failedAttempts: 2 });
    await db.dropConnectionOnAuditInsert();
    let success;
    let failure;
    try {
      success = await captureConsole(() => login(user.email, user.password, T0));
      failure = await captureConsole(() => login(user.email, "falsches-Passwort-1", T0));
    } finally {
      await db.restoreAuditInserts();
    }
    expect(success.error).toBeInstanceOf(DatabaseUnavailableError);
    expect(failure.error).toBeInstanceOf(DatabaseUnavailableError);
    expect(await db.sessionCount()).toBe(0);
    expect((await db.getUser(user.id))?.failed_attempts).toBe(2);
    expect(await db.auditEntries()).toHaveLength(0);
    // Nach der Wiederherstellung läuft die Anmeldung wieder.
    expect((await login(user.email, user.password, T0)).ok).toBe(true);
  });
});
