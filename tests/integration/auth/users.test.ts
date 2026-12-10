import { describe, expect, it } from "vitest";
import { changeRole, createUser, deactivateUser, listUsers } from "../../../src/lib/auth/users";
import { createSession } from "../../../src/lib/auth/session";
import { setupTestDb, type Role } from "../../support/db";

const db = setupTestDb();

const T0 = new Date("2026-03-10T08:00:00.000Z");
const GUELTIG = "Gueltiges-Passwort-1";

const MELDUNG_EMAIL_UNGUELTIG = "Die E-Mail-Adresse ist ungültig.";
const MELDUNG_EMAIL_VERGEBEN = "Diese E-Mail-Adresse ist bereits vergeben.";
const MELDUNG_ROLLE = "Bitte eine gültige Rolle wählen.";
const MELDUNG_PASSWORT = "Das Passwort muss mindestens 12 Zeichen lang sein.";
const MELDUNG_LETZTER_ADMIN =
  "Der letzte aktive Admin kann nicht deaktiviert oder herabgestuft werden.";
const MELDUNG_NICHT_GEFUNDEN = "Benutzer nicht gefunden.";

async function admin(email?: string) {
  const row = await db.insertUser({ role: "admin", email });
  return { row, actor: db.asActor(row) };
}

async function sessionFor(userId: number): Promise<string> {
  const client = await db.pool.connect();
  try {
    return await createSession(client, userId, T0);
  } finally {
    client.release();
  }
}

async function expectForbidden(promise: Promise<unknown>) {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error, "erwartet ForbiddenError").toBeInstanceOf(Error);
  expect((error as Error).constructor.name).toBe("ForbiddenError");
}

describe("Benutzer anlegen", () => {
  it("REQ-004: [1] gültige Daten werden gespeichert", async () => {
    const { actor } = await admin();
    const result = await createUser(actor, {
      email: "  Neu.Benutzer@Example.Test ",
      role: "bearbeiter",
      password: GUELTIG,
    });
    expect(result).toEqual({ ok: true });
    const row = await db.getUserByEmail("neu.benutzer@example.test");
    expect(row).toMatchObject({ role: "bearbeiter", active: true });
    expect(row?.password_hash).toMatch(/^scrypt\$/);
    expect(row?.password_hash).not.toContain(GUELTIG);
  });

  it("REQ-004: [7] ein angelegter Benutzer muss das Passwort bei der ersten Anmeldung ändern", async () => {
    const { actor } = await admin();
    await createUser(actor, { email: "neu@example.test", role: "lesen", password: GUELTIG });
    expect((await db.getUserByEmail("neu@example.test"))?.must_change_password).toBe(true);
  });

  it("REQ-004: [2] doppelte E-Mail wird abgelehnt, auch in anderer Schreibweise", async () => {
    const { actor } = await admin();
    await createUser(actor, { email: "doppelt@example.test", role: "lesen", password: GUELTIG });
    for (const email of [
      "doppelt@example.test",
      "DOPPELT@Example.TEST",
      "  doppelt@example.test  ",
    ]) {
      const result = await createUser(actor, { email, role: "admin", password: GUELTIG });
      expect(result).toEqual({ ok: false, fehler: MELDUNG_EMAIL_VERGEBEN });
    }
    const matching = (await db.allUsers()).filter((u) => u.email === "doppelt@example.test");
    expect(matching).toHaveLength(1);
    expect(matching[0]?.role).toBe("lesen");
  });

  it("REQ-004: [2] gleichzeitiges Anlegen derselben E-Mail ergibt genau einen Datensatz", async () => {
    const { actor } = await admin();
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, i) =>
        createUser(actor, {
          email: i % 2 ? "Parallel@example.test" : "parallel@example.test",
          role: "lesen",
          password: GUELTIG,
        }),
      ),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual(
      Array(4).fill({ ok: false, fehler: MELDUNG_EMAIL_VERGEBEN }),
    );
    expect((await db.allUsers()).filter((u) => u.email === "parallel@example.test")).toHaveLength(
      1,
    );
  });

  it("REQ-004: [3] Startpasswort mit 11 Zeichen wird abgelehnt, mit 12 angenommen", async () => {
    const { actor } = await admin();
    const zwoelf = "Elf-Zeichen1";
    const eleven = "Elf-Zeiche1";
    expect([...zwoelf]).toHaveLength(12); // Kontrolle der Testdaten
    expect([...eleven]).toHaveLength(11);
    expect(
      await createUser(actor, { email: "kurz@example.test", role: "lesen", password: eleven }),
    ).toEqual({
      ok: false,
      fehler: MELDUNG_PASSWORT,
    });
    expect(await db.getUserByEmail("kurz@example.test")).toBeUndefined();
    expect(
      await createUser(actor, { email: "lang@example.test", role: "lesen", password: zwoelf }),
    ).toEqual({
      ok: true,
    });
  });

  it("REQ-004: [3] Zeichen werden als Unicode-Zeichen gezählt (12 Emoji sind genug, 11 nicht)", async () => {
    const { actor } = await admin();
    expect(
      await createUser(actor, {
        email: "e11@example.test",
        role: "lesen",
        password: "😀".repeat(11),
      }),
    ).toEqual({ ok: false, fehler: MELDUNG_PASSWORT });
    expect(
      await createUser(actor, {
        email: "e12@example.test",
        role: "lesen",
        password: "😀".repeat(12),
      }),
    ).toEqual({ ok: true });
  });

  it("REQ-004: [8] ungültige Eingaben werden mit Meldung abgelehnt, die Tabelle bleibt unverändert", async () => {
    const { actor } = await admin();
    const before = await db.allUsers();
    const cases: [unknown, unknown, unknown, string][] = [
      ["keine-mail", "lesen", GUELTIG, MELDUNG_EMAIL_UNGUELTIG],
      ["", "lesen", GUELTIG, MELDUNG_EMAIL_UNGUELTIG],
      [undefined, "lesen", GUELTIG, MELDUNG_EMAIL_UNGUELTIG],
      [42, "lesen", GUELTIG, MELDUNG_EMAIL_UNGUELTIG],
      ["x@example.test", "root", GUELTIG, MELDUNG_ROLLE],
      ["x@example.test", "Admin", GUELTIG, MELDUNG_ROLLE],
      ["x@example.test", undefined, GUELTIG, MELDUNG_ROLLE],
      ["x@example.test", 1, GUELTIG, MELDUNG_ROLLE],
    ];
    for (const [email, role, password, fehler] of cases) {
      const result = await createUser(actor, { email, role, password });
      expect(result, JSON.stringify([email, role, password])).toEqual({ ok: false, fehler });
    }
    // Passwort ist kein String: abgelehnt (Text nicht festgelegt, aber verständlich)
    for (const password of [undefined, null, 123456789012, {}]) {
      const result = await createUser(actor, { email: "x@example.test", role: "lesen", password });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.fehler.length).toBeGreaterThan(0);
    }
    expect(await db.allUsers()).toEqual(before);
  });
});

describe("Rolle ändern und deaktivieren", () => {
  it("REQ-004: [4] der letzte aktive Admin kann nicht deaktiviert werden (auch nicht von sich selbst)", async () => {
    const { row, actor } = await admin();
    const before = await db.allUsers();
    expect(await deactivateUser(actor, row.id)).toEqual({
      ok: false,
      fehler: MELDUNG_LETZTER_ADMIN,
    });
    expect(await db.allUsers()).toEqual(before);
  });

  it("REQ-004: [4] der letzte aktive Admin kann nicht herabgestuft werden (auch nicht von sich selbst)", async () => {
    const { row, actor } = await admin();
    const before = await db.allUsers();
    for (const role of ["bearbeiter", "lesen"]) {
      expect(await changeRole(actor, row.id, role)).toEqual({
        ok: false,
        fehler: MELDUNG_LETZTER_ADMIN,
      });
    }
    expect(await db.allUsers()).toEqual(before);
  });

  it("REQ-004: [4] ein inaktiver Admin zählt nicht: der einzige aktive darf nicht deaktiviert werden", async () => {
    const { row, actor } = await admin();
    await db.insertUser({ role: "admin", active: false });
    expect(await deactivateUser(actor, row.id)).toEqual({
      ok: false,
      fehler: MELDUNG_LETZTER_ADMIN,
    });
    expect((await db.getUser(row.id))?.active).toBe(true);
  });

  it("REQ-004: [4] mit zwei aktiven Admins ist Herabstufen und Deaktivieren eines Admins erlaubt", async () => {
    const a = await admin();
    const b = await admin();
    expect(await changeRole(a.actor, b.row.id, "lesen")).toEqual({ ok: true });
    expect((await db.getUser(b.row.id))?.role).toBe("lesen");
    // jetzt ist a der letzte
    expect(await deactivateUser(a.actor, a.row.id)).toEqual({
      ok: false,
      fehler: MELDUNG_LETZTER_ADMIN,
    });
  });

  it("REQ-004: [4] zwei Admins stufen sich gleichzeitig gegenseitig herab: genau eine Änderung gelingt", async () => {
    for (let i = 0; i < 5; i++) {
      await db.reset();
      const a = await admin();
      const b = await admin();
      const results = await Promise.allSettled([
        changeRole(a.actor, b.row.id, "lesen"),
        changeRole(b.actor, a.row.id, "lesen"),
      ]);
      const ok = results.filter((r) => r.status === "fulfilled" && r.value.ok);
      expect(ok, `Durchlauf ${i}`).toHaveLength(1);
      const admins = (await db.allUsers()).filter((u) => u.role === "admin" && u.active);
      expect(admins).toHaveLength(1);
    }
  });

  it("REQ-004: [4] zwei Admins deaktivieren sich gleichzeitig gegenseitig: genau eine Änderung gelingt", async () => {
    for (let i = 0; i < 5; i++) {
      await db.reset();
      const a = await admin();
      const b = await admin();
      const results = await Promise.allSettled([
        deactivateUser(a.actor, b.row.id),
        deactivateUser(b.actor, a.row.id),
      ]);
      expect(results.filter((r) => r.status === "fulfilled" && r.value.ok)).toHaveLength(1);
      const admins = (await db.allUsers()).filter((u) => u.role === "admin" && u.active);
      expect(admins).toHaveLength(1);
    }
  });

  it("REQ-004: [5] Deaktivieren löscht alle Sitzungen des Benutzers, nicht die anderer", async () => {
    const { actor } = await admin();
    const target = await db.insertUser({ role: "bearbeiter" });
    const other = await db.insertUser({ role: "lesen" });
    await sessionFor(target.id);
    await sessionFor(target.id);
    await sessionFor(other.id);
    expect(await db.sessionCount(target.id)).toBe(2);
    expect(await deactivateUser(actor, target.id)).toEqual({ ok: true });
    expect((await db.getUser(target.id))?.active).toBe(false);
    expect(await db.sessionCount(target.id)).toBe(0);
    expect(await db.sessionCount(other.id)).toBe(1);
  });

  it("REQ-004: [5] erneutes Deaktivieren eines deaktivierten Kontos ist ohne Wirkung und ok", async () => {
    const { actor } = await admin();
    const target = await db.insertUser({ active: false });
    expect(await deactivateUser(actor, target.id)).toEqual({ ok: true });
    expect((await db.getUser(target.id))?.active).toBe(false);
  });

  it("REQ-004: [8] Rolle ändern mit gültiger Rolle wirkt", async () => {
    const { actor } = await admin();
    const target = await db.insertUser({ role: "lesen" });
    expect(await changeRole(actor, target.id, "bearbeiter")).toEqual({ ok: true });
    expect((await db.getUser(target.id))?.role).toBe("bearbeiter");
  });

  it("REQ-004: [8] ungültige Rolle beim Ändern wird abgelehnt, nichts ändert sich", async () => {
    const { actor } = await admin();
    const target = await db.insertUser({ role: "lesen" });
    const before = await db.allUsers();
    for (const role of ["root", "", "ADMIN", undefined, null, 7, {}]) {
      expect(await changeRole(actor, target.id, role)).toEqual({
        ok: false,
        fehler: MELDUNG_ROLLE,
      });
    }
    expect(await db.allUsers()).toEqual(before);
  });

  it("REQ-004: [8] unbekannte oder nicht numerische benutzerId wird abgelehnt, nichts ändert sich", async () => {
    const { actor } = await admin();
    await db.insertUser({ role: "lesen" });
    const before = await db.allUsers();
    for (const id of [
      99999,
      0,
      -1,
      1.5,
      Number.NaN,
      "abc",
      "1; DROP TABLE users",
      undefined,
      null,
    ]) {
      const label = String(id);
      expect(await changeRole(actor, id as number, "lesen"), `changeRole ${label}`).toEqual({
        ok: false,
        fehler: MELDUNG_NICHT_GEFUNDEN,
      });
      expect(await deactivateUser(actor, id as number), `deactivate ${label}`).toEqual({
        ok: false,
        fehler: MELDUNG_NICHT_GEFUNDEN,
      });
    }
    expect(await db.allUsers()).toEqual(before);
  });
});

describe("Liste", () => {
  it("REQ-004: [1] listUsers liefert id, E-Mail, Rolle und Status, aber keine Passwort-Hashes", async () => {
    const { row, actor } = await admin("liste-admin@example.test");
    const other = await db.insertUser({
      role: "lesen",
      active: false,
      email: "liste-lesen@example.test",
    });
    const users = await listUsers(actor);
    expect(users).toEqual(
      expect.arrayContaining([
        { id: row.id, email: "liste-admin@example.test", role: "admin", active: true },
        { id: other.id, email: "liste-lesen@example.test", role: "lesen", active: false },
      ]),
    );
    expect(JSON.stringify(users)).not.toMatch(/password|scrypt/);
  });
});

describe("Berechtigung in der Logik (zweite serverseitige Linie)", () => {
  const roles: Exclude<Role, "admin">[] = ["lesen", "bearbeiter"];

  for (const role of roles) {
    it(`REQ-003: [1, 2, 3] Handelnder mit Rolle ${role} wird bei allen Verwaltungsaktionen abgewiesen`, async () => {
      const actorRow = await db.insertUser({ role });
      await admin();
      const target = await db.insertUser({ role: "lesen", email: "ziel@example.test" });
      const actor = db.asActor(actorRow);
      const before = await db.allUsers();
      const sessionsBefore = await db.sessionCount();

      await expectForbidden(listUsers(actor));
      await expectForbidden(
        createUser(actor, { email: "neu@example.test", role: "admin", password: GUELTIG }),
      );
      await expectForbidden(changeRole(actor, target.id, "admin"));
      await expectForbidden(changeRole(actor, actorRow.id, "admin"));
      await expectForbidden(deactivateUser(actor, target.id));

      expect(await db.allUsers()).toEqual(before);
      expect(await db.sessionCount()).toBe(sessionsBefore);
    });
  }

  it("REQ-003: [3] ein Admin mit ausstehendem Passwortwechsel darf nicht verwalten", async () => {
    const row = await db.insertUser({ role: "admin", mustChangePassword: true });
    const target = await db.insertUser({ role: "lesen" });
    await expectForbidden(deactivateUser(db.asActor(row), target.id));
    expect((await db.getUser(target.id))?.active).toBe(true);
  });
});
