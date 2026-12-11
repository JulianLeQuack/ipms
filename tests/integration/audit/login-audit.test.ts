import { describe, expect, it } from "vitest";
import { AuditWriteError } from "../../../src/lib/audit/record";
import { login } from "../../../src/lib/auth/login";
import { warmUpDummyHash } from "../../../src/lib/auth/password";
import { createSession, resolveSession } from "../../../src/lib/auth/session";
import { setupTestDb } from "../../support/db";

const db = setupTestDb();

const T0 = new Date("2026-03-10T09:00:00.000Z");
const HOUR = 60 * 60 * 1000;
const FALSCH = "falsches-Passwort-1";
const UNGUELTIG = "ungültige Eingabe";

// Eingaben, die die Typen der Anwendung nicht vorsehen (REQ-103, 4; design.md "Fehlende Eingaben").
const anything = (value: unknown) => value as string;

const byAction = async (action: string) =>
  (await db.auditEntries()).filter((e) => e.action === action);

describe("Anmeldeereignisse protokollieren", () => {
  it("REQ-013: [1] erfolgreiche Anmeldung: ein Eintrag mit Konto als Benutzer, Zeitpunkt und Ereignis", async () => {
    const user = await db.insertUser({ mustChangePassword: false });
    const result = await login(user.email, user.password, T0);
    expect(result.ok).toBe(true);
    const entries = await db.auditEntries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      action: "login_succeeded",
      actor_id: user.id,
      actor_label: user.email,
      object_type: "login",
      object_id: null,
      object_label: null,
      parent_type: null,
      changes: [],
    });
    expect(entries[0]?.occurred_at.getTime()).toBe(T0.getTime());
  });

  it("REQ-013: [1] auch eine Anmeldung mit ausstehendem Passwortwechsel ist 'Anmeldung erfolgreich'", async () => {
    const user = await db.insertUser({ mustChangePassword: true });
    const result = await login(user.email, user.password, T0);
    expect(result).toMatchObject({ ok: true, mustChangePassword: true });
    expect((await byAction("login_succeeded")).map((e) => e.actor_id)).toEqual([user.id]);
  });

  it("REQ-013: [2] falsches Passwort: ein Eintrag mit der eingegebenen (normalisierten) E-Mail, Zähler wie bisher", async () => {
    const user = await db.insertUser({ email: "bekannt@example.test" });
    expect(await login("  Bekannt@Example.TEST ", FALSCH, T0)).toEqual({ ok: false });
    const entries = await db.auditEntries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      action: "login_failed",
      actor_id: user.id,
      actor_label: "bekannt@example.test",
      object_type: "login",
    });
    expect(entries[0]?.occurred_at.getTime()).toBe(T0.getTime());
    expect((await db.getUser(user.id))?.failed_attempts).toBe(1);
  });

  it("REQ-013: [2] unbekannte E-Mail: ein Eintrag ohne Konto, mit der eingegebenen E-Mail", async () => {
    await db.insertUser();
    expect(await login("Niemand@Example.test", FALSCH, T0)).toEqual({ ok: false });
    const entries = await db.auditEntries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      action: "login_failed",
      actor_id: null,
      actor_label: "niemand@example.test",
    });
  });

  it("REQ-013: [2] deaktiviertes Konto: ein Eintrag 'Anmeldung fehlgeschlagen', Zähler unverändert", async () => {
    const user = await db.insertUser({ active: false, failedAttempts: 2 });
    expect(await login(user.email, user.password, T0)).toEqual({ ok: false });
    expect(await login(user.email, FALSCH, T0)).toEqual({ ok: false });
    const entries = await db.auditEntries();
    expect(entries.map((e) => e.action)).toEqual(["login_failed", "login_failed"]);
    expect(entries.every((e) => e.actor_label === user.email)).toBe(true);
    expect((await db.getUser(user.id))?.failed_attempts).toBe(2);
  });

  it("REQ-013: [2] leeres Passwort: ein Eintrag mit der E-Mail, ohne gezählten Fehlversuch", async () => {
    const user = await db.insertUser();
    expect(await login(user.email, "", T0)).toEqual({ ok: false });
    const entries = await db.auditEntries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ action: "login_failed", actor_label: user.email });
    expect((await db.getUser(user.id))?.failed_attempts).toBe(0);
  });

  it("REQ-013: [2] leere E-Mail: ein Eintrag 'ungültige Eingabe'", async () => {
    expect(await login("", FALSCH, T0)).toEqual({ ok: false });
    const entries = await db.auditEntries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      action: "login_failed",
      actor_id: null,
      actor_label: UNGUELTIG,
    });
  });

  it("REQ-103: [4] null, undefined und Nicht-Strings werden wie leere Eingaben behandelt: ein Eintrag, kein Fehler", async () => {
    await db.insertUser();
    const results = [
      await login(anything(null), anything(undefined), T0),
      await login(anything(42), anything({}), T0),
      await login(anything(undefined), FALSCH, T0),
    ];
    expect(results).toEqual([{ ok: false }, { ok: false }, { ok: false }]);
    const entries = await db.auditEntries();
    expect(entries.map((e) => [e.action, e.actor_label])).toEqual([
      ["login_failed", UNGUELTIG],
      ["login_failed", UNGUELTIG],
      ["login_failed", UNGUELTIG],
    ]);
  });

  it("REQ-013: [2] gültige E-Mail, Passwort nicht als Text: ein Eintrag mit der E-Mail", async () => {
    const user = await db.insertUser();
    expect(await login(user.email, anything(undefined), T0)).toEqual({ ok: false });
    expect((await db.auditEntries()).map((e) => e.actor_label)).toEqual([user.email]);
  });

  it("REQ-013: [2] auch bei leerer E-Mail und leerem Passwort kostet der Versuch eine scrypt-Prüfung (verifyDummy)", async () => {
    warmUpDummyHash();
    await login("niemand@example.test", FALSCH, T0); // Aufwärmen
    const time = async (email: string, password: string) => {
      const start = performance.now();
      await login(email, password, T0);
      return performance.now() - start;
    };
    const samples = async (email: string, password: string) => {
      const values: number[] = [];
      for (let i = 0; i < 3; i++) values.push(await time(email, password));
      return values.sort((a, b) => a - b)[1] as number; // Median
    };
    const unknown = await samples("niemand@example.test", FALSCH);
    const empty = await samples("", "");
    expect(unknown).toBeGreaterThan(20); // scrypt ist messbar teuer
    expect(empty).toBeGreaterThanOrEqual(unknown * 0.5);
  });

  it("REQ-013: [3], REQ-103: [1] der fünfte Fehlversuch erzeugt 'Anmeldung fehlgeschlagen' und danach 'Konto gesperrt'", async () => {
    const user = await db.insertUser();
    for (let i = 0; i < 5; i++) await login(user.email, FALSCH, T0);
    const entries = await db.auditEntries();
    expect(entries.map((e) => e.action)).toEqual([
      "login_failed",
      "login_failed",
      "login_failed",
      "login_failed",
      "login_failed",
      "account_locked",
    ]);
    const locked = entries[5];
    expect(locked).toMatchObject({
      actor_id: user.id,
      actor_label: user.email,
      object_type: "login",
    });
    expect(locked?.occurred_at.getTime()).toBe(T0.getTime());
    expect((await db.getUser(user.id))?.locked_until).not.toBeNull();
  });

  it("REQ-103: [2] ein Versuch während der Sperre (auch mit richtigem Passwort) erzeugt nur 'Anmeldung fehlgeschlagen'", async () => {
    const user = await db.insertUser();
    for (let i = 0; i < 5; i++) await login(user.email, FALSCH, T0);
    const before = await db.auditEntries();
    expect(await login(user.email, FALSCH, new Date(T0.getTime() + 60_000))).toEqual({ ok: false });
    expect(await login(user.email, user.password, new Date(T0.getTime() + 120_000))).toEqual({
      ok: false,
    });
    const after = await db.auditEntries();
    expect(after).toHaveLength(before.length + 2);
    expect(after.slice(before.length).map((e) => e.action)).toEqual([
      "login_failed",
      "login_failed",
    ]);
    expect(after.filter((e) => e.action === "account_locked")).toHaveLength(1);
  });

  it("REQ-103: [3] zehn gleichzeitige Fehlversuche: zehn Einträge 'fehlgeschlagen', genau ein 'Konto gesperrt'", async () => {
    const user = await db.insertUser();
    await Promise.all(Array.from({ length: 10 }, () => login(user.email, FALSCH, T0)));
    expect(await byAction("login_failed")).toHaveLength(10);
    expect(await byAction("account_locked")).toHaveLength(1);
  });

  it.each([
    ["leer", ""],
    ["255 Zeichen", `${"a".repeat(242)}@example.test`],
    ["ohne @", "keine-mail-adresse"],
    ["Passwort im E-Mail-Feld", "Mein-Geheimes-Passwort-99"],
  ])(
    "REQ-103: [4] eingegebene E-Mail %s wird als 'ungültige Eingabe' gespeichert",
    async (_n, email) => {
      expect(await login(email, FALSCH, T0)).toEqual({ ok: false });
      const entries = await db.auditEntries();
      expect(entries).toHaveLength(1);
      expect(entries[0]?.actor_label).toBe(UNGUELTIG);
      expect(JSON.stringify(entries)).not.toContain("Geheimes");
    },
  );

  it("REQ-103: [4] eine gültige E-Mail mit genau 254 Zeichen wird gespeichert", async () => {
    const email = `${"a".repeat(241)}@example.test`; // 254 Zeichen
    expect(email).toHaveLength(254);
    await login(email, FALSCH, T0);
    expect((await db.auditEntries())[0]?.actor_label).toBe(email);
  });

  it("REQ-013: [5] das eingegebene Passwort steht in keiner Zeile von audit_log", async () => {
    const known = await db.insertUser({ password: ["Bekanntes", "Passwort", "4711"].join("-") });
    const wrong = "Falsches-Passwort-8472";
    await login(known.email, wrong, T0);
    await login("niemand@example.test", wrong, T0);
    await login(known.email, known.password, T0);
    await login(known.email, "", T0);
    const text = JSON.stringify(await db.auditEntries());
    expect(text).not.toContain(wrong);
    expect(text).not.toContain(known.password);
    expect(text).not.toContain("scrypt$");
    expect(text).not.toContain("password");
  });

  it("REQ-013: [6], REQ-103: [5] scheitert der Eintrag zur erfolgreichen Anmeldung: AuditWriteError, keine Sitzung, Zähler unverändert", async () => {
    const user = await db.insertUser({ failedAttempts: 3 });
    await db.failAuditInserts();
    try {
      await expect(login(user.email, user.password, T0)).rejects.toBeInstanceOf(AuditWriteError);
    } finally {
      await db.restoreAuditInserts();
    }
    expect(await db.sessionCount()).toBe(0);
    expect(await db.auditEntries()).toHaveLength(0);
    expect(await db.getUser(user.id)).toMatchObject({ failed_attempts: 3, locked_until: null });
  });

  it("REQ-103: [6] scheitert der Eintrag zu einem Fehlversuch: Fehler, Zähler unverändert", async () => {
    const user = await db.insertUser({ failedAttempts: 2 });
    await db.failAuditInserts();
    try {
      await expect(login(user.email, FALSCH, T0)).rejects.toBeInstanceOf(AuditWriteError);
    } finally {
      await db.restoreAuditInserts();
    }
    expect(await db.getUser(user.id)).toMatchObject({ failed_attempts: 2, locked_until: null });
  });

  it("REQ-103: [6] scheitert der Eintrag zum fünften Fehlversuch: Fehler, Zähler und Sperre unverändert", async () => {
    const user = await db.insertUser({ failedAttempts: 4 });
    await db.failAuditInserts();
    try {
      await expect(login(user.email, FALSCH, T0)).rejects.toBeInstanceOf(AuditWriteError);
    } finally {
      await db.restoreAuditInserts();
    }
    expect(await db.getUser(user.id)).toMatchObject({ failed_attempts: 4, locked_until: null });
    expect(await db.auditEntries()).toHaveLength(0);
  });

  it("REQ-103: [6] scheitert der Eintrag bei unbekannter E-Mail, deaktiviertem Konto oder leerer Eingabe: Fehler", async () => {
    const inactive = await db.insertUser({ active: false, failedAttempts: 1 });
    await db.failAuditInserts();
    try {
      await expect(login("niemand@example.test", FALSCH, T0)).rejects.toBeInstanceOf(
        AuditWriteError,
      );
      await expect(login(inactive.email, inactive.password, T0)).rejects.toBeInstanceOf(
        AuditWriteError,
      );
      await expect(login("", "", T0)).rejects.toBeInstanceOf(AuditWriteError);
    } finally {
      await db.restoreAuditInserts();
    }
    expect((await db.getUser(inactive.id))?.failed_attempts).toBe(1);
  });

  it("REQ-103: [6] scheitert der Eintrag während einer Sperre: Fehler, Sperre unverändert", async () => {
    const lockedUntil = new Date(T0.getTime() + 10 * 60_000);
    const user = await db.insertUser({ lockedUntil });
    await db.failAuditInserts();
    try {
      await expect(login(user.email, user.password, T0)).rejects.toBeInstanceOf(AuditWriteError);
    } finally {
      await db.restoreAuditInserts();
    }
    expect((await db.getUser(user.id))?.locked_until?.getTime()).toBe(lockedUntil.getTime());
  });

  it("REQ-103: Sitzungsende durch Inaktivität und Ersetzen der alten Sitzung bei erneuter Anmeldung sind keine Abmeldung", async () => {
    const user = await db.insertUser();
    const first = await login(user.email, user.password, T0);
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const later = new Date(T0.getTime() + 9 * HOUR);
    expect(await resolveSession(first.token, later)).toBeNull(); // 8 Stunden Inaktivität
    const second = await login(user.email, user.password, later);
    expect(second.ok).toBe(true);
    const client = await db.pool.connect();
    try {
      await createSession(client, user.id, later); // ältere Sitzung ersetzt beim nächsten Login
    } finally {
      client.release();
    }
    await login(user.email, user.password, new Date(later.getTime() + 9 * HOUR));
    const actions = (await db.auditEntries()).map((e) => e.action);
    expect(actions).not.toContain("logout");
    expect(actions.filter((a) => a === "login_succeeded")).toHaveLength(3);
  });
});
