import { describe, expect, it } from "vitest";
import { createCase } from "../../../src/lib/cases/cases";
import {
  completeDeadline,
  createDeadline,
  listCaseDeadlines,
} from "../../../src/lib/deadlines/deadlines";
import { setupTestDb, type Role } from "../../support/db";

const db = setupTestDb();
const T0 = new Date("2026-03-10T08:00:00.000Z");
const T1 = new Date("2026-03-11T22:30:00.000Z"); // 23:30 in Berlin, 11.03.
const T2 = new Date("2026-03-11T23:30:00.000Z"); // 00:30 in Berlin, 12.03.

async function actorWith(role: Role) {
  return db.asActor(await db.insertUser({ role }));
}
async function setup() {
  const actor = await actorWith("bearbeiter");
  const c = await createCase(actor, { type: "patent", title: "Verfahren X", country: "DE" }, T0);
  if (!c.ok) throw new Error("setup");
  return { actor, caseId: c.id };
}
async function expectForbidden(promise: Promise<unknown>) {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect((error as Error | undefined)?.constructor.name).toBe("ForbiddenError");
}
const FEE = {
  kind: "annual_fee",
  dueDate: "2027-01-31",
  feeYear: "3",
  amount: "120,50",
  currency: "EUR",
};

describe("Fristen", () => {
  it("REQ-040: [1, 9] Frist wird offen gespeichert; die Liste ist nach Fälligkeit sortiert", async () => {
    const { actor, caseId } = await setup();
    await createDeadline(actor, caseId, { kind: "payment", dueDate: "2026-09-01" }, T0);
    const r = await createDeadline(
      actor,
      caseId,
      { kind: "response", dueDate: "2026-04-01", description: "Bescheid vom 01.03." },
      T0,
    );
    expect(r.ok).toBe(true);
    const list = await listCaseDeadlines(actor, caseId);
    expect(list.map((d) => [d.kind, d.dueDate, d.status, d.description])).toEqual([
      ["response", "2026-04-01", "open", "Bescheid vom 01.03."],
      ["payment", "2026-09-01", "open", ""],
    ]);
  });

  it("REQ-040: [2, 3, 4] ungültige Eingaben und unbekannte Akte speichern nichts", async () => {
    const { actor, caseId } = await setup();
    const r = await createDeadline(actor, caseId, { kind: "response", dueDate: "" }, T0);
    expect(r).toMatchObject({ ok: false, felder: { dueDate: expect.any(String) } });
    expect(
      await createDeadline(actor, 99999, { kind: "other", dueDate: "2026-04-01" }, T0),
    ).toEqual({
      ok: false,
      felder: {},
      allgemein: "Akte nicht gefunden.",
    });
    expect(await listCaseDeadlines(actor, caseId)).toEqual([]);
  });

  it("REQ-040: [5, 6] Erledigen speichert Datum (Berlin) und Benutzer; nochmaliges oder unbekanntes Erledigen wird gemeldet", async () => {
    const { actor, caseId } = await setup();
    const r = await createDeadline(actor, caseId, { kind: "response", dueDate: "2026-04-01" }, T0);
    if (!r.ok) throw new Error("setup");
    expect(await completeDeadline(actor, r.id, T2)).toEqual({ ok: true, id: r.id });
    const [d] = await listCaseDeadlines(actor, caseId);
    expect(d).toMatchObject({ status: "done", doneDate: "2026-03-12", doneBy: actor.email });
    expect(await completeDeadline(actor, r.id, T2)).toEqual({
      ok: false,
      fehler: "Diese Frist ist bereits erledigt.",
    });
    expect(await completeDeadline(actor, 99999, T2)).toEqual({
      ok: false,
      fehler: "Frist nicht gefunden.",
    });
    const r2 = await createDeadline(actor, caseId, { kind: "other", dueDate: "2026-04-02" }, T0);
    if (!r2.ok) throw new Error("setup");
    await completeDeadline(actor, r2.id, T1);
    const list = await listCaseDeadlines(actor, caseId);
    expect(list.find((x) => x.id === r2.id)?.doneDate).toBe("2026-03-11");
  });

  it("REQ-040: [7] Rolle Lesen darf weder anlegen noch erledigen", async () => {
    const { actor, caseId } = await setup();
    const leser = await actorWith("lesen");
    const r = await createDeadline(actor, caseId, { kind: "other", dueDate: "2026-04-02" }, T0);
    if (!r.ok) throw new Error("setup");
    await expectForbidden(
      createDeadline(leser, caseId, { kind: "other", dueDate: "2026-04-02" }, T0),
    );
    await expectForbidden(completeDeadline(leser, r.id, T1));
    expect(await listCaseDeadlines(leser, caseId)).toHaveLength(1);
  });

  it("REQ-040: [8] Anlegen und Erledigen stehen in der Historie der Akte", async () => {
    const { actor, caseId } = await setup();
    const r = await createDeadline(actor, caseId, { kind: "response", dueDate: "2026-04-01" }, T0);
    if (!r.ok) throw new Error("setup");
    await completeDeadline(actor, r.id, T1);
    const rows = (await db.auditEntries()).filter((e) => e.object_type === "deadline");
    expect(rows.map((e) => [e.action, e.object_id, e.parent_type, e.parent_id])).toEqual([
      ["created", r.id, "case", caseId],
      ["updated", r.id, "case", caseId],
    ]);
    expect(rows[0]?.changes).toContainEqual({ feld: "Fälligkeit", neu: "01.04.2026" });
    expect(rows[1]?.changes).toContainEqual({ feld: "Status", alt: "offen", neu: "erledigt" });
  });

  it("REQ-040: [8] ist die Protokollierung nicht möglich, wird die Frist nicht gespeichert", async () => {
    const { actor, caseId } = await setup();
    await db.failAuditInserts();
    const r = await createDeadline(
      actor,
      caseId,
      { kind: "other", dueDate: "2026-04-02" },
      T0,
    ).finally(() => db.restoreAuditInserts());
    expect(r).toMatchObject({
      ok: false,
      allgemein: expect.stringContaining("nicht protokolliert"),
    });
    expect(await listCaseDeadlines(actor, caseId)).toEqual([]);
  });
});

describe("Unplausibles Fälligkeitsdatum", () => {
  it("REQ-040: [12, 13] Datum vor 1900 oder über 10 Jahre voraus braucht eine Bestätigung genau dieses Datums", async () => {
    const { actor, caseId } = await setup();
    const fern = await createDeadline(
      actor,
      caseId,
      { kind: "response", dueDate: "2062-03-01" },
      T0,
    );
    expect(fern).toEqual({
      ok: false,
      felder: {
        dueDate:
          "Das Datum 01.03.2062 liegt mehr als 10 Jahre in der Zukunft. Bitte prüfen; wenn es stimmt, erneut „Frist anlegen“ wählen.",
      },
      rueckfrage: "2062-03-01",
    });
    const alt = await createDeadline(
      actor,
      caseId,
      { kind: "response", dueDate: "0026-03-01" },
      T0,
    );
    expect(alt).toMatchObject({ ok: false, rueckfrage: "0026-03-01" });
    expect(alt.ok === false && alt.felder.dueDate).toContain("liegt vor 1900");
    // Bestätigung eines anderen Datums gilt nicht
    expect(
      (
        await createDeadline(
          actor,
          caseId,
          { kind: "response", dueDate: "2063-01-01", bestaetigt: "2062-03-01" },
          T0,
        )
      ).ok,
    ).toBe(false);
    expect(await listCaseDeadlines(actor, caseId)).toEqual([]);
    const ok = await createDeadline(
      actor,
      caseId,
      { kind: "response", dueDate: "2062-03-01", bestaetigt: "2062-03-01" },
      T0,
    );
    expect(ok.ok).toBe(true);
    expect((await listCaseDeadlines(actor, caseId)).map((d) => d.dueDate)).toEqual(["2062-03-01"]);
  });
});

describe("Jahresgebühren", () => {
  it("REQ-041: [1, 6] Jahresgebühr wird mit Jahr, Betrag und Währung gespeichert", async () => {
    const { actor, caseId } = await setup();
    expect((await createDeadline(actor, caseId, FEE, T0)).ok).toBe(true);
    const [d] = await listCaseDeadlines(actor, caseId);
    expect(d).toMatchObject({ kind: "annual_fee", feeYear: 3, amount: "120.50", currency: "EUR" });
  });

  it("REQ-041: [2, 3, 4] ungültige Angaben werden je Feld abgelehnt", async () => {
    const { actor, caseId } = await setup();
    const r = await createDeadline(
      actor,
      caseId,
      { ...FEE, amount: "-5", currency: "XYZ9", feeYear: "0" },
      T0,
    );
    expect(!r.ok && Object.keys(r.felder).sort()).toEqual(["amount", "currency", "feeYear"]);
    expect(await listCaseDeadlines(actor, caseId)).toEqual([]);
  });

  it("REQ-041: [5] dasselbe Gebührenjahr derselben Akte, auch gleichzeitig, wird nur einmal gespeichert", async () => {
    const { actor, caseId } = await setup();
    const results = await Promise.all([1, 2, 3].map(() => createDeadline(actor, caseId, FEE, T0)));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const abgelehnt = results.find((r) => !r.ok);
    expect(abgelehnt).toMatchObject({
      felder: { feeYear: "Für diese Akte ist dieses Gebührenjahr bereits erfasst." },
    });
    expect(await createDeadline(actor, caseId, { ...FEE, feeYear: "4" }, T0)).toMatchObject({
      ok: true,
    });
    const andere = await createCase(actor, { type: "patent", title: "Y", country: "DE" }, T0);
    if (!andere.ok) throw new Error("setup");
    expect((await createDeadline(actor, andere.id, FEE, T0)).ok).toBe(true);
  });
});
