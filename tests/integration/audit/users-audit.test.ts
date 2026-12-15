import { describe, expect, it } from "vitest";
import { listAuditEntries } from "../../../src/lib/audit/read";
import { createSession } from "../../../src/lib/auth/session";
import {
  changeInitialPassword,
  changeOwnPassword,
  changeRole,
  createUser,
  deactivateUser,
  reactivateUser,
  resetPassword,
} from "../../../src/lib/auth/users";
import { captureConsole } from "../../support/console";
import { setupTestDb, type Role } from "../../support/db";

const db = setupTestDb();

const T0 = new Date("2026-03-10T08:00:00.000Z");
const T1 = new Date("2026-03-10T08:30:00.000Z");
const GUELTIG = "Gueltiges-Passwort-1";
const NEU = "Neues-Passwort-4711";
const NICHT_PROTOKOLLIERT =
  "Die Änderung wurde nicht gespeichert, weil sie nicht protokolliert werden konnte. Bitte versuchen Sie es später erneut.";
const KEIN_FILTER = { benutzerId: null, objektTyp: null, von: null, bis: null };

async function admin(email?: string) {
  const row = await db.insertUser({ role: "admin", email });
  return { row, actor: db.asActor(row) };
}

async function actorWith(role: Role) {
  const row = await db.insertUser({ role });
  return db.asActor(row);
}

const entries = async () => db.auditEntries();

async function expectForbidden(promise: Promise<unknown>) {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error, "erwartet ForbiddenError").toBeInstanceOf(Error);
  expect((error as Error).constructor.name).toBe("ForbiddenError");
}

describe("Benutzer anlegen protokollieren", () => {
  it("REQ-102: [1] createUser: Eintrag 'angelegt' mit Admin als Benutzer, neuem Benutzer als Objekt und E-Mail, Rolle, Status als neuen Werten", async () => {
    const { row, actor } = await admin();
    const result = await createUser(
      actor,
      { email: " Neu@Example.Test ", role: "bearbeiter", password: GUELTIG },
      T0,
    );
    expect(result).toEqual({ ok: true });
    const created = await db.getUserByEmail("neu@example.test");
    const list = await entries();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      action: "created",
      actor_id: row.id,
      actor_label: row.email,
      object_type: "user",
      object_id: created?.id,
      object_label: "neu@example.test",
      parent_type: null,
      parent_id: null,
    });
    expect(list[0]?.occurred_at.getTime()).toBe(T0.getTime());
    expect(list[0]?.changes).toEqual([
      { feld: "E-Mail", neu: "neu@example.test" },
      { feld: "Rolle", neu: "Bearbeiter" },
      { feld: "Status", neu: "aktiv" },
    ]);
  });

  it.each([
    ["admin", "Admin"],
    ["bearbeiter", "Bearbeiter"],
    ["lesen", "Lesen"],
  ])("REQ-102: [1] die Rolle %s wird mit ihrem Titel %s protokolliert", async (role, title) => {
    const { actor } = await admin();
    await createUser(actor, { email: `${role}@example.test`, role, password: GUELTIG }, T0);
    expect((await entries())[0]?.changes).toContainEqual({ feld: "Rolle", neu: title });
  });
});

describe("Rolle und Status protokollieren", () => {
  it("REQ-102: [2] changeRole speichert alte und neue Rolle", async () => {
    const { row, actor } = await admin();
    const target = await db.insertUser({ role: "lesen" });
    expect(await changeRole(actor, target.id, "bearbeiter", T1)).toEqual({ ok: true });
    const list = await entries();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      action: "updated",
      actor_id: row.id,
      object_type: "user",
      object_id: target.id,
      object_label: target.email,
    });
    expect(list[0]?.occurred_at.getTime()).toBe(T1.getTime());
    expect(list[0]?.changes).toEqual([{ feld: "Rolle", alt: "Lesen", neu: "Bearbeiter" }]);
  });

  it("REQ-102: [3] deactivateUser speichert Status 'aktiv' → 'deaktiviert'; gelöschte Sitzungen sind keine Abmeldung", async () => {
    const { row, actor } = await admin();
    const target = await db.insertUser({ role: "bearbeiter" });
    const client = await db.pool.connect();
    try {
      await createSession(client, target.id, T0);
      await createSession(client, target.id, T0);
    } finally {
      client.release();
    }
    expect(await deactivateUser(actor, target.id, T1)).toEqual({ ok: true });
    expect(await db.sessionCount(target.id)).toBe(0);
    const list = await entries();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      action: "updated",
      actor_id: row.id,
      object_id: target.id,
    });
    expect(list[0]?.changes).toEqual([{ feld: "Status", alt: "aktiv", neu: "deaktiviert" }]);
    expect(list.some((e) => e.action === "logout")).toBe(false);
  });

  it("REQ-102: [12] gleiche Rolle setzen und ein bereits deaktiviertes Konto deaktivieren: ok, kein Eintrag", async () => {
    const { actor } = await admin();
    const target = await db.insertUser({ role: "lesen" });
    const inactive = await db.insertUser({ active: false });
    expect(await changeRole(actor, target.id, "lesen", T1)).toEqual({ ok: true });
    expect(await deactivateUser(actor, inactive.id, T1)).toEqual({ ok: true });
    expect(await entries()).toHaveLength(0);
  });
});

describe("Passwortwechsel protokollieren", () => {
  it("REQ-102: [4] changeInitialPassword: Eintrag 'Passwort geändert' ohne alte und neue Werte, Benutzer = Objekt", async () => {
    const row = await db.insertUser({ mustChangePassword: true });
    const user = db.asActor(row);
    expect(await changeInitialPassword(user, NEU, T1)).toEqual({ ok: true });
    const list = await entries();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      action: "password_changed",
      actor_id: row.id,
      actor_label: row.email,
      object_type: "user",
      object_id: row.id,
      object_label: row.email,
      changes: [],
    });
    expect(list[0]?.occurred_at.getTime()).toBe(T1.getTime());
  });

  it("REQ-102: [4] zwei gleichzeitige Passwortwechsel erzeugen genau einen Eintrag", async () => {
    const row = await db.insertUser({ mustChangePassword: true });
    const user = db.asActor(row);
    await Promise.all([
      changeInitialPassword(user, "Erstes-Passwort-1234", T1),
      changeInitialPassword(user, "Zweites-Passwort-5678", T1),
    ]);
    expect((await entries()).filter((e) => e.action === "password_changed")).toHaveLength(1);
  });
});

describe("Keine Passwörter im Protokoll", () => {
  it("REQ-102: [6] weder Startpasswort noch neues Passwort noch Hash stehen in einer Zeile", async () => {
    const { actor } = await admin();
    const start = "Start-Geheim-Passwort-1";
    await createUser(actor, { email: "geheim@example.test", role: "lesen", password: start }, T0);
    const created = await db.getUserByEmail("geheim@example.test");
    const user = db.asActor(created as NonNullable<typeof created>);
    await changeInitialPassword(user, NEU, T1);
    await changeRole(actor, user.id, "bearbeiter", T1);
    await deactivateUser(actor, user.id, T1);
    const hashes = (await db.allUsers()).map((u) => u.password_hash);
    const text = JSON.stringify(await entries());
    for (const secret of [start, NEU, ...hashes, "scrypt$", "password_hash", "passwort"]) {
      expect(text.toLowerCase()).not.toContain(secret.toLowerCase());
    }
  });
});

describe("Protokolleintrag nicht speicherbar", () => {
  it("REQ-102: [7] jede der vier Funktionen liefert die Meldung, Benutzer und Sitzungen bleiben unverändert", async () => {
    const { actor } = await admin();
    const target = await db.insertUser({ role: "lesen" });
    const pending = await db.insertUser({ mustChangePassword: true });
    const client = await db.pool.connect();
    try {
      await createSession(client, target.id, T0);
    } finally {
      client.release();
    }
    const usersBefore = await db.allUsers();
    const sessionsBefore = await db.sessionCount();
    await db.failAuditInserts();
    try {
      const fail = { ok: false, fehler: NICHT_PROTOKOLLIERT };
      expect(
        await createUser(
          actor,
          { email: "neu@example.test", role: "lesen", password: GUELTIG },
          T1,
        ),
      ).toEqual(fail);
      expect(await changeRole(actor, target.id, "admin", T1)).toEqual(fail);
      expect(await deactivateUser(actor, target.id, T1)).toEqual(fail);
      expect(await changeInitialPassword(db.asActor(pending), NEU, T1)).toEqual(fail);
    } finally {
      await db.restoreAuditInserts();
    }
    expect(await db.allUsers()).toEqual(usersBefore);
    expect(await db.sessionCount()).toBe(sessionsBefore);
    expect(await entries()).toHaveLength(0);
  });
});

describe("Abgelehnte Aktionen erzeugen keinen Eintrag", () => {
  it("REQ-102: [9] createUser: doppelte E-Mail, ungültige E-Mail, ungültige Rolle, Startpasswort mit 11 Zeichen", async () => {
    const { actor } = await admin();
    const existing = await db.insertUser();
    const results = [
      await createUser(actor, { email: existing.email, role: "lesen", password: GUELTIG }, T0),
      await createUser(actor, { email: "keine-mail", role: "lesen", password: GUELTIG }, T0),
      await createUser(actor, { email: "a@example.test", role: "root", password: GUELTIG }, T0),
      await createUser(
        actor,
        { email: "b@example.test", role: "lesen", password: "Elf-Zeiche1" },
        T0,
      ),
    ];
    expect(results.every((r) => r.ok === false)).toBe(true);
    expect(await entries()).toHaveLength(0);
  });

  it("REQ-102: [9] changeRole und deactivateUser beim letzten Admin, mit ungültiger Rolle, unbekannter ID", async () => {
    const { row, actor } = await admin();
    const results = [
      await changeRole(actor, row.id, "lesen", T0),
      await deactivateUser(actor, row.id, T0),
      await changeRole(actor, row.id, "root", T0),
      await changeRole(actor, 424242, "lesen", T0),
      await deactivateUser(actor, 424242, T0),
      await changeRole(actor, "abc", "lesen", T0),
    ];
    expect(results.every((r) => r.ok === false)).toBe(true);
    expect(await entries()).toHaveLength(0);
    expect((await db.getUser(row.id))?.role).toBe("admin");
  });

  it.each(["lesen", "bearbeiter"] as const)(
    "REQ-102: [9] Akteur mit Rolle %s: ForbiddenError, kein Eintrag",
    async (role) => {
      await admin();
      const actor = await actorWith(role);
      const target = await db.insertUser();
      await expectForbidden(
        createUser(actor, { email: "x@example.test", role: "lesen", password: GUELTIG }, T0),
      );
      await expectForbidden(changeRole(actor, target.id, "admin", T0));
      await expectForbidden(deactivateUser(actor, target.id, T0));
      expect(await entries()).toHaveLength(0);
    },
  );

  it("REQ-102: [9] changeInitialPassword: 11 Zeichen, gleich dem bisherigen Passwort, ohne ausstehende Pflicht", async () => {
    const pending = await db.insertUser({ mustChangePassword: true });
    const done = await db.insertUser({ mustChangePassword: false });
    expect(await changeInitialPassword(db.asActor(pending), "Elf-Zeiche1", T0)).toMatchObject({
      ok: false,
    });
    expect(await changeInitialPassword(db.asActor(pending), pending.password, T0)).toMatchObject({
      ok: false,
    });
    expect(await changeInitialPassword(db.asActor(done), NEU, T0)).toMatchObject({ ok: false });
    expect(await entries()).toHaveLength(0);
  });
});

describe("Einträge überdauern deaktivierte Konten", () => {
  it("REQ-011: [4] nach der Deaktivierung bleiben die früheren Einträge des Benutzers und erscheinen im Gesamtprotokoll", async () => {
    const { actor } = await admin();
    await createUser(
      actor,
      { email: "kurzzeit@example.test", role: "lesen", password: GUELTIG },
      T0,
    );
    const created = await db.getUserByEmail("kurzzeit@example.test");
    const id = (created as NonNullable<typeof created>).id;
    await changeInitialPassword(
      db.asActor({ ...(created as NonNullable<typeof created>) }),
      NEU,
      T0,
    );
    await deactivateUser(actor, id, T1);
    const result = await listAuditEntries(actor, { ...KEIN_FILTER, objektTyp: "user" }, null);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const own = result.seite.eintraege.filter((e) => e.objektId === id);
    expect(own.map((e) => e.aktion).sort()).toEqual(["created", "password_changed", "updated"]);
    expect(own.some((e) => e.benutzer === "kurzzeit@example.test")).toBe(true);
  });
});

describe("Kontosicherheit protokollieren (REQ-006 bis REQ-008)", () => {
  const START = "Zurueckgesetzt-Start-1";
  const EIGENES_NEU = "Eigenes-Neues-Passwort-2";

  async function session(userId: number) {
    const client = await db.pool.connect();
    try {
      return await createSession(client, userId, T0);
    } finally {
      client.release();
    }
  }

  it("REQ-006: [5] Zurücksetzen: 'Passwort geändert' mit Admin als Benutzer und Ziel als Objekt, ohne Werte", async () => {
    const { row, actor } = await admin();
    const target = await db.insertUser();
    expect(await resetPassword(actor, target.id, START, T1)).toEqual({ ok: true });
    const list = await entries();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      action: "password_changed",
      actor_id: row.id,
      actor_label: row.email,
      object_type: "user",
      object_id: target.id,
      object_label: target.email,
      changes: [],
    });
    expect(list[0]?.occurred_at.getTime()).toBe(T1.getTime());
  });

  it("REQ-007: [4] eigener Wechsel: 'Passwort geändert' mit Benutzer als Handelndem und Objekt", async () => {
    const row = await db.insertUser({ role: "bearbeiter" });
    const token = await session(row.id);
    await changeOwnPassword(
      db.asActor(row),
      token,
      { current: row.password, next: EIGENES_NEU },
      T1,
    );
    const list = await entries();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      action: "password_changed",
      actor_id: row.id,
      object_type: "user",
      object_id: row.id,
      changes: [],
    });
  });

  it("REQ-008: [3] Reaktivieren: Status deaktiviert → aktiv mit Admin als Benutzer", async () => {
    const { row, actor } = await admin();
    const target = await db.insertUser({ active: false });
    await reactivateUser(actor, target.id, T1);
    const list = await entries();
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      action: "updated",
      actor_id: row.id,
      object_type: "user",
      object_id: target.id,
      object_label: target.email,
    });
    expect(list[0]?.changes).toEqual([{ feld: "Status", alt: "deaktiviert", neu: "aktiv" }]);
  });

  it("REQ-006: [6] REQ-007: [5] Passwörter erscheinen weder im Protokoll noch in der Konsole", async () => {
    const { actor } = await admin();
    const target = await db.insertUser();
    const self = await db.insertUser();
    const token = await session(self.id);
    const captured = await captureConsole(async () => {
      await resetPassword(actor, target.id, START, T1);
      await changeOwnPassword(
        db.asActor(self),
        token,
        { current: "Falsch-Geraten-12", next: EIGENES_NEU },
        T1,
      );
      await changeOwnPassword(
        db.asActor(self),
        token,
        { current: self.password, next: EIGENES_NEU },
        T1,
      );
    });
    const hashes = (await db.allUsers()).map((u) => u.password_hash);
    const text = JSON.stringify(await entries()) + captured.output;
    for (const secret of [
      START,
      EIGENES_NEU,
      self.password,
      "Falsch-Geraten-12",
      ...hashes,
      "scrypt$",
    ]) {
      expect(text).not.toContain(secret);
    }
  });

  it("REQ-006: [12] REQ-007: [14] REQ-008: [7] Eintrag nicht speicherbar: Meldung, nichts geändert", async () => {
    const { actor } = await admin();
    const target = await db.insertUser({ failedAttempts: 2 });
    const inactive = await db.insertUser({ active: false });
    const self = await db.insertUser({ failedAttempts: 4 });
    const selfToken = await session(self.id);
    await session(target.id);
    await session(self.id);
    const usersBefore = await db.allUsers();
    const sessionsBefore = await db.sessionCount();
    await db.failAuditInserts();
    try {
      const fail = { ok: false, fehler: NICHT_PROTOKOLLIERT };
      expect(await resetPassword(actor, target.id, START, T1)).toEqual(fail);
      expect(await reactivateUser(actor, inactive.id, T1)).toEqual(fail);
      expect(
        await changeOwnPassword(
          db.asActor(self),
          selfToken,
          { current: self.password, next: EIGENES_NEU },
          T1,
        ),
      ).toEqual(fail);
      // fünfter Fehlversuch würde sperren: Eintrag "Konto gesperrt" scheitert, Zähler bleibt
      expect(
        await changeOwnPassword(
          db.asActor(self),
          selfToken,
          { current: "Falsch-Geraten-12", next: EIGENES_NEU },
          T1,
        ),
      ).toEqual(fail);
    } finally {
      await db.restoreAuditInserts();
    }
    expect(await db.allUsers()).toEqual(usersBefore);
    expect(await db.sessionCount()).toBe(sessionsBefore);
    expect(await entries()).toHaveLength(0);
  });
});
