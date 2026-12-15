import { describe, expect, it } from "vitest";
import {
  changeCaseStatus,
  createCase,
  getCase,
  searchCases,
  updateCase,
} from "../../../src/lib/cases/cases";
import { setupTestDb, type Role } from "../../support/db";

const db = setupTestDb();

const T0 = new Date("2026-03-10T08:00:00.000Z");
const T1 = new Date("2026-03-11T09:00:00.000Z");
const GUELTIG = { type: "patent", title: "Verfahren X", country: "DE" };
const NICHT_GEFUNDEN = "Akte nicht gefunden.";
const NICHT_PROTOKOLLIERT =
  "Die Änderung wurde nicht gespeichert, weil sie nicht protokolliert werden konnte. Bitte versuchen Sie es später erneut.";

async function actorWith(role: Role) {
  return db.asActor(await db.insertUser({ role }));
}
const cases = async () =>
  (await db.pool.query("SELECT * FROM cases ORDER BY id")).rows as Array<Record<string, unknown>>;

async function expectForbidden(promise: Promise<unknown>) {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect((error as Error | undefined)?.constructor.name).toBe("ForbiddenError");
}

async function create(input: Record<string, unknown> = GUELTIG, at = T0) {
  const actor = await actorWith("bearbeiter");
  const r = await createCase(actor, input, at);
  if (!r.ok) throw new Error(r.fehler);
  await addApplicant(r.id);
  return { actor, id: r.id };
}

/** Anmelder per SQL verknüpft (ohne Protokoll), damit Statuswechsel auf angemeldet möglich ist (REQ-032, 3). */
async function addApplicant(caseId: number) {
  const p = await db.pool.query<{ id: number }>(
    "INSERT INTO parties (name, kind, country) VALUES ('Anmelder AG', 'organisation', 'DE') RETURNING id",
  );
  await db.pool.query(
    "INSERT INTO case_parties (case_id, party_id, role) VALUES ($1, $2, 'applicant')",
    [caseId, p.rows[0]?.id],
  );
}

describe("Akten anlegen", () => {
  it("REQ-030: [1] Bearbeiter und Admin legen eine Akte mit eindeutiger Nummer und Status in Vorbereitung an", async () => {
    for (const role of ["bearbeiter", "admin"] as const) {
      const r = await createCase(await actorWith(role), GUELTIG, T0);
      expect(r.ok).toBe(true);
    }
    const rows = await cases();
    expect(rows.map((r) => r.internal_number)).toEqual(["2026-0001", "2026-0002"]);
    expect(rows[0]).toMatchObject({
      type: "patent",
      title: "Verfahren X",
      country: "DE",
      status: "in_preparation",
      official_number: null,
    });
  });

  it("REQ-030: [1] die Zählung beginnt je Jahr bei 1 (Jahreswechsel nach Berliner Zeit)", async () => {
    const actor = await actorWith("bearbeiter");
    await createCase(actor, GUELTIG, new Date("2026-12-31T22:30:00Z")); // 31.12. in Berlin 23:30
    await createCase(actor, GUELTIG, new Date("2026-12-31T23:30:00Z")); // 01.01.2027 in Berlin
    expect((await cases()).map((r) => r.internal_number)).toEqual(["2026-0001", "2027-0001"]);
  });

  it("REQ-030: [1] gleichzeitiges Anlegen vergibt verschiedene Nummern", async () => {
    const actor = await actorWith("bearbeiter");
    const results = await Promise.all(
      Array.from({ length: 8 }, () => createCase(actor, GUELTIG, T0)),
    );
    expect(results.every((r) => r.ok)).toBe(true);
    const numbers = (await cases()).map((r) => r.internal_number);
    expect(new Set(numbers).size).toBe(8);
  });

  it("REQ-030: [2, 3, 5] ungültige Eingaben werden abgelehnt, nichts gespeichert, nichts protokolliert", async () => {
    const actor = await actorWith("bearbeiter");
    for (const bad of [
      { ...GUELTIG, type: "" },
      { ...GUELTIG, title: "" },
      { ...GUELTIG, country: "" },
      { ...GUELTIG, country: "XX" },
      { ...GUELTIG, filingDate: "10.03.2026", publicationDate: "09.03.2026" },
      { ...GUELTIG, filingDate: "31.02.2026" },
    ]) {
      expect((await createCase(actor, bad, T0)).ok).toBe(false);
    }
    expect(await cases()).toHaveLength(0);
    expect(await db.auditEntries()).toHaveLength(0);
  });

  it("REQ-030: [4] ein vergebenes Aktenzeichen im selben Land wird abgelehnt, in einem anderen Land nicht", async () => {
    const { actor } = await create({ ...GUELTIG, officialNumber: "10 2026" });
    const doppelt = await createCase(actor, { ...GUELTIG, officialNumber: "10 2026" }, T0);
    expect(doppelt).toEqual({
      ok: false,
      fehler: "Dieses amtliche Aktenzeichen ist im gewählten Land bereits vergeben.",
      felder: {
        officialNumber: "Dieses amtliche Aktenzeichen ist im gewählten Land bereits vergeben.",
      },
    });
    expect(
      (await createCase(actor, { ...GUELTIG, country: "AT", officialNumber: "10 2026" }, T0)).ok,
    ).toBe(true);
    expect((await createCase(actor, { ...GUELTIG, officialNumber: "" }, T0)).ok).toBe(true);
    expect((await createCase(actor, { ...GUELTIG, officialNumber: "" }, T0)).ok).toBe(true);
    expect(await cases()).toHaveLength(4);
    expect(await db.auditEntries()).toHaveLength(4);
  });

  it("REQ-035: [1, 3, 4, 5] Akte beim Europäischen Patentamt: gespeichert, protokolliert, filterbar, Aktenzeichen je Amt eindeutig", async () => {
    const { actor, id } = await create({
      ...GUELTIG,
      country: "EP",
      officialNumber: "EP 1 234 567",
    });
    expect((await getCase(actor, id))?.country).toBe("EP");
    const eintrag = (await db.auditEntries()).find((e) => e.action === "created");
    expect(JSON.stringify(eintrag)).toContain("Europäisches Patentamt (EP)");
    const doppelt = await createCase(
      actor,
      { ...GUELTIG, country: "EP", officialNumber: "EP 1 234 567" },
      T0,
    );
    expect(doppelt.ok).toBe(false);
    expect(
      (await createCase(actor, { ...GUELTIG, country: "WO", officialNumber: "EP 1 234 567" }, T0))
        .ok,
    ).toBe(true);
    const treffer = await searchCases(actor, { country: "EP" });
    expect(treffer.map((c) => c.id)).toEqual([id]);
  });

  it("REQ-030: [8] Lesen darf nicht anlegen, ändern oder den Status ändern", async () => {
    const { id } = await create();
    const lesen = await actorWith("lesen");
    await expectForbidden(createCase(lesen, GUELTIG, T1));
    await expectForbidden(updateCase(lesen, id, { ...GUELTIG, title: "Neu" }, T1));
    await expectForbidden(changeCaseStatus(lesen, id, { status: "filed", statusDate: "" }, T1));
    expect(await cases()).toMatchObject([{ title: "Verfahren X", status: "in_preparation" }]);
  });
});

describe("Akten ändern", () => {
  it("REQ-030: [6] Änderung übernimmt die neuen Werte, der Status bleibt", async () => {
    const { actor, id } = await create();
    await changeCaseStatus(actor, id, { status: "filed", statusDate: "05.03.2026" }, T1);
    const r = await updateCase(
      actor,
      id,
      {
        type: "design",
        title: "Neu",
        country: "AT",
        officialNumber: "A 1",
        filingDate: "01.03.2026",
        publicationDate: "02.03.2026",
        grantDate: "03.03.2026",
      },
      T1,
    );
    expect(r).toEqual({ ok: true, id });
    expect(await cases()).toMatchObject([
      { type: "design", title: "Neu", country: "AT", official_number: "A 1", status: "filed" },
    ]);
    expect(await getCase(actor, id)).toMatchObject({
      filingDate: "2026-03-01",
      publicationDate: "2026-03-02",
      grantDate: "2026-03-03",
      statusDate: "2026-03-05",
    });
  });

  it("REQ-030: [3, 4, 5] ungültige oder doppelte Änderung lässt die Akte unverändert", async () => {
    const { actor } = await create({ ...GUELTIG, officialNumber: "X 1" });
    const zweite = await createCase(actor, { ...GUELTIG, officialNumber: "X 2" }, T0);
    if (!zweite.ok) throw new Error("setup");
    expect((await updateCase(actor, zweite.id, { ...GUELTIG, officialNumber: "X 1" }, T1)).ok).toBe(
      false,
    );
    expect((await updateCase(actor, zweite.id, { ...GUELTIG, title: "" }, T1)).ok).toBe(false);
    // das eigene Aktenzeichen zu behalten ist erlaubt
    expect(
      (await updateCase(actor, zweite.id, { ...GUELTIG, officialNumber: "X 2", title: "Neu" }, T1))
        .ok,
    ).toBe(true);
    expect((await cases()).map((r) => [r.title, r.official_number])).toEqual([
      ["Verfahren X", "X 1"],
      ["Neu", "X 2"],
    ]);
  });

  it("REQ-030: [7] nicht existierende oder ungültige Akte wird mit Hinweis abgelehnt", async () => {
    const actor = await actorWith("bearbeiter");
    for (const id of [999, 0, -1, 1.5, "1", null, 2_147_483_648]) {
      expect(await updateCase(actor, id, GUELTIG, T1)).toEqual({
        ok: false,
        fehler: NICHT_GEFUNDEN,
      });
      expect(await changeCaseStatus(actor, id, { status: "filed", statusDate: "" }, T1)).toEqual({
        ok: false,
        fehler: NICHT_GEFUNDEN,
      });
    }
    expect(await getCase(actor, 999)).toBeNull();
  });
});

describe("Status", () => {
  it("REQ-031: [1] Statuswechsel speichert Status und Datum; ohne Datum gilt heute (Berlin)", async () => {
    const { actor, id } = await create();
    expect(await getCase(actor, id)).toMatchObject({
      status: "in_preparation",
      statusDate: "2026-03-10",
    });
    expect(
      await changeCaseStatus(actor, id, { status: "filed", statusDate: "01.03.2026" }, T1),
    ).toEqual({ ok: true, id });
    expect(await getCase(actor, id)).toMatchObject({ status: "filed", statusDate: "2026-03-01" });
    await changeCaseStatus(actor, id, { status: "granted", statusDate: " " }, T1);
    expect(await getCase(actor, id)).toMatchObject({ status: "granted", statusDate: "2026-03-11" });
  });

  it("REQ-031: [2] eine erloschene Akte kann nicht auf angemeldet gesetzt werden", async () => {
    const { actor, id } = await create();
    await changeCaseStatus(actor, id, { status: "lapsed", statusDate: "" }, T1);
    expect(
      await changeCaseStatus(actor, id, { status: "filed", statusDate: "" }, T1),
    ).toMatchObject({
      ok: false,
      fehler: "Eine erloschene Akte kann nicht wieder auf „angemeldet“ gesetzt werden.",
    });
    expect(await getCase(actor, id)).toMatchObject({ status: "lapsed" });
    expect((await db.auditEntries()).filter((e) => e.action === "updated")).toHaveLength(1);
  });

  it("REQ-031: [3] unbekannter Status und ungültiges Datum werden abgelehnt", async () => {
    const { actor, id } = await create();
    for (const status of ["", "geschlossen", undefined, "toString"]) {
      expect((await changeCaseStatus(actor, id, { status, statusDate: "" }, T1)).ok).toBe(false);
    }
    for (const statusDate of ["2026-03-01", "31.02.2026", "x"]) {
      expect((await changeCaseStatus(actor, id, { status: "filed", statusDate }, T1)).ok).toBe(
        false,
      );
    }
    expect(await getCase(actor, id)).toMatchObject({ status: "in_preparation" });
  });
});

describe("Status: Zukunft und Feldfehler", () => {
  it("REQ-031: [6] ein Statusdatum in der Zukunft wird abgelehnt, heute ist erlaubt", async () => {
    const { actor, id } = await create();
    expect(
      await changeCaseStatus(actor, id, { status: "granted", statusDate: "12.03.2026" }, T1),
    ).toEqual({
      ok: false,
      fehler: "Das Statusdatum darf nicht in der Zukunft liegen.",
      felder: { statusDate: "Das Statusdatum darf nicht in der Zukunft liegen." },
    });
    expect(await getCase(actor, id)).toMatchObject({ status: "in_preparation" });
    const heute = await changeCaseStatus(
      actor,
      id,
      { status: "granted", statusDate: "11.03.2026" },
      T1,
    );
    expect(heute).toEqual({ ok: true, id });
  });

  it("REQ-031: [7] jede Ablehnung nennt das betroffene Feld", async () => {
    const actor = await actorWith("bearbeiter");
    const angelegt = await createCase(actor, GUELTIG, T0);
    if (!angelegt.ok) throw new Error(angelegt.fehler);
    const id = angelegt.id; // ohne Anmelder
    const r1 = await changeCaseStatus(actor, id, { status: "filed", statusDate: "" }, T1);
    expect(r1).toMatchObject({
      ok: false,
      felder: { status: expect.stringContaining("Anmelder") },
    });
    const r2 = await changeCaseStatus(actor, id, { status: "x", statusDate: "" }, T1);
    expect(r2).toMatchObject({ ok: false, felder: { status: expect.any(String) } });
    const r3 = await changeCaseStatus(
      actor,
      id,
      { status: "granted", statusDate: "31.02.2026" },
      T1,
    );
    expect(r3).toMatchObject({ ok: false, felder: { statusDate: expect.any(String) } });
  });
});

describe("Protokoll der Akten", () => {
  it("REQ-030: [9] REQ-031: [4] Anlegen, Ändern und Statuswechsel schreiben Einträge mit alt und neu", async () => {
    const { actor, id } = await create();
    await updateCase(actor, id, { ...GUELTIG, title: "Neu", officialNumber: "A 1" }, T1);
    await changeCaseStatus(actor, id, { status: "filed", statusDate: "11.03.2026" }, T1);
    const entries = await db.auditEntries();
    expect(entries.map((e) => [e.action, e.object_type, e.object_id, e.object_label])).toEqual([
      ["created", "case", id, "2026-0001 Verfahren X"],
      ["updated", "case", id, "2026-0001 Neu"],
      ["updated", "case", id, "2026-0001 Neu"],
    ]);
    expect(entries.every((e) => e.actor_id === actor.id)).toBe(true);
    expect(entries[0]?.occurred_at).toEqual(T0);
    expect(entries[0]?.changes).toEqual(
      expect.arrayContaining([
        { feld: "Typ", neu: "Patent" },
        { feld: "Land", neu: "Deutschland (DE)" },
        { feld: "Status", neu: "in Vorbereitung" },
        { feld: "Statusdatum", neu: "10.03.2026" },
      ]),
    );
    expect(entries[1]?.changes).toEqual([
      { feld: "Titel", alt: "Verfahren X", neu: "Neu" },
      { feld: "Amtliches Aktenzeichen", alt: null, neu: "A 1" },
    ]);
    expect(entries[2]?.changes).toEqual([
      { feld: "Status", alt: "in Vorbereitung", neu: "angemeldet" },
      { feld: "Statusdatum", alt: "10.03.2026", neu: "11.03.2026" },
    ]);
  });

  it("REQ-030: [10] REQ-031: [4] kann der Eintrag nicht gespeichert werden, wird nichts gespeichert", async () => {
    const { actor, id } = await create();
    const vorher = await db.auditEntries();
    await db.failAuditInserts();
    try {
      const fehler = { ok: false, fehler: NICHT_PROTOKOLLIERT };
      expect(await createCase(actor, GUELTIG, T1)).toEqual(fehler);
      expect(await updateCase(actor, id, { ...GUELTIG, title: "Neu" }, T1)).toEqual(fehler);
      expect(await changeCaseStatus(actor, id, { status: "filed", statusDate: "" }, T1)).toEqual(
        fehler,
      );
    } finally {
      await db.restoreAuditInserts();
    }
    expect(await cases()).toMatchObject([{ title: "Verfahren X", status: "in_preparation" }]);
    expect(await db.auditEntries()).toEqual(vorher);
  });
});

describe("Akten suchen", () => {
  async function seed() {
    const actor = await actorWith("bearbeiter");
    const make = (i: Record<string, unknown>) => createCase(actor, { ...GUELTIG, ...i }, T0);
    await make({ title: "Alpha Verfahren", officialNumber: "DE 10 2026" });
    await make({ title: "Beta 100%", type: "trademark", country: "AT" });
    await make({ title: "Gamma_Teil", type: "design", country: "AT", officialNumber: "AB-77" });
    await changeCaseStatus(actor, 3, { status: "granted", statusDate: "" }, T1);
    return actor;
  }
  const titles = async (actor: Awaited<ReturnType<typeof seed>>, f: Record<string, unknown>) =>
    (await searchCases(actor, f)).map((c) => c.title);

  it("REQ-034: [1] Suche in Titel, interner Nummer und Aktenzeichen ohne Beachtung der Schreibweise; neueste zuerst", async () => {
    const lesen = await seed().then(() => actorWith("lesen"));
    expect(await titles(lesen, { text: "" })).toEqual([
      "Gamma_Teil",
      "Beta 100%",
      "Alpha Verfahren",
    ]);
    expect(await titles(lesen, { text: "ALPHA" })).toEqual(["Alpha Verfahren"]);
    expect(await titles(lesen, { text: "2026-0002" })).toEqual(["Beta 100%"]);
    expect(await titles(lesen, { text: "de 10" })).toEqual(["Alpha Verfahren"]);
    expect(await titles(lesen, { text: "ab-77" })).toEqual(["Gamma_Teil"]);
  });

  it("REQ-034: [2] ohne Treffer ist die Liste leer", async () => {
    const actor = await seed();
    expect(await titles(actor, { text: "gibt-es-nicht" })).toEqual([]);
  });

  it("REQ-034: [3, 5] Filter nach Typ, Land und Status wirken zusammen; unbekannte Werte werden ignoriert", async () => {
    const actor = await seed();
    expect(await titles(actor, { country: "AT" })).toEqual(["Gamma_Teil", "Beta 100%"]);
    expect(await titles(actor, { country: "AT", type: "design" })).toEqual(["Gamma_Teil"]);
    expect(await titles(actor, { status: "granted" })).toEqual(["Gamma_Teil"]);
    expect(await titles(actor, { status: "granted", type: "patent" })).toEqual([]);
    expect(await titles(actor, { text: "beta", country: "AT" })).toEqual(["Beta 100%"]);
    expect(await titles(actor, { type: "nope", country: "zz", status: "?" })).toHaveLength(3);
  });

  it("REQ-034: [4] %, _ und \\ im Suchbegriff gelten als gewöhnlicher Text", async () => {
    const actor = await seed();
    expect(await titles(actor, { text: "%" })).toEqual(["Beta 100%"]);
    expect(await titles(actor, { text: "_" })).toEqual(["Gamma_Teil"]);
    expect(await titles(actor, { text: "\\" })).toEqual([]);
  });
});
