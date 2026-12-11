import { describe, expect, it } from "vitest";
import {
  AuditWriteError,
  actorFromUser,
  recordAudit,
  recordChange,
} from "../../../src/lib/audit/record";
import { listAuditEntries } from "../../../src/lib/audit/read";
import { withTransaction } from "../../../src/lib/db/pool";
import { captureConsole, errorText } from "../../support/console";
import { setupTestDb } from "../../support/db";
import { MELDUNG_NICHT_PROTOKOLLIERT, setupBeispiel } from "../../support/audit-beispiel";

const db = setupTestDb();
const bsp = setupBeispiel(db);

const T0 = new Date("2026-03-10T09:00:00.000Z");
const T1 = new Date("2026-03-10T09:05:00.000Z");
const T2 = new Date("2026-03-10T09:10:00.000Z");
const KEIN_FILTER = { benutzerId: null, objektTyp: null, von: null, bis: null };

async function actor(email?: string) {
  const row = await db.insertUser({ role: "bearbeiter", email });
  return db.asActor(row);
}

async function angelegt(a: Awaited<ReturnType<typeof actor>>) {
  const result = await bsp.anlegen(a, { name: "Alpha", menge: 5, notiz: "erste Notiz" }, T0);
  if (!result.ok) throw new Error("Anlegen erwartet");
  return result.id;
}

describe("Fachdaten protokollieren (Beispielobjekt)", () => {
  it("REQ-010: [1, 3] Anlegen erzeugt genau einen Eintrag mit allen Feldern als neue Werte", async () => {
    const a = await actor();
    const id = await angelegt(a);
    const entries = await db.auditEntries();
    expect(entries).toHaveLength(1);
    const e = entries[0];
    expect(e).toMatchObject({
      action: "created",
      actor_id: a.id,
      actor_label: a.email,
      object_type: "beispiel",
      object_id: id,
      object_label: "Alpha",
      parent_type: null,
      parent_id: null,
    });
    expect(e?.occurred_at.getTime()).toBe(T0.getTime());
    expect(e?.changes).toEqual([
      { feld: "Name", neu: "Alpha" },
      { feld: "Menge", neu: "5" },
      { feld: "Notiz", neu: "erste Notiz" },
    ]);
  });

  it("REQ-010: [1, 4] Ändern von zwei von drei Feldern speichert genau diese mit altem und neuem Wert", async () => {
    const a = await actor();
    const id = await angelegt(a);
    const result = await bsp.aendern(a, id, { menge: 6, notiz: "zweite Notiz" }, T1);
    expect(result).toMatchObject({ ok: true });
    const entries = await db.auditEntries();
    expect(entries).toHaveLength(2);
    const e = entries[1];
    expect(e).toMatchObject({ action: "updated", actor_id: a.id, object_id: id });
    expect(e?.occurred_at.getTime()).toBe(T1.getTime());
    expect(e?.changes).toEqual([
      { feld: "Menge", alt: "5", neu: "6" },
      { feld: "Notiz", alt: "erste Notiz", neu: "zweite Notiz" },
    ]);
  });

  it("REQ-010: [4] ein Feld, das leer wird, wird mit neuem Wert null gespeichert", async () => {
    const a = await actor();
    const id = await angelegt(a);
    await bsp.aendern(a, id, { menge: null }, T1);
    const e = (await db.auditEntries())[1];
    expect(e?.changes).toEqual([{ feld: "Menge", alt: "5", neu: null }]);
  });

  it("REQ-010: [1, 5] Löschen erzeugt einen Eintrag mit allen Feldern vor dem Löschen als alte Werte", async () => {
    const a = await actor();
    const id = await angelegt(a);
    await bsp.aendern(a, id, { menge: 7 }, T1);
    const result = await bsp.loeschen(a, id, T2);
    expect(result).toMatchObject({ ok: true });
    expect(await bsp.get(id)).toBeUndefined();
    const entries = await db.auditEntries();
    expect(entries).toHaveLength(3);
    const e = entries[2];
    expect(e).toMatchObject({ action: "deleted", actor_id: a.id, object_id: id });
    expect(e?.occurred_at.getTime()).toBe(T2.getTime());
    expect(e?.changes).toEqual([
      { feld: "Name", alt: "Alpha" },
      { feld: "Menge", alt: "7" },
      { feld: "Notiz", alt: "erste Notiz" },
    ]);
  });

  it("REQ-010: [2] scheitert das Speichern des Eintrags, wird die Änderung zurückgewiesen und nichts geändert", async () => {
    const a = await actor();
    const id = await angelegt(a);
    const entriesBefore = await db.auditEntries();
    await db.failAuditInserts();
    try {
      const changed = await bsp.aendern(a, id, { menge: 99 }, T1);
      expect(changed).toEqual({ ok: false, fehler: MELDUNG_NICHT_PROTOKOLLIERT });
      const created = await bsp.anlegen(a, { name: "Beta" }, T1);
      expect(created).toEqual({ ok: false, fehler: MELDUNG_NICHT_PROTOKOLLIERT });
      const deleted = await bsp.loeschen(a, id, T1);
      expect(deleted).toEqual({ ok: false, fehler: MELDUNG_NICHT_PROTOKOLLIERT });
    } finally {
      await db.restoreAuditInserts();
    }
    expect(await bsp.get(id)).toMatchObject({ name: "Alpha", menge: 5, notiz: "erste Notiz" });
    expect(await bsp.count()).toBe(1);
    expect(await db.auditEntries()).toEqual(entriesBefore);
  });

  it("REQ-010: [2] das Fehlschlagen löst AuditWriteError aus, nicht einen rohen Datenbankfehler", async () => {
    const a = await actor();
    await db.failAuditInserts();
    try {
      await expect(
        withTransaction(
          (client) =>
            recordAudit(
              client,
              {
                actor: actorFromUser(a),
                action: "updated",
                objectType: "beispiel",
                objectId: 1,
                objectLabel: "x",
                changes: [{ feld: "Name", alt: "a", neu: "b" }],
              },
              T0,
            ),
          "test",
        ),
      ).rejects.toBeInstanceOf(AuditWriteError);
    } finally {
      await db.restoreAuditInserts();
    }
  });

  it("REQ-010: [6] ein Speichern ohne Wertänderung erzeugt keinen Eintrag", async () => {
    const a = await actor();
    const id = await angelegt(a);
    const same = await bsp.aendern(a, id, { name: "Alpha", menge: 5, notiz: "erste Notiz" }, T1);
    expect(same).toEqual({ ok: true, id, geaendert: false });
    expect(await bsp.aendern(a, id, {}, T1)).toMatchObject({ ok: true, geaendert: false });
    expect(await db.auditEntries()).toHaveLength(1);
  });

  it("REQ-010: [6] recordChange liefert false ohne Änderung und true mit Änderung", async () => {
    const a = await actor();
    const results = await withTransaction(async (client) => {
      const input = {
        actor: actorFromUser(a),
        object: { type: "beispiel", id: 1 },
        objectLabel: "x",
      };
      const same = await recordChange(
        client,
        { ...input, before: { A: "1" }, after: { A: "1" } },
        T0,
      );
      const changed = await recordChange(
        client,
        { ...input, before: { A: "1" }, after: { A: "2" } },
        T0,
      );
      return { same, changed };
    }, "test");
    expect(results).toEqual({ same: false, changed: true });
    expect(await db.auditEntries()).toHaveLength(1);
  });

  it("REQ-010: [7] eine abgelehnte Änderung (CHECK-Verletzung) erzeugt keinen Eintrag", async () => {
    const a = await actor();
    const id = await angelegt(a);
    const result = await bsp.aendern(a, id, { name: "" }, T1);
    expect(result.ok).toBe(false);
    expect(await bsp.aendern(a, id, { name: "x".repeat(101) }, T1)).toMatchObject({ ok: false });
    expect(await bsp.get(id)).toMatchObject({ name: "Alpha" });
    expect(await db.auditEntries()).toHaveLength(1);
    // Nicht vorhandenes Objekt: ebenfalls kein Eintrag
    expect(await bsp.aendern(a, id + 100, { menge: 1 }, T1)).toMatchObject({ ok: false });
    expect(await db.auditEntries()).toHaveLength(1);
  });

  it("REQ-010: [7] scheitert die Transaktion nach dem Eintrag, wird der Eintrag mit zurückgerollt", async () => {
    const a = await actor();
    await expect(
      withTransaction(async (client) => {
        await client.query("INSERT INTO beispiel (name) VALUES ('Rollback')");
        await recordChange(
          client,
          {
            actor: actorFromUser(a),
            object: { type: "beispiel", id: 1 },
            objectLabel: "Rollback",
            before: null,
            after: { Name: "Rollback" },
          },
          T0,
        );
        throw new Error("Abbruch nach dem Eintrag");
      }, "test"),
    ).rejects.toThrow("Abbruch nach dem Eintrag");
    expect(await db.auditEntries()).toHaveLength(0);
    expect(await bsp.count()).toBe(0);
  });

  it("REQ-010: [8] zwei gleichzeitige Änderungen desselben Objekts: zwei Einträge, der alte Wert des zweiten ist der neue des ersten", async () => {
    const a = await actor();
    const b = await actor();
    const id = await angelegt(a);
    const [r1, r2] = await Promise.all([
      bsp.aendern(a, id, { menge: 10 }, T1),
      bsp.aendern(b, id, { menge: 20 }, T2),
    ]);
    expect(r1.ok && r2.ok).toBe(true);
    const updates = (await db.auditEntries()).filter((e) => e.action === "updated");
    expect(updates).toHaveLength(2);
    const [first, second] = updates;
    expect(first?.changes[0]?.alt).toBe("5");
    expect(second?.changes[0]?.alt).toBe(first?.changes[0]?.neu);
    expect((await bsp.get(id))?.menge).toBe(Number(second?.changes[0]?.neu));
  });

  it.each(["Passwort", "Startpasswort", "Sitzungs-Token", "Session-ID"])(
    'REQ-010: [9] der Feldname "%s" wird abgelehnt, die Transaktion zurückgerollt',
    async (feld) => {
      const a = await actor();
      const secret = "GEHEIMER-WERT-4711";
      await expect(
        withTransaction(async (client) => {
          await client.query("INSERT INTO beispiel (name) VALUES ('Zeile')");
          await recordChange(
            client,
            {
              actor: actorFromUser(a),
              object: { type: "beispiel", id: 1 },
              objectLabel: "Zeile",
              before: null,
              after: { Name: "Zeile", [feld]: secret },
            },
            T0,
          );
        }, "test"),
      ).rejects.toThrow();
      expect(await db.auditEntries()).toHaveLength(0);
      expect(await bsp.count()).toBe(0);
    },
  );

  it("REQ-010: [9] die Fehlermeldung zu einem verbotenen Feldnamen nennt den Feldnamen, aber keinen Wert", async () => {
    const a = await actor();
    const secret = "GEHEIMER-WERT-4711";
    const { error, output } = await captureConsole(() =>
      withTransaction(
        (client) =>
          recordAudit(
            client,
            {
              actor: actorFromUser(a),
              action: "updated",
              objectType: "beispiel",
              objectId: 1,
              objectLabel: "x",
              changes: [{ feld: "Passwort", alt: secret, neu: secret }],
            },
            T0,
          ),
        "test",
      ),
    );
    expect(error).toBeInstanceOf(Error);
    expect(errorText(error)).toContain("Passwort");
    expect(errorText(error)).not.toContain(secret);
    expect(output).not.toContain(secret);
  });

  it('REQ-010: [9] "Sitzungstermin" und "Prüfsumme" sind erlaubte Feldnamen', async () => {
    const a = await actor();
    await withTransaction(
      (client) =>
        recordChange(
          client,
          {
            actor: actorFromUser(a),
            object: { type: "beispiel", id: 1 },
            objectLabel: "x",
            before: null,
            after: { Sitzungstermin: "01.04.2026", Prüfsumme: "abc123" },
          },
          T0,
        ),
      "test",
    );
    expect((await db.auditEntries())[0]?.changes).toEqual([
      { feld: "Sitzungstermin", neu: "01.04.2026" },
      { feld: "Prüfsumme", neu: "abc123" },
    ]);
  });

  it("REQ-010: [9] AuditWriteError trägt keine abgelehnten Werte (kein cause, kein detail, nicht in Meldung und Konsole)", async () => {
    const secret = "GEHEIMER-WERT-4711";
    const longLabel = "E".repeat(255); // verletzt CHECK actor_label, pg nennt die Zeile im detail
    const { error, output } = await captureConsole(() =>
      withTransaction(
        (client) =>
          recordAudit(
            client,
            {
              actor: { id: null, label: longLabel },
              action: "created",
              objectType: "beispiel",
              objectId: 1,
              objectLabel: "x",
              changes: [{ feld: "Name", neu: secret }],
            },
            T0,
          ),
        "test",
      ),
    );
    expect(error).toBeInstanceOf(AuditWriteError);
    const e = error as AuditWriteError & { code?: string; action?: string; objectType?: string };
    expect(e.cause).toBeUndefined();
    expect(e.code).toBe("23514");
    expect(e.action).toBe("created");
    expect(e.objectType).toBe("beispiel");
    const props = Object.getOwnPropertyNames(e)
      .map((name) => String((e as unknown as Record<string, unknown>)[name]))
      .join("\n");
    for (const text of [errorText(e), props, output, JSON.stringify(e)]) {
      expect(text).not.toContain(secret);
      expect(text).not.toContain("EEEEEEEEEE");
      expect(text).not.toContain("Failing row");
    }
  });

  it("REQ-011: [3] Zeitpunkt und Benutzer stammen aus now und Akteur, nicht aus Fachwerten namens Zeitpunkt/Benutzer", async () => {
    const a = await actor();
    await withTransaction(
      (client) =>
        recordChange(
          client,
          {
            actor: actorFromUser(a),
            object: { type: "beispiel", id: 1 },
            objectLabel: "x",
            before: null,
            after: { Zeitpunkt: "01.01.1999", Benutzer: "fremd@example.test" },
          },
          T0,
        ),
      "test",
    );
    const e = (await db.auditEntries())[0];
    expect(e?.occurred_at.getTime()).toBe(T0.getTime());
    expect(e?.actor_id).toBe(a.id);
    expect(e?.actor_label).toBe(a.email);
    expect(e?.changes).toEqual([
      { feld: "Zeitpunkt", neu: "01.01.1999" },
      { feld: "Benutzer", neu: "fremd@example.test" },
    ]);
  });

  it("REQ-011: [4] nach dem Löschen des Objekts bleiben alle Einträge und sind im Gesamtprotokoll sichtbar", async () => {
    const a = await actor();
    const admin = db.asActor(await db.insertUser({ role: "admin" }));
    const id = await angelegt(a);
    await bsp.aendern(a, id, { menge: 6 }, T1);
    await bsp.loeschen(a, id, T2);
    const before = await db.auditEntries();
    expect(before).toHaveLength(3);
    const result = await listAuditEntries(admin, KEIN_FILTER, null);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.seite.eintraege.map((e) => e.aktion)).toEqual(["deleted", "updated", "created"]);
    expect(result.seite.eintraege.every((e) => e.objekt === "Alpha")).toBe(true);
    expect(await db.auditEntries()).toEqual(before);
  });

  it("REQ-010: Programmierfehler: before und after null, Objekttyp mit Großbuchstaben, Parent bei user", async () => {
    const a = await actor();
    const base = { actor: actorFromUser(a), objectId: 1, objectLabel: "x", changes: [] };
    await expect(
      withTransaction(
        (client) =>
          recordChange(
            client,
            {
              actor: actorFromUser(a),
              object: { type: "beispiel", id: 1 },
              objectLabel: "x",
              before: null,
              after: null,
            },
            T0,
          ),
        "test",
      ),
    ).rejects.toThrow();
    for (const eintrag of [
      { ...base, action: "created" as const, objectType: "Akte" },
      {
        ...base,
        action: "created" as const,
        objectType: "user",
        parent: { type: "beispiel", id: 1 },
      },
    ]) {
      const error = await withTransaction(
        (client) => recordAudit(client, eintrag, T0),
        "test",
      ).then(
        () => undefined,
        (e: unknown) => e,
      );
      expect(error, JSON.stringify(eintrag)).toBeInstanceOf(Error);
      expect(error).not.toBeInstanceOf(AuditWriteError);
    }
    expect(await db.auditEntries()).toHaveLength(0);
  });
});
