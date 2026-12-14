import { describe, expect, it } from "vitest";
import { parseCursor, parseProtokollFilter } from "../../../src/lib/audit/filter";
import { listAuditEntries } from "../../../src/lib/audit/read";
import { ForbiddenError } from "../../../src/lib/auth/roles";
import { setupTestDb, type Role } from "../../support/db";

const db = setupTestDb();

type Filter = {
  benutzerId: number | null;
  kontoId?: number | null;
  objektTyp: string | null;
  von: string | null;
  bis: string | null;
};
const KEIN_FILTER: Filter = { benutzerId: null, objektTyp: null, von: null, bis: null };
const at = (iso: string) => new Date(iso);

async function adminActor() {
  return db.asActor(await db.insertUser({ role: "admin" }));
}

async function page(filter: Partial<Filter> = {}, nach: string | null = null) {
  const actor = await adminActor();
  const result = await listAuditEntries(actor, { ...KEIN_FILTER, ...filter }, nach);
  if (!result.ok) throw new Error(`Seite erwartet, Fehler: ${result.fehler.join(" ")}`);
  return result.seite;
}

const labels = (seite: { eintraege: { objekt: string | null }[] }) =>
  seite.eintraege.map((e) => e.objekt);

describe("Gesamtprotokoll: Anzeige", () => {
  it("REQ-012: [1] Einträge nach Zeitpunkt absteigend, bei gleichem Zeitpunkt der später gespeicherte zuerst", async () => {
    await db.insertAuditEntry({ occurredAt: at("2026-03-10T10:00:00Z"), objectLabel: "mitte-1" });
    await db.insertAuditEntry({ occurredAt: at("2026-03-10T09:00:00Z"), objectLabel: "alt" });
    await db.insertAuditEntry({ occurredAt: at("2026-03-10T10:00:00Z"), objectLabel: "mitte-2" });
    await db.insertAuditEntry({ occurredAt: at("2026-03-11T08:00:00Z"), objectLabel: "neu" });
    expect(labels(await page())).toEqual(["neu", "mitte-2", "mitte-1", "alt"]);
  });

  it("REQ-012: [2] jeder Eintrag zeigt Zeitpunkt, Benutzer, Ereignis, Objekttyp, Objekt und die Änderungen", async () => {
    const id = await db.insertAuditEntry({
      occurredAt: at("2026-03-10T10:11:12Z"),
      actorLabel: "wer@example.test",
      action: "updated",
      objectType: "user",
      objectId: 7,
      objectLabel: "ziel@example.test",
      changes: [{ feld: "Rolle", alt: "Lesen", neu: "Admin" }],
    });
    await db.insertAuditEntry({
      occurredAt: at("2026-03-10T10:00:00Z"),
      actorLabel: "wer@example.test",
      action: "login_failed",
      objectType: "login",
    });
    await db.insertAuditEntry({
      occurredAt: at("2026-03-10T09:00:00Z"),
      action: "deleted",
      objectType: "beispiel",
      objectId: 3,
      objectLabel: "Alpha",
      changes: [{ feld: "Name", alt: "Alpha" }],
    });
    const seite = await page();
    const [e1, e2, e3] = seite.eintraege;
    expect(e1).toMatchObject({
      id,
      benutzer: "wer@example.test",
      aktion: "updated",
      aktionText: "geändert",
      objektTyp: "user",
      objektTypText: "Benutzer",
      objektId: 7,
      objekt: "ziel@example.test",
      aenderungen: [{ feld: "Rolle", alt: "Lesen", neu: "Admin" }],
    });
    expect(e1?.zeitpunkt.getTime()).toBe(at("2026-03-10T10:11:12Z").getTime());
    expect(e2).toMatchObject({
      aktion: "login_failed",
      aktionText: "Anmeldung fehlgeschlagen",
      objektTyp: "login",
      objektTypText: "Anmeldung",
      objektId: null,
      objekt: null,
      aenderungen: [],
    });
    expect(e3).toMatchObject({
      aktionText: "gelöscht",
      objektTyp: "beispiel",
      objektTypText: "beispiel", // unbekannter Typ: der Code
      aenderungen: [{ feld: "Name", alt: "Alpha" }],
    });
    expect(typeof e1?.id).toBe("string");
  });

  it.each([
    ["created", "angelegt"],
    ["updated", "geändert"],
    ["deleted", "gelöscht"],
    ["password_changed", "Passwort geändert"],
    ["login_succeeded", "Anmeldung erfolgreich"],
    ["login_failed", "Anmeldung fehlgeschlagen"],
    ["account_locked", "Konto gesperrt"],
    ["logout", "Abmeldung"],
  ])("REQ-012: [2] Aktion %s wird als '%s' angezeigt", async (action, text) => {
    await db.insertAuditEntry({ occurredAt: at("2026-03-10T10:00:00Z"), action });
    expect((await page()).eintraege[0]?.aktionText).toBe(text);
  });

  it.each([
    ["2026-01-15T23:00:00Z", "16.01.2026 00:00:00"], // Winter: 23:00 UTC = nächster Tag 00:00 MEZ
    ["2026-01-15T22:59:59Z", "15.01.2026 23:59:59"],
    ["2026-03-28T23:30:00Z", "29.03.2026 00:30:00"],
    ["2026-03-29T00:59:59Z", "29.03.2026 01:59:59"], // letzte Sekunde MEZ
    ["2026-03-29T01:00:00Z", "29.03.2026 03:00:00"], // Beginn der Sommerzeit
    ["2026-07-01T22:00:00Z", "02.07.2026 00:00:00"], // Sommer: UTC+2
    ["2026-10-25T00:59:59Z", "25.10.2026 02:59:59"], // letzte Sekunde MESZ
    ["2026-10-25T01:00:00Z", "25.10.2026 02:00:00"], // Ende der Sommerzeit
    ["2026-12-31T23:59:59Z", "01.01.2027 00:59:59"],
  ])("REQ-012: [3] %s wird als %s in deutscher Zeit angezeigt", async (utc, expected) => {
    await db.insertAuditEntry({ occurredAt: at(utc) });
    const seite = await page();
    expect(seite.eintraege[0]?.zeitpunktText).toBe(expected);
    expect(seite.eintraege[0]?.zeitpunktText).toMatch(/^\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}:\d{2}$/);
  });
});

describe("Gesamtprotokoll: Filter", () => {
  it("REQ-012: [4] Filter Benutzer: nur Einträge des Benutzers, auch Fehlversuche mit seiner E-Mail ohne Konto-ID", async () => {
    const u1 = await db.insertUser({ email: "eins@example.test" });
    const u2 = await db.insertUser({ email: "zwei@example.test" });
    const t = at("2026-03-10T10:00:00Z");
    await db.insertAuditEntry({
      occurredAt: t,
      actorId: u1.id,
      actorLabel: u1.email,
      objectLabel: "von-eins",
    });
    await db.insertAuditEntry({
      occurredAt: t,
      actorId: u2.id,
      actorLabel: u2.email,
      objectLabel: "von-zwei",
    });
    await db.insertAuditEntry({
      occurredAt: t,
      actorId: null,
      actorLabel: u1.email,
      action: "login_failed",
      objectType: "login",
      objectLabel: "fehlversuch-eins",
    });
    await db.insertAuditEntry({
      occurredAt: t,
      actorId: null,
      actorLabel: "fremd@example.test",
      action: "login_failed",
      objectType: "login",
      objectLabel: "fehlversuch-fremd",
    });
    // Eintrag, dessen Objekt das Konto von u1 ist, aber von u2 ausgeführt: gehört nicht zu u1
    await db.insertAuditEntry({
      occurredAt: t,
      actorId: u2.id,
      actorLabel: u2.email,
      objectType: "user",
      objectId: u1.id,
      objectLabel: "konto-eins-geaendert",
    });
    const seite = await page({ benutzerId: u1.id });
    expect(labels(seite).sort()).toEqual(["fehlversuch-eins", "von-eins"]);
  });

  it("REQ-012: [5] Zeitraum: Beginn des Anfangstags und Ende des Endtags in deutscher Zeit sind eingeschlossen", async () => {
    const rows: [string, string][] = [
      ["2026-01-14T22:59:59Z", "davor"], // 14.01. 23:59:59
      ["2026-01-14T23:00:00Z", "anfang"], // 15.01. 00:00:00
      ["2026-01-15T12:00:00Z", "mitte"],
      ["2026-01-15T22:59:59Z", "ende"], // 15.01. 23:59:59
      ["2026-01-15T23:00:00Z", "danach"], // 16.01. 00:00:00
    ];
    for (const [t, label] of rows) {
      await db.insertAuditEntry({ occurredAt: at(t), objectLabel: label });
    }
    const seite = await page({ von: "2026-01-15", bis: "2026-01-15" });
    expect(labels(seite)).toEqual(["ende", "mitte", "anfang"]);
  });

  it("REQ-012: [5] Tagesgrenzen in der Sommerzeit (UTC+2) und am Zeitwechsel", async () => {
    const rows: [string, string][] = [
      ["2026-06-30T21:59:59Z", "davor"], // 30.06. 23:59:59
      ["2026-06-30T22:00:00Z", "anfang"], // 01.07. 00:00:00
      ["2026-07-01T21:59:59Z", "ende"], // 01.07. 23:59:59
      ["2026-07-01T22:00:00Z", "danach"],
      ["2026-03-28T23:00:00Z", "wechsel-anfang"], // 29.03. 00:00:00 (MEZ)
      ["2026-03-29T21:59:59Z", "wechsel-ende"], // 29.03. 23:59:59 (MESZ)
      ["2026-03-29T22:00:00Z", "wechsel-danach"],
    ];
    for (const [t, label] of rows)
      await db.insertAuditEntry({ occurredAt: at(t), objectLabel: label });
    expect(labels(await page({ von: "2026-07-01", bis: "2026-07-01" }))).toEqual([
      "ende",
      "anfang",
    ]);
    expect(labels(await page({ von: "2026-03-29", bis: "2026-03-29" }))).toEqual([
      "wechsel-ende",
      "wechsel-anfang",
    ]);
  });

  it("REQ-012: [6] nur Von oder nur Bis lässt die andere Seite offen", async () => {
    for (const [t, label] of [
      ["2026-01-10T12:00:00Z", "a"],
      ["2026-01-15T12:00:00Z", "b"],
      ["2026-01-20T12:00:00Z", "c"],
    ] as const) {
      await db.insertAuditEntry({ occurredAt: at(t), objectLabel: label });
    }
    expect(labels(await page({ von: "2026-01-15" }))).toEqual(["c", "b"]);
    expect(labels(await page({ bis: "2026-01-15" }))).toEqual(["b", "a"]);
  });

  it("REQ-012: [7], REQ-102: [10] Filter Objekttyp login und user zeigen genau deren Einträge", async () => {
    const t = at("2026-03-10T10:00:00Z");
    await db.insertAuditEntry({
      occurredAt: t,
      objectType: "login",
      action: "logout",
      objectLabel: "l",
    });
    await db.insertAuditEntry({ occurredAt: t, objectType: "user", objectLabel: "u1" });
    await db.insertAuditEntry({ occurredAt: t, objectType: "user", objectLabel: "u2" });
    await db.insertAuditEntry({ occurredAt: t, objectType: "beispiel", objectLabel: "b" });
    expect(labels(await page({ objektTyp: "login" }))).toEqual(["l"]);
    expect(labels(await page({ objektTyp: "user" })).sort()).toEqual(["u1", "u2"]);
  });

  it("REQ-012: [18] Konto-Filter zeigt Änderungen am Konto, unabhängig vom Handelnden; Handelnden-Filter bleibt unverändert", async () => {
    const admin = await db.insertUser();
    const u1 = await db.insertUser();
    const u2 = await db.insertUser();
    const t = at("2026-03-10T10:00:00Z");
    const e = (actorId: number, objectType: string, objectId: number, label: string) =>
      db.insertAuditEntry({ occurredAt: t, actorId, objectType, objectId, objectLabel: label });
    await e(admin.id, "user", u1.id, "konto1-durch-admin");
    await e(u2.id, "user", u1.id, "konto1-durch-u2");
    await e(admin.id, "user", u2.id, "konto2");
    await e(u1.id, "user", u2.id, "u1-handelt-an-konto2");
    await e(admin.id, "beispiel", u1.id, "anderer-typ-gleiche-id");
    expect(labels(await page({ kontoId: u1.id })).sort()).toEqual([
      "konto1-durch-admin",
      "konto1-durch-u2",
    ]);
    expect(labels(await page({ kontoId: u2.id, benutzerId: u1.id }))).toEqual([
      "u1-handelt-an-konto2",
    ]);
    expect(labels(await page({ benutzerId: u1.id }))).toEqual(["u1-handelt-an-konto2"]);
  });

  it("REQ-012: [18] nicht existierendes Konto: Fehlermeldung, keine Einträge", async () => {
    const actor = await adminActor();
    const result = await listAuditEntries(actor, { ...KEIN_FILTER, kontoId: 999999 }, null);
    expect(result).toEqual({ ok: false, fehler: ["Der gewählte Benutzer existiert nicht."] });
  });

  it("REQ-012: [8] mehrere Filter: nur Einträge, die alle erfüllen", async () => {
    const u1 = await db.insertUser();
    const u2 = await db.insertUser();
    const rows = [
      [u1.id, "user", "2026-01-15T12:00:00Z", "passt"],
      [u1.id, "login", "2026-01-15T12:00:00Z", "falscher-typ"],
      [u2.id, "user", "2026-01-15T12:00:00Z", "falscher-benutzer"],
      [u1.id, "user", "2026-01-20T12:00:00Z", "falsche-zeit"],
    ] as const;
    for (const [actorId, objectType, t, label] of rows) {
      await db.insertAuditEntry({ occurredAt: at(t), actorId, objectType, objectLabel: label });
    }
    const seite = await page({
      benutzerId: u1.id,
      objektTyp: "user",
      von: "2026-01-10",
      bis: "2026-01-16",
    });
    expect(labels(seite)).toEqual(["passt"]);
  });
});

describe("Gesamtprotokoll: Seiten", () => {
  async function insertMany(n: number, actorId: number, start = "2026-02-01T00:00:00Z") {
    const base = at(start).getTime();
    const ids: string[] = [];
    for (let i = 0; i < n; i++) {
      ids.push(
        await db.insertAuditEntry({
          occurredAt: new Date(base + i * 1000),
          actorId,
          objectLabel: `eintrag-${String(i).padStart(3, "0")}`,
        }),
      );
    }
    return ids;
  }

  it("REQ-012: [9] 120 Einträge: Seiten zu 50, 50 und 20, die Filter bleiben beim Blättern", async () => {
    const user = await db.insertUser();
    const other = await db.insertUser();
    await insertMany(120, user.id);
    await insertMany(30, other.id, "2026-02-02T00:00:00Z"); // Rauschen eines anderen Benutzers
    const filter = { benutzerId: user.id };
    const p1 = await page(filter);
    expect(p1.eintraege).toHaveLength(50);
    expect(p1.weiter).toBe(p1.eintraege[49]?.id);
    const p2 = await page(filter, p1.weiter);
    expect(p2.eintraege).toHaveLength(50);
    const p3 = await page(filter, p2.weiter);
    expect(p3.eintraege).toHaveLength(20);
    expect(p3.weiter).toBeNull();
    const all = [...p1.eintraege, ...p2.eintraege, ...p3.eintraege].map((e) => e.objekt);
    expect(new Set(all).size).toBe(120);
    expect(all[0]).toBe("eintrag-119");
    expect(all[119]).toBe("eintrag-000");
  });

  it("REQ-012: [9] genau 50 Einträge: eine Seite ohne weitere", async () => {
    const user = await db.insertUser();
    await insertMany(50, user.id);
    const p1 = await page({ benutzerId: user.id });
    expect(p1.eintraege).toHaveLength(50);
    expect(p1.weiter).toBeNull();
  });

  it("REQ-012: [10] keine Treffer: leere Seite ohne weitere", async () => {
    await db.insertAuditEntry({ occurredAt: at("2026-03-10T10:00:00Z"), objectType: "user" });
    const seite = await page({ objektTyp: "login" });
    expect(seite).toEqual({ eintraege: [], weiter: null });
  });

  it("REQ-012: [14] unbekannte Marke, nicht numerische Marke und Marke auf dem letzten Eintrag liefern die erste Seite", async () => {
    const user = await db.insertUser();
    const ids = await insertMany(3, user.id);
    const first = await page({ benutzerId: user.id });
    expect(first.eintraege).toHaveLength(3);
    const oldest = ids[0] as string;
    for (const nach of ["999999999", parseCursor("abc"), oldest]) {
      const seite = await page({ benutzerId: user.id }, nach);
      expect(labels(seite), `Marke ${String(nach)}`).toEqual(labels(first));
    }
    expect(parseCursor("abc")).toBeNull();
  });

  it("REQ-012: [15] neue Einträge zwischen Seite 1 und 2: keine Doppelten, keine Lücke", async () => {
    const user = await db.insertUser();
    const originals = await insertMany(120, user.id);
    const p1 = await page({ benutzerId: user.id });
    // Neue Einträge: neuer als alle, gleich dem Zeitpunkt des letzten Eintrags von Seite 1 und dazwischen
    const boundary = p1.eintraege[49]?.zeitpunkt as Date;
    for (let i = 0; i < 5; i++) {
      await db.insertAuditEntry({
        occurredAt: new Date(Date.now() + i),
        actorId: user.id,
        objectLabel: `neu-${i}`,
      });
    }
    for (let i = 0; i < 5; i++) {
      await db.insertAuditEntry({
        occurredAt: boundary,
        actorId: user.id,
        objectLabel: `gleich-${i}`,
      });
    }
    const p2 = await page({ benutzerId: user.id }, p1.weiter);
    const p3 = await page({ benutzerId: user.id }, p2.weiter);
    const seen = [...p1.eintraege, ...p2.eintraege, ...p3.eintraege].map((e) => e.id);
    expect(new Set(seen).size).toBe(seen.length);
    for (const id of originals) expect(seen).toContain(id);
  });
});

describe("Gesamtprotokoll: ungültige Filter und Zugriff", () => {
  const parse = (params: Record<string, string>) => parseProtokollFilter(params, ["login", "user"]);

  it("REQ-012: [11] Anfangsdatum nach Enddatum: Fehlermeldung, kein Filter", () => {
    const result = parse({ von: "02.02.2026", bis: "01.02.2026" });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.fehler).toEqual(["Das Anfangsdatum liegt nach dem Enddatum."]);
  });

  it("REQ-012: [12] ungültige Daten: Fehlermeldung, kein Filter", () => {
    for (const von of ["31.02.2026", "2026-01-01", "1.1.2026", "abc"]) {
      const result = parse({ von });
      expect(result.ok, von).toBe(false);
      if (!result.ok) {
        expect(result.fehler).toEqual([
          "Das Datum im Feld „Von“ ist ungültig. Bitte ein gültiges Datum im Format TT.MM.JJJJ angeben.",
        ]);
      }
    }
    const bis = parse({ bis: "00.01.2026" });
    expect(bis.ok).toBe(false);
  });

  it("REQ-012: [13] unbekannter Objekttyp: Fehlermeldung", () => {
    const result = parse({ typ: "unbekannt" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.fehler).toEqual(["Unbekannter Objekttyp."]);
  });

  it("REQ-012: [13] nicht existierender Benutzer: listAuditEntries liefert die Meldung und keine Einträge", async () => {
    await db.insertAuditEntry({ occurredAt: at("2026-03-10T10:00:00Z") });
    const actor = await adminActor();
    const result = await listAuditEntries(actor, { ...KEIN_FILTER, benutzerId: 999999 }, null);
    expect(result).toEqual({ ok: false, fehler: ["Der gewählte Benutzer existiert nicht."] });
    const bad = parse({ benutzer: "abc" });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.fehler).toEqual(["Der gewählte Benutzer existiert nicht."]);
  });

  it.each([
    ["bearbeiter", false],
    ["lesen", false],
    ["admin", true],
  ] as [Role, boolean][])(
    "REQ-012: [16] Akteur %s (Passwortwechsel ausstehend: %s) wird mit ForbiddenError abgelehnt",
    async (role, pending) => {
      await db.insertAuditEntry({ occurredAt: at("2026-03-10T10:00:00Z") });
      const row = await db.insertUser({ role, mustChangePassword: pending });
      await expect(listAuditEntries(db.asActor(row), KEIN_FILTER, null)).rejects.toBeInstanceOf(
        ForbiddenError,
      );
    },
  );
});
