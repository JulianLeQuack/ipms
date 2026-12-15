import { describe, expect, it } from "vitest";
import { createCase } from "../../../src/lib/cases/cases";
import {
  cancelDeadline,
  completeDeadline,
  countReminders,
  createDeadline,
  listCaseDeadlines,
  listDueDeadlines,
} from "../../../src/lib/deadlines/deadlines";
import { MELDUNG_FRISTEN as M } from "../../../src/lib/deadlines/messages";
import { setupTestDb, type Role } from "../../support/db";

const db = setupTestDb();
const T0 = new Date("2026-03-10T08:00:00.000Z");
const T2 = new Date("2026-03-11T23:30:00.000Z"); // 00:30 in Berlin, 12.03.

async function actorWith(role: Role) {
  return db.asActor(await db.insertUser({ role }));
}
async function setup() {
  const actor = await actorWith("bearbeiter");
  const c = await createCase(actor, { type: "patent", title: "Verfahren X", country: "DE" }, T0);
  if (!c.ok) throw new Error("setup");
  const f = await createDeadline(actor, c.id, { kind: "response", dueDate: "2026-03-20" }, T0);
  if (!f.ok) throw new Error("setup");
  return { actor, caseId: c.id, fristId: f.id };
}

describe("Fristen stornieren", () => {
  it("REQ-044: [1, 6, 7] Stornieren speichert Datum (Berlin), Benutzer und Grund; die Frist verschwindet aus Liste und Zahlen", async () => {
    const { actor, caseId, fristId } = await setup();
    expect((await listDueDeadlines(actor, {}, T0)).map((d) => d.id)).toEqual([fristId]);
    expect(await countReminders(actor, T0)).toEqual({ overdue: 0, soon: 1 });

    const r = await cancelDeadline(actor, fristId, { grund: "  Falsches Datum erfasst  " }, T2);
    expect(r).toEqual({ ok: true, id: fristId });
    const [d] = await listCaseDeadlines(actor, caseId, T2);
    expect(d).toMatchObject({
      status: "cancelled",
      cancelledDate: "2026-03-12",
      cancelledBy: actor.email,
      cancelReason: "Falsches Datum erfasst",
      overdue: false,
    });
    expect(await listDueDeadlines(actor, {}, T0)).toEqual([]);
    expect(await countReminders(actor, T0)).toEqual({ overdue: 0, soon: 0 });
  });

  it("REQ-044: [2] ohne Grund, nur mit Leerzeichen oder mit über 500 Zeichen wird nichts storniert", async () => {
    const { actor, caseId, fristId } = await setup();
    for (const grund of [undefined, "", "   ", "x".repeat(501)]) {
      const r = await cancelDeadline(actor, fristId, { grund }, T2);
      expect(r).toEqual({
        ok: false,
        felder: { grund: grund === "x".repeat(501) ? M.grundZuLang : M.grundFehlt },
      });
    }
    expect((await cancelDeadline(actor, fristId, { grund: "x".repeat(500) }, T2)).ok).toBe(true);
    expect((await listCaseDeadlines(actor, caseId))[0]?.status).toBe("cancelled");
  });

  it("REQ-044: [3] erledigte, stornierte oder unbekannte Fristen werden mit Hinweis abgelehnt", async () => {
    const { actor, caseId, fristId } = await setup();
    await cancelDeadline(actor, fristId, { grund: "Doppelt" }, T2);
    expect(await cancelDeadline(actor, fristId, { grund: "Nochmal" }, T2)).toEqual({
      ok: false,
      fehler: M.schonStorniert,
    });
    expect(await completeDeadline(actor, fristId, T2)).toEqual({
      ok: false,
      fehler: M.schonStorniert,
    });
    const f = await createDeadline(actor, caseId, { kind: "other", dueDate: "2026-04-02" }, T0);
    if (!f.ok) throw new Error("setup");
    await completeDeadline(actor, f.id, T2);
    expect(await cancelDeadline(actor, f.id, { grund: "Irrtum" }, T2)).toEqual({
      ok: false,
      fehler: M.schonErledigt,
    });
    for (const id of [99999, "1", -1, null]) {
      expect(await cancelDeadline(actor, id, { grund: "Irrtum" }, T2)).toEqual({
        ok: false,
        fehler: M.fristNichtGefunden,
      });
    }
  });

  it("REQ-044: [4] Rolle Lesen darf nicht stornieren", async () => {
    const { caseId, fristId } = await setup();
    const leser = await actorWith("lesen");
    const error = await cancelDeadline(leser, fristId, { grund: "x" }, T2).then(
      () => undefined,
      (e: unknown) => e,
    );
    expect((error as Error | undefined)?.constructor.name).toBe("ForbiddenError");
    expect((await listCaseDeadlines(leser, caseId))[0]?.status).toBe("open");
  });

  it("REQ-044: [5] Stornieren steht mit alt und neu in der Historie der Akte; ohne Protokoll bleibt die Frist offen", async () => {
    const { actor, caseId, fristId } = await setup();
    await db.failAuditInserts();
    const fehler = await cancelDeadline(actor, fristId, { grund: "Irrtum" }, T2).finally(() =>
      db.restoreAuditInserts(),
    );
    expect(fehler).toMatchObject({
      ok: false,
      fehler: expect.stringContaining("nicht protokolliert"),
    });
    expect((await listCaseDeadlines(actor, caseId))[0]?.status).toBe("open");

    await cancelDeadline(actor, fristId, { grund: "Irrtum" }, T2);
    const rows = (await db.auditEntries()).filter(
      (e) => e.object_type === "deadline" && e.action === "updated",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.parent_id).toBe(caseId);
    expect(rows[0]?.changes).toEqual(
      expect.arrayContaining([
        { feld: "Status", alt: "offen", neu: "storniert" },
        { feld: "Storniert am", alt: null, neu: "12.03.2026" },
        { feld: "Storniert von", alt: null, neu: actor.email },
        { feld: "Grund", alt: null, neu: "Irrtum" },
      ]),
    );
  });

  it("REQ-044: [8] REQ-041: [5] eine stornierte Jahresgebühr gibt das Gebührenjahr frei", async () => {
    const { actor, caseId } = await setup();
    const fee = {
      kind: "annual_fee",
      dueDate: "2027-01-31",
      feeYear: "3",
      amount: "100",
      currency: "EUR",
    };
    const a = await createDeadline(actor, caseId, fee, T0);
    if (!a.ok) throw new Error("setup");
    expect((await createDeadline(actor, caseId, fee, T0)).ok).toBe(false);
    await cancelDeadline(actor, a.id, { grund: "Betrag falsch" }, T2);
    const b = await createDeadline(actor, caseId, { ...fee, amount: "120" }, T0);
    expect(b.ok).toBe(true);
    expect((await createDeadline(actor, caseId, fee, T0)).ok).toBe(false);
  });
});
