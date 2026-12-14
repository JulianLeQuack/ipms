import { describe, expect, it } from "vitest";
import {
  createParty,
  deleteParty,
  getParty,
  searchParties,
  updateParty,
} from "../../../src/lib/parties/parties";
import { setupTestDb, type Role } from "../../support/db";

const db = setupTestDb();

const T0 = new Date("2026-03-10T08:00:00.000Z");
const T1 = new Date("2026-03-10T09:00:00.000Z");
const GUELTIG = { name: "Muster GmbH", kind: "organisation", country: "DE" };
const NICHT_GEFUNDEN = "Beteiligter nicht gefunden.";
const NICHT_PROTOKOLLIERT =
  "Die Änderung wurde nicht gespeichert, weil sie nicht protokolliert werden konnte. Bitte versuchen Sie es später erneut.";

async function actorWith(role: Role) {
  return db.asActor(await db.insertUser({ role }));
}
const parties = async () =>
  (await db.pool.query("SELECT * FROM parties ORDER BY id")).rows as Array<Record<string, unknown>>;

async function expectForbidden(promise: Promise<unknown>) {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect((error as Error | undefined)?.constructor.name).toBe("ForbiddenError");
}

async function create(input: Record<string, unknown> = GUELTIG) {
  const actor = await actorWith("bearbeiter");
  const r = await createParty(actor, input, T0);
  if (!r.ok) throw new Error(r.fehler);
  return { actor, id: r.id };
}

describe("Beteiligte anlegen", () => {
  it("REQ-020: [1] Bearbeiter und Admin legen einen Beteiligten an; er wird gespeichert", async () => {
    for (const role of ["bearbeiter", "admin"] as const) {
      const actor = await actorWith(role);
      const r = await createParty(
        actor,
        { ...GUELTIG, address: "Weg 1", email: "Info@Muster.Test" },
        T0,
      );
      expect(r.ok).toBe(true);
    }
    const rows = await parties();
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      name: "Muster GmbH",
      kind: "organisation",
      address: "Weg 1",
      country: "DE",
      email: "info@muster.test",
    });
  });

  it("REQ-020: [2, 3] ungültige Eingaben werden abgelehnt, nichts gespeichert, nichts protokolliert", async () => {
    const actor = await actorWith("bearbeiter");
    for (const bad of [
      { ...GUELTIG, name: "" },
      { ...GUELTIG, country: "XX" },
      { ...GUELTIG, kind: "x" },
      { ...GUELTIG, email: "kaputt" },
    ]) {
      const r = await createParty(actor, bad, T0);
      expect(r.ok).toBe(false);
    }
    expect(await parties()).toHaveLength(0);
    expect(await db.auditEntries()).toHaveLength(0);
  });

  it("REQ-020: [6] Lesen darf nicht anlegen, ändern oder löschen (ForbiddenError, nichts verändert)", async () => {
    const { id } = await create();
    const lesen = await actorWith("lesen");
    await expectForbidden(createParty(lesen, GUELTIG, T1));
    await expectForbidden(updateParty(lesen, id, { ...GUELTIG, name: "Neu" }, T1));
    await expectForbidden(deleteParty(lesen, id, T1));
    const rows = await parties();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.name).toBe("Muster GmbH");
  });

  it("REQ-020: [6] ein Benutzer mit ausstehendem Passwortwechsel darf nicht schreiben", async () => {
    const row = await db.insertUser({ role: "bearbeiter", mustChangePassword: true });
    await expectForbidden(createParty(db.asActor(row), GUELTIG, T0));
  });
});

describe("Beteiligte ändern", () => {
  it("REQ-020: [4] Änderung übernimmt die neuen Werte", async () => {
    const { actor, id } = await create();
    const r = await updateParty(
      actor,
      id,
      { name: "Neu AG", kind: "organisation", country: "CH", address: "Gasse 2", email: "" },
      T1,
    );
    expect(r).toEqual({ ok: true, id });
    expect(await parties()).toMatchObject([
      { name: "Neu AG", country: "CH", address: "Gasse 2", email: null },
    ]);
  });

  it("REQ-020: [2, 3] ungültige Änderung wird abgelehnt und lässt den Datensatz unverändert", async () => {
    const { actor, id } = await create();
    const r = await updateParty(actor, id, { ...GUELTIG, email: "kaputt" }, T1);
    expect(r.ok).toBe(false);
    expect(await parties()).toMatchObject([{ name: "Muster GmbH" }]);
  });

  it("REQ-020: [5] nicht existierender oder ungültiger Beteiligter wird mit Hinweis abgelehnt", async () => {
    const actor = await actorWith("bearbeiter");
    for (const id of [999, 0, -1, 1.5, "1", null, 2_147_483_648]) {
      expect(await updateParty(actor, id, GUELTIG, T1)).toEqual({
        ok: false,
        fehler: NICHT_GEFUNDEN,
      });
    }
  });
});

describe("Beteiligte löschen", () => {
  it("REQ-022: [1] Löschen ohne Verknüpfung entfernt den Beteiligten", async () => {
    const { actor, id } = await create();
    expect(await deleteParty(actor, id, T1)).toEqual({ ok: true, id });
    expect(await parties()).toHaveLength(0);
  });

  it("REQ-022: [2] Löschen eines nicht vorhandenen Beteiligten meldet das und ändert nichts", async () => {
    const { actor, id } = await create();
    expect(await deleteParty(actor, 999, T1)).toEqual({ ok: false, fehler: NICHT_GEFUNDEN });
    expect(await deleteParty(actor, "x", T1)).toEqual({ ok: false, fehler: NICHT_GEFUNDEN });
    expect(await deleteParty(actor, id, T1)).toMatchObject({ ok: true });
    expect(await deleteParty(actor, id, T1)).toEqual({ ok: false, fehler: NICHT_GEFUNDEN });
    expect((await db.auditEntries()).filter((e) => e.action === "deleted")).toHaveLength(1);
  });
});

describe("Protokoll der Beteiligten", () => {
  it("REQ-020: [7] Anlegen, Ändern, Löschen schreiben Einträge mit Benutzer, Zeit, alt und neu", async () => {
    const { actor, id } = await create({ ...GUELTIG, email: "a@b.test" });
    await updateParty(actor, id, { ...GUELTIG, name: "Neu AG", email: "a@b.test" }, T1);
    await deleteParty(actor, id, T1);
    const entries = await db.auditEntries();
    expect(entries.map((e) => [e.action, e.object_type, e.object_id, e.object_label])).toEqual([
      ["created", "party", id, "Muster GmbH"],
      ["updated", "party", id, "Neu AG"],
      ["deleted", "party", id, "Neu AG"],
    ]);
    expect(entries.every((e) => e.actor_id === actor.id && e.parent_type === null)).toBe(true);
    expect(entries[0]?.occurred_at).toEqual(T0);
    expect(entries[0]?.changes).toEqual(
      expect.arrayContaining([
        { feld: "Name", neu: "Muster GmbH" },
        { feld: "Art", neu: "Organisation" },
        { feld: "Land", neu: "Deutschland (DE)" },
        { feld: "E-Mail", neu: "a@b.test" },
      ]),
    );
    expect(entries[1]?.changes).toEqual([{ feld: "Name", alt: "Muster GmbH", neu: "Neu AG" }]);
    expect(entries[2]?.changes).toEqual(expect.arrayContaining([{ feld: "Name", alt: "Neu AG" }]));
  });

  it("REQ-020: [7] eine Änderung ohne neue Werte schreibt keinen Eintrag", async () => {
    const { actor, id } = await create();
    expect(await updateParty(actor, id, GUELTIG, T1)).toEqual({ ok: true, id });
    expect(await db.auditEntries()).toHaveLength(1);
  });

  it("REQ-020: [8] kann der Eintrag nicht gespeichert werden, wird nichts gespeichert (Anlegen, Ändern, Löschen)", async () => {
    const { actor, id } = await create();
    const vorher = await db.auditEntries();
    await db.failAuditInserts();
    try {
      expect(await createParty(actor, { ...GUELTIG, name: "Zweite" }, T1)).toEqual({
        ok: false,
        fehler: NICHT_PROTOKOLLIERT,
      });
      expect(await updateParty(actor, id, { ...GUELTIG, name: "Neu" }, T1)).toEqual({
        ok: false,
        fehler: NICHT_PROTOKOLLIERT,
      });
      expect(await deleteParty(actor, id, T1)).toEqual({ ok: false, fehler: NICHT_PROTOKOLLIERT });
    } finally {
      await db.restoreAuditInserts();
    }
    expect(await parties()).toMatchObject([{ name: "Muster GmbH" }]);
    expect(await db.auditEntries()).toEqual(vorher);
  });
});

describe("Beteiligte suchen und lesen", () => {
  async function seed() {
    for (const name of ["Zeta Werke", "alpha GmbH", "Alpha & Söhne", "Eva 100%", "Bau_Haus"]) {
      await create({ ...GUELTIG, name });
    }
    return actorWith("lesen");
  }
  const names = (r: { name: string }[]) => r.map((p) => p.name);

  it("REQ-021: [1] Teiltreffer ohne Beachtung der Groß- und Kleinschreibung, nach Name sortiert; alle Rollen", async () => {
    const lesen = await seed();
    expect(names(await searchParties(lesen, "ALPHA"))).toEqual(["Alpha & Söhne", "alpha GmbH"]);
    expect(names(await searchParties(lesen, "werk"))).toEqual(["Zeta Werke"]);
    expect(names(await searchParties(lesen, "  werk "))).toEqual(["Zeta Werke"]);
  });

  it("REQ-021: [2] kein Treffer ergibt eine leere Liste", async () => {
    const lesen = await seed();
    expect(await searchParties(lesen, "gibtesnicht")).toEqual([]);
  });

  it("REQ-021: [3] leerer Suchbegriff liefert alle", async () => {
    const lesen = await seed();
    expect(await searchParties(lesen, "")).toHaveLength(5);
    expect(await searchParties(lesen, undefined)).toHaveLength(5);
  });

  it("REQ-021: [4] %, _ und \\ sind gewöhnlicher Text", async () => {
    const lesen = await seed();
    expect(names(await searchParties(lesen, "%"))).toEqual(["Eva 100%"]);
    expect(names(await searchParties(lesen, "_"))).toEqual(["Bau_Haus"]);
    expect(await searchParties(lesen, "\\")).toEqual([]);
    expect(await searchParties(lesen, "a%z")).toEqual([]);
  });

  it("REQ-021: [1] getParty liefert den Datensatz, sonst null", async () => {
    const { id } = await create({ ...GUELTIG, address: "Weg 1" });
    const lesen = await actorWith("lesen");
    expect(await getParty(lesen, id)).toMatchObject({
      id,
      name: "Muster GmbH",
      kind: "organisation",
      address: "Weg 1",
      country: "DE",
      email: null,
    });
    expect(await getParty(lesen, 999)).toBeNull();
    expect(await getParty(lesen, "x")).toBeNull();
  });
});
