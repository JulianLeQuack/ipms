import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { login } from "../../../src/lib/auth/login";
import { endSession } from "../../../src/lib/auth/session";
import { changeOwnPassword, resetPassword } from "../../../src/lib/auth/users";
import { startup } from "../../../src/lib/startup";
import { captureConsole } from "../../support/console";
import { setupTestDb } from "../../support/db";
import { fixtureHash } from "../../support/fixture-hash";

const db = setupTestDb();

const T0 = new Date("2026-03-10T09:00:00.000Z");
const MINUTE = 60_000;
const at = (offsetMs: number) => new Date(T0.getTime() + offsetMs);

async function sessionRowFor(token: string) {
  const hash = createHash("sha256").update(Buffer.from(token, "base64url")).digest();
  const { rows } = await db.pool.query(
    "SELECT user_id, created_at, last_activity FROM sessions WHERE token_hash = $1",
    [hash],
  );
  return rows[0];
}

async function failAttempts(email: string, n: number, now: Date, password = "falsch-falsch-1") {
  const results = [];
  for (let i = 0; i < n; i++) results.push(await login(email, password, now));
  return results;
}

describe("Anmeldung", () => {
  it("REQ-001: [1] gültige Zugangsdaten liefern Token und legen eine Sitzungszeile an", async () => {
    const user = await db.insertUser({ role: "bearbeiter", mustChangePassword: false });
    const result = await login(user.email, user.password, T0);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.mustChangePassword).toBe(false);
    const row = await sessionRowFor(result.token);
    expect(row).toBeDefined();
    expect(row.user_id).toBe(user.id);
    expect(row.created_at.getTime()).toBe(T0.getTime());
    expect(row.last_activity.getTime()).toBe(T0.getTime());
    expect(await db.sessionCount()).toBe(1);
  });

  it("REQ-001: [1] E-Mail wird vor der Prüfung normalisiert (Groß-/Kleinschreibung, Leerzeichen)", async () => {
    const user = await db.insertUser({ email: "gross.klein@example.test" });
    const result = await login("  Gross.KLEIN@Example.test ", user.password, T0);
    expect(result.ok).toBe(true);
  });

  it("REQ-001: [1] der Token wird nur als Hash gespeichert, jede Anmeldung bekommt einen neuen Token", async () => {
    const user = await db.insertUser();
    const a = await login(user.email, user.password, T0);
    const b = await login(user.email, user.password, T0);
    if (!a.ok || !b.ok) throw new Error("Anmeldung erwartet");
    expect(a.token).not.toBe(b.token);
    const { rows } = await db.pool.query("SELECT token_hash FROM sessions");
    for (const row of rows) {
      expect(row.token_hash.toString("utf8")).not.toContain(a.token);
      expect(row.token_hash).toHaveLength(32);
    }
  });

  it("REQ-001: [2] falsches Passwort und unbekannte E-Mail liefern dasselbe Ergebnis", async () => {
    const user = await db.insertUser();
    const wrongPassword = await login(user.email, "nicht-das-passwort-1", T0);
    const unknownEmail = await login("niemand@example.test", user.password, T0);
    expect(wrongPassword).toEqual({ ok: false });
    expect(unknownEmail).toEqual({ ok: false });
    expect(wrongPassword).toEqual(unknownEmail);
    expect(await db.sessionCount()).toBe(0);
  });

  it("REQ-001: [2] ungültige Eingaben (leer, kein String) werden abgelehnt, nicht geworfen", async () => {
    await db.insertUser();
    for (const [email, password] of [
      ["", "irgendwas-langes-1"],
      ["a@example.test", ""],
      [undefined, "irgendwas-langes-1"],
      ["a@example.test", undefined],
      [42, {}],
    ]) {
      const result = await login(email as string, password as string, T0);
      expect(result).toEqual({ ok: false });
    }
  });

  it("REQ-001: [3] der vierte Fehlversuch sperrt nicht, der fünfte sperrt für 15 Minuten", async () => {
    const user = await db.insertUser();
    await failAttempts(user.email, 4, T0);
    let row = await db.getUser(user.id);
    expect(row?.failed_attempts).toBe(4);
    expect(row?.locked_until).toBeNull();
    await login(user.email, "wieder-falsch-1", T0);
    row = await db.getUser(user.id);
    expect(row?.failed_attempts).toBe(0);
    expect(row?.locked_until?.getTime()).toBe(T0.getTime() + 15 * MINUTE);
  });

  it("REQ-001: [3] nach vier Fehlversuchen ist die Anmeldung mit korrektem Passwort noch möglich", async () => {
    const user = await db.insertUser();
    await failAttempts(user.email, 4, T0);
    const result = await login(user.email, user.password, T0);
    expect(result.ok).toBe(true);
    const row = await db.getUser(user.id);
    expect(row?.failed_attempts).toBe(0);
    expect(row?.locked_until).toBeNull();
  });

  it("REQ-001: [4] während der Sperre wird auch das korrekte Passwort abgelehnt, ab locked_until nicht mehr", async () => {
    const user = await db.insertUser();
    await failAttempts(user.email, 5, T0);
    const lockedUntil = at(15 * MINUTE);

    expect(await login(user.email, user.password, T0)).toEqual({ ok: false });
    expect(await login(user.email, user.password, at(MINUTE))).toEqual({ ok: false });
    expect(await login(user.email, user.password, new Date(lockedUntil.getTime() - 1))).toEqual({
      ok: false,
    });
    expect(await db.sessionCount()).toBe(0);

    // Versuche während der Sperre verlängern sie nicht und zählen nicht
    const during = await db.getUser(user.id);
    expect(during?.locked_until?.getTime()).toBe(lockedUntil.getTime());
    expect(during?.failed_attempts).toBe(0);

    const result = await login(user.email, user.password, lockedUntil);
    expect(result.ok).toBe(true);
  });

  it("REQ-001: [3] zehn gleichzeitige Fehlversuche führen zur Sperre und verletzen keine Invariante", async () => {
    const user = await db.insertUser();
    const results = await Promise.all(
      Array.from({ length: 10 }, () => login(user.email, "gleichzeitig-falsch-1", T0)),
    );
    expect(results).toEqual(Array(10).fill({ ok: false }));
    const row = await db.getUser(user.id);
    // Fünf Versuche zählen, danach ist gesperrt; die übrigen zählen nicht und verlängern nicht.
    expect(row?.locked_until?.getTime()).toBe(T0.getTime() + 15 * MINUTE);
    expect(row?.failed_attempts).toBeGreaterThanOrEqual(0);
    expect(row?.failed_attempts).toBeLessThanOrEqual(4);
    expect(row?.failed_attempts).toBe(0);
  });

  it("REQ-001: [3] gleichzeitige Fehlversuche unterhalb der Grenze werden alle genau einmal gezählt", async () => {
    const user = await db.insertUser();
    await Promise.all(Array.from({ length: 4 }, () => login(user.email, "falsch-parallel-1", T0)));
    const row = await db.getUser(user.id);
    expect(row?.failed_attempts).toBe(4);
    expect(row?.locked_until).toBeNull();
  });

  it("REQ-004: [6] deaktiviertes Konto: gleiches Ergebnis, Zähler bleibt unverändert, keine Sitzung", async () => {
    const user = await db.insertUser({ active: false, failedAttempts: 2 });
    expect(await login(user.email, user.password, T0)).toEqual({ ok: false });
    expect(await login(user.email, "falsch-und-lang-1", T0)).toEqual({ ok: false });
    const row = await db.getUser(user.id);
    expect(row?.failed_attempts).toBe(2);
    expect(row?.locked_until).toBeNull();
    expect(await db.sessionCount()).toBe(0);
  });

  it("REQ-005: [9] mustChangePassword ist bei einem von einem Admin angelegten Benutzer true", async () => {
    const user = await db.insertUser({ mustChangePassword: true });
    const result = await login(user.email, user.password, T0);
    expect(result).toMatchObject({ ok: true, mustChangePassword: true });
  });

  it("REQ-005: [9] mustChangePassword ist beim ersten Admin true", async () => {
    const email = "erster@example.test";
    const password = "Start-Passwort-123";
    await startup({
      DATABASE_URL: db.url,
      IPMS_ADMIN_EMAIL: email,
      IPMS_ADMIN_PASSWORD: password,
    });
    const result = await login(email, password, T0);
    expect(result).toMatchObject({ ok: true, mustChangePassword: true });
  });

  it("REQ-005: [15] nach Abmelden und erneuter Anmeldung bleibt mustChangePassword true", async () => {
    const user = await db.insertUser({ mustChangePassword: true });
    const first = await login(user.email, user.password, T0);
    if (!first.ok) throw new Error("Anmeldung erwartet");
    await endSession(first.token);
    const second = await login(user.email, user.password, at(MINUTE));
    expect(second).toMatchObject({ ok: true, mustChangePassword: true });
    expect((await db.getUser(user.id))?.must_change_password).toBe(true);
  });

  it("REQ-001: [2] bei Fehlschlägen steht weder Passwort noch Token in der Ausgabe", async () => {
    const probe = "Geheimes-Passwort-98765";
    const user = await db.insertUser({ password: "Richtiges-Passwort-1" });
    const locked = await db.insertUser({ failedAttempts: 4 });
    const inactive = await db.insertUser({ active: false });
    const { output, error } = await captureConsole(async () => {
      await login(user.email, probe, T0);
      await login("unbekannt@example.test", probe, T0);
      await login(inactive.email, probe, T0);
      await login(locked.email, probe, T0); // fünfter Fehlversuch
      await login(locked.email, probe, at(MINUTE)); // während der Sperre
    });
    expect(error).toBeUndefined();
    expect(output).not.toContain(probe);
  });

  it("REQ-001: [2] bei Erfolg steht weder Passwort noch Token in der Ausgabe", async () => {
    const user = await db.insertUser({ password: "Richtiges-Passwort-1" });
    const { value, output } = await captureConsole(() =>
      login(user.email, "Richtiges-Passwort-1", T0),
    );
    expect(value?.ok).toBe(true);
    expect(output).not.toContain("Richtiges-Passwort-1");
    if (value?.ok) expect(output).not.toContain(value.token);
  });

  it("REQ-001: [2] gespeicherter Hash mit unbekanntem Format: Anmeldung abgelehnt, nichts im Protokoll", async () => {
    const probe = "Geheimes-Passwort-98765";
    const user = await db.insertUser();
    await db.pool.query("UPDATE users SET password_hash = $2 WHERE id = $1", [
      user.id,
      "bcrypt$unbekanntes$format",
    ]);
    const { value, output, error } = await captureConsole(() => login(user.email, probe, T0));
    expect(error).toBeUndefined();
    expect(value).toEqual({ ok: false });
    expect(output).not.toContain(probe);
    expect(await db.sessionCount()).toBe(0);
  });
});

describe("Anmeldung gleichzeitig mit Passwortänderung (REQ-006, 14; REQ-007, 17)", () => {
  async function waitForLockWait(holderPid: number): Promise<void> {
    for (let i = 0; i < 200; i++) {
      const { rows } = await db.pool.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM pg_stat_activity
         WHERE datname = current_database() AND wait_event_type = 'Lock'
           AND query LIKE '%FROM users WHERE id = $1 FOR UPDATE%' AND pid <> $1`,
        [holderPid],
      );
      if ((rows[0]?.n ?? 0) > 0) return;
      await new Promise((r) => setTimeout(r, 10));
    }
    throw new Error("Anmeldung wartet nicht auf die Zeilensperre");
  }

  it("REQ-006: [14] REQ-007: [17] wird der Hash geändert, während die Anmeldung auf die Sperre wartet, entsteht keine Sitzung und kein Fehlversuch", async () => {
    const user = await db.insertUser({ failedAttempts: 1 });
    const holder = await db.pool.connect();
    try {
      await holder.query("BEGIN");
      await holder.query("SELECT id FROM users WHERE id = $1 FOR UPDATE", [user.id]);
      const { rows } = await holder.query<{ pid: number }>("SELECT pg_backend_pid() AS pid");
      const pending = login(user.email, user.password, T0);
      await waitForLockWait(rows[0]?.pid ?? 0);
      await holder.query("UPDATE users SET password_hash = $2 WHERE id = $1", [
        user.id,
        fixtureHash("Ganz-neues-Passwort-1"),
      ]);
      await holder.query("COMMIT");
      expect(await pending).toEqual({ ok: false });
    } finally {
      holder.release();
    }
    expect(await db.sessionCount(user.id)).toBe(0);
    const row = await db.getUser(user.id);
    expect(row?.failed_attempts).toBe(1);
    expect(row?.locked_until).toBeNull();
    const actions = (await db.auditEntries()).map((e) => e.action);
    expect(actions).toEqual(["login_failed"]);
  });

  it("REQ-006: [14] gleichzeitiges Zurücksetzen und Anmelden mit altem Passwort hinterlässt keine alte Sitzung", async () => {
    for (let i = 0; i < 3; i++) {
      const admin = await db.insertUser({ role: "admin" });
      const user = await db.insertUser();
      await Promise.all([
        login(user.email, user.password, T0),
        resetPassword(db.asActor(admin), user.id, "Neues-Startpasswort-1", T0),
      ]);
      expect(await db.sessionCount(user.id)).toBe(0);
    }
  });

  it("REQ-007: [17] gleichzeitiger eigener Passwortwechsel und Anmeldung mit altem Passwort: nur die ändernde Sitzung bleibt", async () => {
    for (let i = 0; i < 3; i++) {
      const user = await db.insertUser();
      const first = await login(user.email, user.password, T0);
      if (!first.ok) throw new Error("Anmeldung erwartet");
      const [, result] = await Promise.all([
        login(user.email, user.password, T0),
        changeOwnPassword(
          db.asActor(user),
          first.token,
          { current: user.password, next: "Neues-eigenes-Passwort-3" },
          T0,
        ),
      ]);
      expect(result).toEqual({ ok: true });
      expect(await db.sessionCount(user.id)).toBe(1);
    }
  });
});
