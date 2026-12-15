import { describe, expect, it } from "vitest";
import { login } from "../../../src/lib/auth/login";
import { createSession, resolveSession } from "../../../src/lib/auth/session";
import { changeOwnPassword } from "../../../src/lib/auth/users";
import { setupTestDb, type Role } from "../../support/db";

const db = setupTestDb();

const T0 = new Date("2026-03-10T08:00:00.000Z");
const MINUTE = 60_000;
const at = (ms: number) => new Date(T0.getTime() + ms);
const NEU = "Mein-neues-Passwort-9";
const FALSCH = "Falsches-Passwort-0";

const MELDUNG = {
  fehlt: "Bitte geben Sie Ihr aktuelles Passwort ein.",
  falsch: "Das aktuelle Passwort ist falsch.",
  gesperrt:
    "Das Passwort kann nach mehreren Fehlversuchen vorübergehend nicht geändert werden. Bitte versuchen Sie es später erneut.",
  kurz: "Das Passwort muss mindestens 12 Zeichen lang sein.",
  gleich: "Das neue Passwort muss sich vom bisherigen unterscheiden.",
};

async function session(userId: number, now = T0) {
  const client = await db.pool.connect();
  try {
    return await createSession(client, userId, now);
  } finally {
    client.release();
  }
}

async function subject(role: Role = "lesen", extra: Parameters<typeof db.insertUser>[0] = {}) {
  const row = await db.insertUser({ role, ...extra });
  const token = await session(row.id);
  return { row, user: db.asActor(row), token };
}

describe("Eigenes Passwort ändern (REQ-007)", () => {
  it.each<Role>(["lesen", "bearbeiter", "admin"])(
    "REQ-007: [1, 2] REQ-003: [1] Rolle %s ändert das eigene Passwort, danach gilt nur das neue",
    async (role) => {
      const { row, user, token } = await subject(role);
      expect(
        await changeOwnPassword(user, token, { current: row.password, next: NEU }, T0),
      ).toEqual({ ok: true });
      expect(await login(row.email, row.password, at(1000))).toEqual({ ok: false });
      expect(await login(row.email, NEU, at(2000))).toMatchObject({
        ok: true,
        mustChangePassword: false,
      });
    },
  );

  it("REQ-007: [3] alle anderen Sitzungen enden, die aktuelle bleibt", async () => {
    const { row, user, token } = await subject();
    const other1 = await session(row.id);
    const other2 = await session(row.id);
    const stranger = await db.insertUser();
    const strangerToken = await session(stranger.id);
    await changeOwnPassword(user, token, { current: row.password, next: NEU }, T0);
    expect(await db.sessionCount(row.id)).toBe(1);
    expect((await resolveSession(token, at(MINUTE)))?.id).toBe(row.id);
    expect(await resolveSession(other1, at(MINUTE))).toBeNull();
    expect(await resolveSession(other2, at(MINUTE))).toBeNull();
    expect((await resolveSession(strangerToken, at(MINUTE)))?.id).toBe(stranger.id);
  });

  it("REQ-007: [3] fehlt das Token der aktuellen Sitzung, enden alle Sitzungen (sicherer Standard)", async () => {
    const { row, user } = await subject();
    await session(row.id);
    expect(
      await changeOwnPassword(user, undefined, { current: row.password, next: NEU }, T0),
    ).toEqual({ ok: true });
    expect(await db.sessionCount(row.id)).toBe(0);
  });

  it("REQ-007: [6, 7] falsches aktuelles Passwort: Meldung, Passwort unverändert, Fehlversuch gezählt", async () => {
    const { row, user, token } = await subject();
    expect(await changeOwnPassword(user, token, { current: FALSCH, next: NEU }, T0)).toEqual({
      ok: false,
      fehler: MELDUNG.falsch,
    });
    const after = await db.getUser(row.id);
    expect(after?.password_hash).toBe(row.password_hash);
    expect(after?.failed_attempts).toBe(1);
    expect(await db.auditEntries()).toEqual([]);
  });

  it("REQ-007: [7, 8] gemischte Fehlversuche aus Anmeldung und Passwortwechsel sperren beim fünften", async () => {
    const { row, user, token } = await subject();
    await login(row.email, FALSCH, T0);
    await changeOwnPassword(user, token, { current: FALSCH, next: NEU }, T0);
    await login(row.email, FALSCH, T0);
    await changeOwnPassword(user, token, { current: FALSCH, next: NEU }, T0);
    expect((await db.getUser(row.id))?.failed_attempts).toBe(4);
    expect(await changeOwnPassword(user, token, { current: FALSCH, next: NEU }, T0)).toEqual({
      ok: false,
      fehler: MELDUNG.gesperrt,
    });
    const after = await db.getUser(row.id);
    expect(after?.locked_until?.getTime()).toBe(T0.getTime() + 15 * MINUTE);
    const locked = (await db.auditEntries()).filter((e) => e.action === "account_locked");
    expect(locked).toHaveLength(1);
    expect(locked[0]).toMatchObject({ actor_id: row.id, object_type: "login" });
    // Anmeldung ist jetzt gesperrt, die laufende Sitzung bleibt
    expect(await login(row.email, row.password, at(MINUTE))).toEqual({ ok: false });
    expect((await resolveSession(token, at(MINUTE)))?.id).toBe(row.id);
  });

  it("REQ-007: [9] während der Sperre wird auch das richtige Passwort abgelehnt und nicht gezählt", async () => {
    const { row, user, token } = await subject("lesen", {
      failedAttempts: 0,
      lockedUntil: at(10 * MINUTE),
    });
    expect(
      await changeOwnPassword(user, token, { current: row.password, next: NEU }, at(MINUTE)),
    ).toEqual({ ok: false, fehler: MELDUNG.gesperrt });
    const after = await db.getUser(row.id);
    expect(after?.password_hash).toBe(row.password_hash);
    expect(after?.failed_attempts).toBe(0);
    expect(after?.locked_until?.getTime()).toBe(at(10 * MINUTE).getTime());
  });

  it("REQ-007: [10] ein erfolgreicher Wechsel verwirft gezählte Fehlversuche", async () => {
    const { row, user, token } = await subject("lesen", { failedAttempts: 3 });
    await changeOwnPassword(user, token, { current: row.password, next: NEU }, T0);
    const after = await db.getUser(row.id);
    expect(after?.failed_attempts).toBe(0);
    expect(after?.locked_until).toBeNull();
  });

  it("REQ-007: [11, 12, 13] Eingabefehler ändern nichts und zählen nicht", async () => {
    const { row, user, token } = await subject("lesen", { failedAttempts: 2 });
    const cases: [unknown, unknown, string][] = [
      ["", NEU, MELDUNG.fehlt],
      [undefined, NEU, MELDUNG.fehlt],
      [row.password, "Elf-Zeiche1", MELDUNG.kurz],
      [row.password, undefined, MELDUNG.kurz],
      [row.password, row.password, MELDUNG.gleich],
    ];
    for (const [current, next, fehler] of cases) {
      expect(await changeOwnPassword(user, token, { current, next }, T0)).toEqual({
        ok: false,
        fehler,
      });
    }
    const after = await db.getUser(row.id);
    expect(after?.password_hash).toBe(row.password_hash);
    expect(after?.failed_attempts).toBe(2);
  });

  it("REQ-007: [16] zwei gleichzeitige Wechsel: höchstens einer wird angenommen", async () => {
    const { row, user, token } = await subject();
    const a = "Parallel-Passwort-A1";
    const b = "Parallel-Passwort-B2";
    const results = await Promise.all([
      changeOwnPassword(user, token, { current: row.password, next: a }, T0),
      changeOwnPassword(user, token, { current: row.password, next: b }, T0),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const outcomes = [
      (await login(row.email, a, at(1000))).ok,
      (await login(row.email, b, at(1000))).ok,
    ];
    expect(outcomes.filter(Boolean)).toHaveLength(1);
  });

  it("REQ-007: [2] mit ausstehendem Pflicht-Passwortwechsel wird der eigene Wechsel serverseitig abgelehnt", async () => {
    const { row, user, token } = await subject("admin", { mustChangePassword: true });
    const error = await changeOwnPassword(
      user,
      token,
      { current: row.password, next: NEU },
      T0,
    ).then(
      () => undefined,
      (e: unknown) => e,
    );
    expect((error as Error | undefined)?.constructor.name).toBe("ForbiddenError");
    expect((await db.getUser(row.id))?.password_hash).toBe(row.password_hash);
  });

  it("REQ-007: [2] hat die Datenbank inzwischen eine Pflicht gesetzt (Zurücksetzen), wird abgelehnt", async () => {
    const { row, user, token } = await subject();
    await db.pool.query("UPDATE users SET must_change_password = true WHERE id = $1", [row.id]);
    const error = await changeOwnPassword(
      user,
      token,
      { current: row.password, next: NEU },
      T0,
    ).then(
      () => undefined,
      (e: unknown) => e,
    );
    expect((error as Error | undefined)?.constructor.name).toBe("ForbiddenError");
  });
});
