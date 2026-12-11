import { describe, expect, it } from "vitest";
import { readObjectHistory, type HistorienTyp } from "../../../src/lib/audit/read";
import { actorFromUser, recordChange } from "../../../src/lib/audit/record";
import { ForbiddenError, ROLLEN_ALLE, type Role } from "../../../src/lib/auth/roles";
import { withTransaction } from "../../../src/lib/db/pool";
import { setupBeispiel } from "../../support/audit-beispiel";
import { setupTestDb } from "../../support/db";

const db = setupTestDb();
const bsp = setupBeispiel(db);

const NICHT_GEFUNDEN = "Das Objekt wurde nicht gefunden.";
const T = (minutes: number) => new Date(Date.UTC(2026, 2, 10, 9, minutes, 0));

async function actor(role: Role = "bearbeiter", email?: string) {
  return db.asActor(await db.insertUser({ role, email }));
}

async function history(
  a: Awaited<ReturnType<typeof actor>>,
  id: unknown,
  nach: string | null = null,
  typ: HistorienTyp = bsp.historienTyp,
) {
  return readObjectHistory(a, typ, id, nach);
}

async function neu(
  a: Awaited<ReturnType<typeof actor>>,
  name = "Alpha",
  now = T(0),
): Promise<number> {
  const r = await bsp.anlegen(a, { name, menge: 1 }, now);
  if (!r.ok) throw new Error("Anlegen erwartet");
  return r.id;
}

async function ok(promise: ReturnType<typeof readObjectHistory>) {
  const result = await promise;
  if (!result.ok) throw new Error(`Historie erwartet, Fehler: ${result.fehler}`);
  return result.seite;
}

describe("Historie eines Objekts", () => {
  it("REQ-104: [1] alle Einträge des Objekts, absteigend, mit Zeitpunkt, Benutzer, Aktion und Feldern", async () => {
    const a = await actor("bearbeiter", "a@example.test");
    const b = await actor("admin", "b@example.test");
    const id = await neu(a);
    await bsp.aendern(b, id, { menge: 2 }, T(5));
    await bsp.aendern(a, id, { name: "Beta", notiz: "n" }, T(10));
    const seite = await ok(history(await actor("lesen"), id));
    expect(seite.eintraege.map((e) => [e.benutzer, e.aktion])).toEqual([
      ["a@example.test", "updated"],
      ["b@example.test", "updated"],
      ["a@example.test", "created"],
    ]);
    expect(seite.eintraege[0]?.aenderungen).toEqual([
      { feld: "Name", alt: "Alpha", neu: "Beta" },
      { feld: "Notiz", alt: null, neu: "n" },
    ]);
    expect(seite.eintraege[1]?.aenderungen).toEqual([{ feld: "Menge", alt: "1", neu: "2" }]);
    expect(seite.eintraege[2]?.aenderungen.map((c) => c.feld)).toEqual(["Name", "Menge", "Notiz"]);
    expect(seite.eintraege[0]?.zeitpunkt.getTime()).toBe(T(10).getTime());
    expect(seite.weiter).toBeNull();
  });

  it("REQ-104: [2] Zeitpunkte im Format TT.MM.JJJJ HH:MM:SS in deutscher Zeit", async () => {
    const a = await actor();
    const id = await neu(a, "Alpha", new Date("2026-03-10T23:30:15Z"));
    await bsp.aendern(a, id, { menge: 2 }, new Date("2026-07-01T10:00:00Z"));
    const seite = await ok(history(a, id));
    expect(seite.eintraege.map((e) => e.zeitpunktText)).toEqual([
      "01.07.2026 12:00:00",
      "11.03.2026 00:30:15",
    ]);
  });

  it("REQ-104: [3] 60 Einträge: eine Seite mit 50, die zweite mit 10", async () => {
    const a = await actor();
    const id = await neu(a);
    for (let i = 2; i <= 60; i++) await bsp.aendern(a, id, { menge: i }, T(i));
    const p1 = await ok(history(a, id));
    expect(p1.eintraege).toHaveLength(50);
    expect(p1.weiter).not.toBeNull();
    const p2 = await ok(history(a, id, p1.weiter));
    expect(p2.eintraege).toHaveLength(10);
    expect(p2.weiter).toBeNull();
    const ids = [...p1.eintraege, ...p2.eintraege].map((e) => e.id);
    expect(new Set(ids).size).toBe(60);
  });

  it("REQ-104: [4] existierendes Objekt ohne Einträge: leere Seite", async () => {
    await db.pool.query("INSERT INTO beispiel (name) VALUES ('Ohne Eintrag')");
    const seite = await ok(history(await actor(), 1));
    expect(seite).toEqual({ eintraege: [], weiter: null });
  });

  it.each([[999], [0], ["abc"], [-1], [1.5], [2_147_483_648], [null], [undefined], ["1; DROP"]])(
    "REQ-104: [5] nie existierende oder ungültige ID %s: Fehlermeldung, keine Einträge anderer Objekte",
    async (id) => {
      const a = await actor();
      await neu(a);
      const result = await history(a, id);
      expect(result).toEqual({ ok: false, fehler: NICHT_GEFUNDEN });
    },
  );

  it("REQ-011: [4] ein gelöschtes Objekt hat weiter eine abrufbare Historie", async () => {
    const a = await actor();
    const id = await neu(a);
    await bsp.loeschen(a, id, T(5));
    expect(await bsp.get(id)).toBeUndefined();
    const seite = await ok(history(a, id));
    expect(seite.eintraege.map((e) => e.aktion)).toEqual(["deleted", "created"]);
  });

  it("REQ-104: [6] Typ nur für Admins: Akteur lesen und bearbeiter erhalten ForbiddenError, Admin die Einträge", async () => {
    const a = await actor();
    const id = await neu(a);
    for (const role of ["lesen", "bearbeiter"] as const) {
      await expect(
        history(await actor(role), id, null, bsp.historienTypAdmin),
      ).rejects.toBeInstanceOf(ForbiddenError);
    }
    const seite = await ok(history(await actor("admin"), id, null, bsp.historienTypAdmin));
    expect(seite.eintraege).toHaveLength(1);
  });

  it("REQ-104: [6] bei der Rollenprüfung zählt auch ein ausstehender Passwortwechsel", async () => {
    const a = await actor();
    const id = await neu(a);
    const pending = db.asActor(await db.insertUser({ role: "lesen", mustChangePassword: true }));
    await expect(history(pending, id)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("REQ-104: [8] Einträge der untergeordneten Objekte erscheinen in der Historie des Elternobjekts, nicht in der fremder Objekte", async () => {
    const a = await actor();
    const mine = await neu(a, "Akte A", T(0));
    const other = await neu(a, "Akte B", T(1));
    const k1 = await bsp.kindAnlegen(a, mine, "Frist 1", T(2));
    const k2 = await bsp.kindAnlegen(a, other, "Frist B", T(3));
    if (!k1.ok || !k2.ok) throw new Error("Kind erwartet");
    await bsp.kindAendern(a, k1.id, "Frist 1 geändert", T(4));
    await bsp.kindLoeschen(a, k1.id, T(5));
    const seiteA = await ok(history(a, mine));
    expect(seiteA.eintraege.map((e) => [e.objektTyp, e.aktion, e.objekt])).toEqual([
      ["beispiel_kind", "deleted", "Frist 1 geändert"],
      ["beispiel_kind", "updated", "Frist 1 geändert"],
      ["beispiel_kind", "created", "Frist 1"],
      ["beispiel", "created", "Akte A"],
    ]);
    const seiteB = await ok(history(a, other));
    expect(seiteB.eintraege.map((e) => e.objekt)).toEqual(["Frist B", "Akte B"]);
  });

  it("REQ-104: [8] nur direkte Kinder: Einträge mit einem anderen Elternobjekt desselben Typs erscheinen nicht", async () => {
    const a = await actor();
    const mine = await neu(a);
    await db.insertAuditEntry({
      occurredAt: T(3),
      objectType: "beispiel_kind",
      objectId: 50,
      objectLabel: "fremdes Kind",
      parentType: "beispiel",
      parentId: mine + 1,
    });
    await db.insertAuditEntry({
      occurredAt: T(4),
      objectType: "beispiel_kind",
      objectId: 51,
      objectLabel: "Kind mit anderem Elterntyp",
      parentType: "andere",
      parentId: mine,
    });
    const seite = await ok(history(a, mine));
    expect(seite.eintraege.map((e) => e.objekt)).toEqual(["Alpha"]);
  });

  it("REQ-104: [9] Stammdaten ohne Parent erscheinen nur in ihrer eigenen Historie, nicht in der Historie eines Objekts mit gleicher ID", async () => {
    const a = await actor();
    const id = await neu(a); // beispiel 1
    await withTransaction(
      (client) =>
        recordChange(
          client,
          {
            actor: actorFromUser(a),
            object: { type: "stamm", id },
            objectLabel: "Beteiligter",
            before: { Anschrift: "Alt" },
            after: { Anschrift: "Neu" },
          },
          T(5),
        ),
      "test",
    );
    const stamm: HistorienTyp = {
      objektTyp: "stamm",
      rollen: ROLLEN_ALLE,
      existiert: async () => true,
    };
    expect((await ok(history(a, id))).eintraege.map((e) => e.objektTyp)).toEqual(["beispiel"]);
    const own = await ok(history(a, id, null, stamm));
    expect(own.eintraege.map((e) => e.objektTyp)).toEqual(["stamm"]);
    expect(own.eintraege[0]?.aenderungen).toEqual([{ feld: "Anschrift", alt: "Alt", neu: "Neu" }]);
  });

  it("REQ-102: [11], REQ-103: [8] Benutzer- und Anmeldeeinträge erscheinen in keiner Historie, auch bei gleicher numerischer ID", async () => {
    const a = await actor();
    const id = await neu(a);
    for (const objectType of ["user", "login"]) {
      await db.insertAuditEntry({
        occurredAt: T(7),
        actorId: a.id,
        actorLabel: a.email,
        objectType,
        objectId: id,
        objectLabel: `hostil-${objectType}`,
      });
    }
    const seite = await ok(history(a, id));
    expect(seite.eintraege.map((e) => e.objektTyp)).toEqual(["beispiel"]);
  });

  it("REQ-102: [11], REQ-103: [8] ein Systemtyp als HistorienTyp ist ein Programmierfehler", async () => {
    const a = await actor();
    for (const objektTyp of ["user", "login"]) {
      const typ: HistorienTyp = { objektTyp, rollen: ROLLEN_ALLE, existiert: async () => true };
      const error = await history(a, 1, null, typ).then(
        () => undefined,
        (e: unknown) => e,
      );
      expect(error, objektTyp).toBeInstanceOf(Error);
      expect(error).not.toBeInstanceOf(ForbiddenError);
    }
  });
});
