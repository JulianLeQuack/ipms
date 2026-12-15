import { describe, expect, it } from "vitest";
import {
  addCaseParty,
  listCaseParties,
  listCasesOfParty,
  removeCaseParty,
} from "../../../src/lib/cases/case-parties";
import { changeCaseStatus, createCase } from "../../../src/lib/cases/cases";
import { createParty, deleteParty } from "../../../src/lib/parties/parties";
import { setupTestDb, type Role } from "../../support/db";

const db = setupTestDb();
const T0 = new Date("2026-03-10T08:00:00.000Z");
const T1 = new Date("2026-03-11T09:00:00.000Z");
const NICHT_PROTOKOLLIERT =
  "Die Änderung wurde nicht gespeichert, weil sie nicht protokolliert werden konnte. Bitte versuchen Sie es später erneut.";

async function actorWith(role: Role) {
  return db.asActor(await db.insertUser({ role }));
}
async function setup() {
  const actor = await actorWith("bearbeiter");
  const c = await createCase(actor, { type: "patent", title: "Verfahren X", country: "DE" }, T0);
  const p = await createParty(
    actor,
    { name: "Muster GmbH", kind: "organisation", country: "DE" },
    T0,
  );
  if (!c.ok || !p.ok) throw new Error("setup");
  return { actor, caseId: c.id, partyId: p.id };
}
async function expectForbidden(promise: Promise<unknown>) {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect((error as Error | undefined)?.constructor.name).toBe("ForbiddenError");
}

describe("Beteiligte an Akten", () => {
  it("REQ-032: [1, 2] Verknüpfung mit Rolle wird gespeichert; dieselbe Kombination wird abgelehnt, eine andere Rolle nicht", async () => {
    const { actor, caseId, partyId } = await setup();
    expect(await addCaseParty(actor, caseId, partyId, "applicant", T1)).toEqual({ ok: true });
    expect(await addCaseParty(actor, caseId, partyId, "applicant", T1)).toEqual({
      ok: false,
      fehler: "Dieser Beteiligte ist in dieser Akte bereits mit dieser Rolle verknüpft.",
    });
    expect(await addCaseParty(actor, caseId, partyId, "client", T1)).toEqual({ ok: true });
    expect((await listCaseParties(actor, caseId)).map((l) => [l.partyName, l.role])).toEqual([
      ["Muster GmbH", "applicant"],
      ["Muster GmbH", "client"],
    ]);
  });

  it("REQ-032: [3] ohne Anmelder wird der Status angemeldet verweigert, mit Anmelder gesetzt", async () => {
    const { actor, caseId, partyId } = await setup();
    await addCaseParty(actor, caseId, partyId, "inventor", T1);
    expect(
      await changeCaseStatus(actor, caseId, { status: "filed", statusDate: "" }, T1),
    ).toMatchObject({
      ok: false,
      fehler: "Ohne Anmelder kann die Akte nicht auf „angemeldet“ gesetzt werden.",
    });
    await addCaseParty(actor, caseId, partyId, "applicant", T1);
    expect(await changeCaseStatus(actor, caseId, { status: "filed", statusDate: "" }, T1)).toEqual({
      ok: true,
      id: caseId,
    });
  });

  it("REQ-032: [4] Entfernen löscht die Verknüpfung; eine fehlende Verknüpfung wird gemeldet", async () => {
    const { actor, caseId, partyId } = await setup();
    await addCaseParty(actor, caseId, partyId, "agent", T1);
    const [link] = await listCaseParties(actor, caseId);
    expect(await removeCaseParty(actor, link?.id, T1)).toEqual({ ok: true });
    expect(await listCaseParties(actor, caseId)).toEqual([]);
    for (const id of [link?.id, 0, -1, "x", null]) {
      expect(await removeCaseParty(actor, id, T1)).toEqual({
        ok: false,
        fehler: "Verknüpfung nicht gefunden.",
      });
    }
  });

  it("REQ-032: [5] unbekannte Akte, unbekannter Beteiligter oder unbekannte Rolle werden abgelehnt", async () => {
    const { actor, caseId, partyId } = await setup();
    expect((await addCaseParty(actor, 999, partyId, "agent", T1)).ok).toBe(false);
    expect((await addCaseParty(actor, caseId, 999, "agent", T1)).ok).toBe(false);
    expect((await addCaseParty(actor, caseId, "1", "agent", T1)).ok).toBe(false);
    for (const role of ["", "chef", undefined, "toString"]) {
      expect((await addCaseParty(actor, caseId, partyId, role, T1)).ok).toBe(false);
    }
    expect(await listCaseParties(actor, caseId)).toEqual([]);
  });

  it("REQ-032: [6] Lesen darf nicht hinzufügen oder entfernen, aber lesen", async () => {
    const { actor, caseId, partyId } = await setup();
    await addCaseParty(actor, caseId, partyId, "agent", T1);
    const lesen = await actorWith("lesen");
    const [link] = await listCaseParties(lesen, caseId);
    await expectForbidden(addCaseParty(lesen, caseId, partyId, "client", T1));
    await expectForbidden(removeCaseParty(lesen, link?.id, T1));
    expect(await listCaseParties(lesen, caseId)).toHaveLength(1);
  });

  it("REQ-032: [7] Hinzufügen und Entfernen stehen in der Historie der Akte; ohne Protokoll wird nichts gespeichert", async () => {
    const { actor, caseId, partyId } = await setup();
    const vorher = (await db.auditEntries()).length;
    await addCaseParty(actor, caseId, partyId, "agent", T1);
    const [link] = await listCaseParties(actor, caseId);
    await removeCaseParty(actor, link?.id, T1);
    const neu = (await db.auditEntries()).slice(vorher);
    expect(neu.map((e) => [e.action, e.object_type, e.object_id, e.changes])).toEqual([
      ["updated", "case", caseId, [{ feld: "Beteiligter (Vertreter)", neu: "Muster GmbH" }]],
      ["updated", "case", caseId, [{ feld: "Beteiligter (Vertreter)", alt: "Muster GmbH" }]],
    ]);
    expect(
      neu.every((e) => e.actor_id === actor.id && e.occurred_at.getTime() === T1.getTime()),
    ).toBe(true);

    await db.failAuditInserts();
    try {
      expect(await addCaseParty(actor, caseId, partyId, "client", T1)).toEqual({
        ok: false,
        fehler: NICHT_PROTOKOLLIERT,
      });
    } finally {
      await db.restoreAuditInserts();
    }
    expect(await listCaseParties(actor, caseId)).toEqual([]);
  });
});

describe("Löschschutz und Aktenliste je Beteiligtem", () => {
  it("REQ-023: [1] ein verknüpfter Beteiligter lässt sich nicht löschen, die Akten werden genannt; nach dem Entfernen geht es", async () => {
    const { actor, caseId, partyId } = await setup();
    await addCaseParty(actor, caseId, partyId, "agent", T1);
    await addCaseParty(actor, caseId, partyId, "client", T1);
    const r = await deleteParty(actor, partyId, T1);
    expect(r).toEqual({
      ok: false,
      fehler:
        "Der Beteiligte ist mit Akten verknüpft und kann nicht gelöscht werden. Akten: 2026-0001",
    });
    const rows = await db.pool.query("SELECT 1 FROM parties WHERE id = $1", [partyId]);
    expect(rows.rowCount).toBe(1);
    for (const l of await listCaseParties(actor, caseId)) await removeCaseParty(actor, l.id, T1);
    expect(await deleteParty(actor, partyId, T1)).toEqual({ ok: true, id: partyId });
  });

  it("REQ-023: [3] gleichzeitiges Verknüpfen und Löschen: entweder verknüpft oder gelöscht, nie beides", async () => {
    for (let i = 0; i < 5; i++) {
      const { actor, caseId, partyId } = await setup();
      const [add, del] = await Promise.all([
        addCaseParty(actor, caseId, partyId, "agent", T1),
        deleteParty(actor, partyId, T1),
      ]);
      expect(add.ok !== del.ok).toBe(true);
      const parties = await db.pool.query("SELECT 1 FROM parties WHERE id = $1", [partyId]);
      const links = await db.pool.query("SELECT 1 FROM case_parties WHERE party_id = $1", [
        partyId,
      ]);
      expect(parties.rowCount === 1 || links.rowCount === 0).toBe(true);
    }
  });

  it("REQ-023: [2] alle Akten eines Beteiligten werden mit Rolle gelistet", async () => {
    const { actor, caseId, partyId } = await setup();
    const zweite = await createCase(actor, { type: "design", title: "Zweite", country: "AT" }, T0);
    if (!zweite.ok) throw new Error("setup");
    await addCaseParty(actor, caseId, partyId, "applicant", T1);
    await addCaseParty(actor, zweite.id, partyId, "client", T1);
    const lesen = await actorWith("lesen");
    expect(await listCasesOfParty(lesen, partyId)).toEqual([
      { caseId: zweite.id, internalNumber: "2026-0002", title: "Zweite", role: "client" },
      { caseId, internalNumber: "2026-0001", title: "Verfahren X", role: "applicant" },
    ]);
    expect(await listCasesOfParty(lesen, 999)).toEqual([]);
  });
});
