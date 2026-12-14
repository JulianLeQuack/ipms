import { describe, expect, it } from "vitest";
import { createCase } from "../../../src/lib/cases/cases";
import { addToFamily, listFamily, removeFromFamily } from "../../../src/lib/cases/families";
import { setupTestDb, type Role } from "../../support/db";

const db = setupTestDb();
const T0 = new Date("2026-03-10T08:00:00.000Z");
const T1 = new Date("2026-03-11T09:00:00.000Z");
const NICHT_PROTOKOLLIERT =
  "Die Änderung wurde nicht gespeichert, weil sie nicht protokolliert werden konnte. Bitte versuchen Sie es später erneut.";

async function actorWith(role: Role) {
  return db.asActor(await db.insertUser({ role }));
}
/** Legt n Akten an (Nummern 2026-0001 …); ids sind 1 … n. */
async function setup(n = 3) {
  const actor = await actorWith("bearbeiter");
  for (let i = 1; i <= n; i++) {
    await createCase(actor, { type: "patent", title: `Akte ${i}`, country: "DE" }, T0);
  }
  return actor;
}
const nr = (i: number) => `2026-000${i}`;
const members = async (actor: Awaited<ReturnType<typeof setup>>, id: number) =>
  (await listFamily(actor, id)).map((m) => m.internalNumber);
async function expectForbidden(promise: Promise<unknown>) {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect((error as Error | undefined)?.constructor.name).toBe("ForbiddenError");
}

describe("Familien", () => {
  it("REQ-033: [1] Zuordnen legt eine Familie an und zeigt alle Akten in jeder Akte; weitere Akten kommen dazu", async () => {
    const actor = await setup();
    expect(await listFamily(actor, 1)).toEqual([]);
    expect(await addToFamily(actor, 1, nr(2), T1)).toEqual({ ok: true });
    expect(await members(actor, 1)).toEqual([nr(1), nr(2)]);
    expect(await members(actor, 2)).toEqual([nr(1), nr(2)]);
    expect(await addToFamily(actor, 2, ` ${nr(3)} `, T1)).toEqual({ ok: true });
    expect(await members(actor, 3)).toEqual([nr(1), nr(2), nr(3)]);
    expect((await db.pool.query("SELECT 1 FROM families")).rowCount).toBe(1);
  });

  it("REQ-033: [2] eine Akte in einer anderen Familie wird abgelehnt, bis sie dort entfernt wurde", async () => {
    const actor = await setup(4);
    await addToFamily(actor, 1, nr(2), T1);
    await addToFamily(actor, 3, nr(4), T1);
    expect(await addToFamily(actor, 1, nr(3), T1)).toMatchObject({
      ok: false,
      fehler: expect.stringContaining("anderen Familie"),
    });
    expect(await addToFamily(actor, 3, nr(2), T1)).toMatchObject({ ok: false });
    await removeFromFamily(actor, 2, T1);
    await removeFromFamily(actor, 3, T1);
    // Familie 1 hat nur noch eine Akte und ist aufgelöst; Akte 2 ist frei
    expect(await addToFamily(actor, 3, nr(2), T1)).toEqual({ ok: true });
  });

  it("REQ-033: [3] unbekannte Nummer, sich selbst, bereits enthalten und ungültige Akte werden abgelehnt", async () => {
    const actor = await setup();
    await addToFamily(actor, 1, nr(2), T1);
    const fehler = async (c: unknown, n: unknown) => {
      const r = await addToFamily(actor, c, n, T1);
      return r.ok ? null : r.fehler;
    };
    expect(await fehler(1, "9999-0001")).toBe("Es gibt keine Akte mit dieser internen Nummer.");
    expect(await fehler(1, "")).toBe("Es gibt keine Akte mit dieser internen Nummer.");
    expect(await fehler(1, undefined)).toBe("Es gibt keine Akte mit dieser internen Nummer.");
    expect(await fehler(1, nr(1))).toBe(
      "Eine Akte kann nicht ihrer eigenen Familie zugeordnet werden.",
    );
    expect(await fehler(1, nr(2))).toBe("Diese Akte gehört bereits zu dieser Familie.");
    for (const c of [999, 0, -1, "1", null])
      expect(await fehler(c, nr(3))).toBe("Akte nicht gefunden.");
    expect(await members(actor, 3)).toEqual([]);
  });

  it("REQ-033: [4] Entfernen hebt die Zuordnung auf; bei weniger als zwei Akten löst sich die Familie auf", async () => {
    const actor = await setup();
    await addToFamily(actor, 1, nr(2), T1);
    await addToFamily(actor, 1, nr(3), T1);
    expect(await removeFromFamily(actor, 3, T1)).toEqual({ ok: true });
    expect(await members(actor, 1)).toEqual([nr(1), nr(2)]);
    expect(await members(actor, 3)).toEqual([]);
    expect(await removeFromFamily(actor, 2, T1)).toEqual({ ok: true });
    expect(await members(actor, 1)).toEqual([]);
    expect((await db.pool.query("SELECT 1 FROM families")).rowCount).toBe(0);
    expect(await removeFromFamily(actor, 1, T1)).toEqual({
      ok: false,
      fehler: "Die Akte gehört keiner Familie an.",
    });
    expect(await removeFromFamily(actor, 999, T1)).toEqual({
      ok: false,
      fehler: "Akte nicht gefunden.",
    });
  });

  it("REQ-033: [5] Lesen darf nicht zuordnen oder entfernen, aber ansehen", async () => {
    const actor = await setup();
    await addToFamily(actor, 1, nr(2), T1);
    const lesen = await actorWith("lesen");
    await expectForbidden(addToFamily(lesen, 1, nr(3), T1));
    await expectForbidden(removeFromFamily(lesen, 1, T1));
    expect(await members(lesen, 2)).toEqual([nr(1), nr(2)]);
  });

  it("REQ-033: [6] Zuordnen und Entfernen stehen in der Historie jeder betroffenen Akte; ohne Protokoll wird nichts gespeichert", async () => {
    const actor = await setup();
    const vorher = (await db.auditEntries()).length;
    await addToFamily(actor, 1, nr(2), T1);
    await removeFromFamily(actor, 2, T1);
    const neu = (await db.auditEntries()).slice(vorher);
    expect(neu.map((e) => [e.object_id, e.changes])).toEqual([
      [1, [{ feld: "Familie", neu: "Familie 1" }]],
      [2, [{ feld: "Familie", neu: "Familie 1" }]],
      [2, [{ feld: "Familie", alt: "Familie 1" }]],
      [1, [{ feld: "Familie", alt: "Familie 1" }]],
    ]);
    expect(neu.every((e) => e.actor_id === actor.id && e.action === "updated")).toBe(true);

    await db.failAuditInserts();
    try {
      expect(await addToFamily(actor, 1, nr(3), T1)).toEqual({
        ok: false,
        fehler: NICHT_PROTOKOLLIERT,
      });
    } finally {
      await db.restoreAuditInserts();
    }
    expect(await members(actor, 1)).toEqual([]);
    expect((await db.pool.query("SELECT 1 FROM families")).rowCount).toBe(0);
  });

  it("REQ-033: [2] gleichzeitiges Zuordnen derselben Akte zu zwei Familien gelingt höchstens einmal", async () => {
    const actor = await setup(5);
    await addToFamily(actor, 1, nr(2), T1);
    await addToFamily(actor, 3, nr(4), T1);
    const [a, b] = await Promise.all([
      addToFamily(actor, 1, nr(5), T1),
      addToFamily(actor, 3, nr(5), T1),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
  });
});
