import { describe, expect, it } from "vitest";
import { login } from "../../../src/lib/auth/login";
import { createSession, resolveSession } from "../../../src/lib/auth/session";
import { resetPassword } from "../../../src/lib/auth/users";
import { setupTestDb, type Role } from "../../support/db";

const db = setupTestDb();

const T0 = new Date("2026-03-10T08:00:00.000Z");
const at = (ms: number) => new Date(T0.getTime() + ms);
const START = "Neues-Startpasswort-1";

const MELDUNG_KURZ = "Das Passwort muss mindestens 12 Zeichen lang sein.";
const NICHT_GEFUNDEN = "Benutzer nicht gefunden.";
const EIGENES = "Ihr eigenes Passwort ändern Sie unter „Mein Konto“.";

async function session(userId: number, now = T0) {
  const client = await db.pool.connect();
  try {
    return await createSession(client, userId, now);
  } finally {
    client.release();
  }
}

async function setup() {
  const adminRow = await db.insertUser({ role: "admin" });
  const target = await db.insertUser({ role: "bearbeiter" });
  return { adminRow, admin: db.asActor(adminRow), target };
}

async function expectForbidden(promise: Promise<unknown>) {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect((error as Error | undefined)?.constructor.name).toBe("ForbiddenError");
}

describe("Passwort zurücksetzen (REQ-006)", () => {
  it("REQ-006: [1] danach gelingt die Anmeldung mit dem neuen Startpasswort, mit dem alten nicht", async () => {
    const { admin, target } = await setup();
    expect(await resetPassword(admin, target.id, START, T0)).toEqual({ ok: true });
    expect(await login(target.email, target.password, at(1000))).toEqual({ ok: false });
    expect((await login(target.email, START, at(2000))).ok).toBe(true);
  });

  it("REQ-006: [2] die nächste Anmeldung verlangt einen Passwortwechsel", async () => {
    const { admin, target } = await setup();
    await resetPassword(admin, target.id, START, T0);
    expect(await login(target.email, START, at(1000))).toMatchObject({
      ok: true,
      mustChangePassword: true,
    });
    expect((await db.getUser(target.id))?.must_change_password).toBe(true);
  });

  it("REQ-006: [3] alle Sitzungen des Benutzers enden, die Sitzung des Admins bleibt", async () => {
    const { adminRow, admin, target } = await setup();
    const own = await session(adminRow.id);
    const a = await session(target.id);
    await session(target.id);
    await resetPassword(admin, target.id, START, T0);
    expect(await db.sessionCount(target.id)).toBe(0);
    expect(await resolveSession(a, at(1000))).toBeNull();
    expect((await resolveSession(own, at(1000)))?.id).toBe(adminRow.id);
  });

  it("REQ-006: [4] Sperre und gezählte Fehlversuche werden aufgehoben, die Anmeldung ist sofort möglich", async () => {
    const adminRow = await db.insertUser({ role: "admin" });
    const locked = await db.insertUser({
      failedAttempts: 0,
      lockedUntil: at(15 * 60_000),
    });
    const counted = await db.insertUser({ failedAttempts: 3 });
    for (const target of [locked, counted]) {
      await resetPassword(db.asActor(adminRow), target.id, START, T0);
      const row = await db.getUser(target.id);
      expect(row?.failed_attempts).toBe(0);
      expect(row?.locked_until).toBeNull();
      expect((await login(target.email, START, at(1000))).ok).toBe(true);
    }
  });

  it("REQ-006: [7] ein deaktiviertes Konto bekommt das neue Passwort und bleibt deaktiviert", async () => {
    const adminRow = await db.insertUser({ role: "admin" });
    const target = await db.insertUser({ active: false });
    expect(await resetPassword(db.asActor(adminRow), target.id, START, T0)).toEqual({ ok: true });
    const row = await db.getUser(target.id);
    expect(row?.active).toBe(false);
    expect(row?.password_hash).not.toBe(target.password_hash);
    expect(await login(target.email, START, at(1000))).toEqual({ ok: false });
  });

  it("REQ-006: [8] ein Startpasswort mit 11 Zeichen wird abgelehnt, nichts ändert sich", async () => {
    const { admin, target } = await setup();
    await session(target.id);
    const before = await db.getUser(target.id);
    expect(await resetPassword(admin, target.id, "Elf-Zeiche1", T0)).toEqual({
      ok: false,
      fehler: MELDUNG_KURZ,
    });
    for (const bad of [undefined, null, 123456789012]) {
      expect((await resetPassword(admin, target.id, bad, T0)).ok).toBe(false);
    }
    expect(await db.getUser(target.id)).toEqual(before);
    expect(await db.sessionCount(target.id)).toBe(1);
    expect(await db.auditEntries()).toEqual([]);
  });

  it("REQ-006: [9] unbekannte oder ungültige ID: 'Benutzer nicht gefunden.', nichts ändert sich", async () => {
    const { admin } = await setup();
    for (const id of [9999, 0, -1, 1.5, "2", null, 2_147_483_648]) {
      expect(await resetPassword(admin, id, START, T0)).toEqual({
        ok: false,
        fehler: NICHT_GEFUNDEN,
      });
    }
    expect(await db.auditEntries()).toEqual([]);
  });

  it("REQ-006: [10] das eigene Passwort kann ein Admin nicht zurücksetzen, Hinweis auf Mein Konto", async () => {
    const { adminRow, admin } = await setup();
    const own = await session(adminRow.id);
    expect(await resetPassword(admin, adminRow.id, START, T0)).toEqual({
      ok: false,
      fehler: EIGENES,
    });
    expect((await db.getUser(adminRow.id))?.password_hash).toBe(adminRow.password_hash);
    expect((await resolveSession(own, at(1000)))?.id).toBe(adminRow.id);
  });

  it.each<[string, { role: Role; mustChangePassword: boolean }]>([
    ["Lesen", { role: "lesen", mustChangePassword: false }],
    ["Bearbeiter", { role: "bearbeiter", mustChangePassword: false }],
    ["Admin mit ausstehendem Passwortwechsel", { role: "admin", mustChangePassword: true }],
  ])("REQ-006: [11] %s darf nicht zurücksetzen, nichts ändert sich", async (_name, actorSpec) => {
    const actorRow = await db.insertUser(actorSpec);
    const target = await db.insertUser();
    await expectForbidden(resetPassword(db.asActor(actorRow), target.id, START, T0));
    expect((await db.getUser(target.id))?.password_hash).toBe(target.password_hash);
    expect(await db.auditEntries()).toEqual([]);
  });
});
