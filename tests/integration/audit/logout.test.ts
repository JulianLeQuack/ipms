import { describe, expect, it } from "vitest";
import { login } from "../../../src/lib/auth/login";
import { logout } from "../../../src/lib/auth/session";
import { captureConsole } from "../../support/console";
import { setupTestDb } from "../../support/db";

const db = setupTestDb();

const T0 = new Date("2026-03-10T09:00:00.000Z");
const T1 = new Date("2026-03-10T10:00:00.000Z");

async function angemeldet() {
  const row = await db.insertUser({ role: "bearbeiter" });
  const result = await login(row.email, row.password, T0);
  if (!result.ok) throw new Error("Anmeldung erwartet");
  return { row, user: db.asActor(row), token: result.token };
}

const logouts = async () => (await db.auditEntries()).filter((e) => e.action === "logout");

describe("Abmeldung protokollieren", () => {
  it("REQ-013: [4] logout löscht die Sitzung und schreibt einen Eintrag 'Abmeldung' mit Benutzer und Zeitpunkt", async () => {
    const { row, user, token } = await angemeldet();
    expect(await db.sessionCount(row.id)).toBe(1);
    await logout(user, token, T1);
    expect(await db.sessionCount(row.id)).toBe(0);
    const entries = await logouts();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      action: "logout",
      actor_id: row.id,
      actor_label: row.email,
      object_type: "login",
      object_id: null,
      object_label: null,
      changes: [],
    });
    expect(entries[0]?.occurred_at.getTime()).toBe(T1.getTime());
  });

  it("REQ-103: [9] ein zweiter Aufruf mit demselben Token erzeugt keinen weiteren Eintrag", async () => {
    const { user, token } = await angemeldet();
    await logout(user, token, T1);
    await logout(user, token, T1);
    expect(await logouts()).toHaveLength(1);
  });

  it("REQ-103: [9] zwei gleichzeitige Aufrufe erzeugen genau einen Eintrag", async () => {
    const { user, token } = await angemeldet();
    await Promise.all([logout(user, token, T1), logout(user, token, T1)]);
    expect(await logouts()).toHaveLength(1);
    expect(await db.sessionCount()).toBe(0);
  });

  it("REQ-103: [9] ein ungültiges oder unbekanntes Token erzeugt keinen Eintrag", async () => {
    const { user, row } = await angemeldet();
    await logout(user, undefined as unknown as string, T1);
    await logout(user, "kein-gueltiges-token", T1);
    await logout(user, "A".repeat(43), T1);
    expect(await logouts()).toHaveLength(0);
    expect(await db.sessionCount(row.id)).toBe(1);
  });

  it("REQ-103: [9] ein Token einer fremden Sitzung beendet diese nicht und erzeugt keinen Eintrag", async () => {
    const a = await angemeldet();
    const b = await angemeldet();
    await logout(a.user, b.token, T1);
    expect(await logouts()).toHaveLength(0);
    expect(await db.sessionCount(b.row.id)).toBe(1);
  });

  it("REQ-103: [7] scheitert der Eintrag, wird die Sitzung trotzdem beendet; kein Fehler, nur eine Meldung im Betriebsprotokoll", async () => {
    const { row, user, token } = await angemeldet();
    await db.failAuditInserts();
    let captured;
    try {
      captured = await captureConsole(() => logout(user, token, T1));
    } finally {
      await db.restoreAuditInserts();
    }
    expect(captured.error).toBeUndefined();
    expect(await db.sessionCount(row.id)).toBe(0);
    expect(await logouts()).toHaveLength(0);
    expect(captured.output).toContain("Abmeldung: Protokolleintrag");
    expect(captured.output).toContain(String(row.id));
    expect(captured.output).not.toContain(token);
  });
});
