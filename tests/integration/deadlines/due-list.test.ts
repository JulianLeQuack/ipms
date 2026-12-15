import { describe, expect, it } from "vitest";
import { createCase } from "../../../src/lib/cases/cases";
import {
  completeDeadline,
  countReminders,
  createDeadline,
  listCaseDeadlines,
  listDueDeadlines,
} from "../../../src/lib/deadlines/deadlines";
import { setupTestDb } from "../../support/db";

const db = setupTestDb();
const T0 = new Date("2026-03-10T08:00:00.000Z");
const HEUTE = new Date("2026-06-15T10:00:00.000Z"); // 15.06.2026 in Berlin

async function setup() {
  const actor = db.asActor(await db.insertUser({ role: "bearbeiter" }));
  const mk = async (title: string, country: string) => {
    const c = await createCase(actor, { type: "patent", title, country }, T0);
    if (!c.ok) throw new Error("setup");
    return c.id;
  };
  return { actor, de: await mk("Alpha Verfahren", "DE"), at: await mk("Beta Gerät", "AT") };
}
const add = async (
  actor: Parameters<typeof createDeadline>[0],
  caseId: number,
  kind: string,
  dueDate: string,
) => {
  const r = await createDeadline(actor, caseId, { kind, dueDate }, T0);
  if (!r.ok) throw new Error("setup");
  return r.id;
};

describe("Fälligkeitsliste", () => {
  it("REQ-042: [1, 3, 6] überfällige und die nächsten 90 Tage, aufsteigend; erledigte fehlen; heute ist nicht überfällig", async () => {
    const { actor, de, at } = await setup();
    await add(actor, de, "response", "2026-09-13"); // heute + 90: drin
    await add(actor, de, "response", "2026-09-14"); // heute + 91: draußen
    await add(actor, at, "payment", "2026-06-15"); // heute
    await add(actor, de, "other", "2026-01-02"); // überfällig
    const erledigt = await add(actor, de, "other", "2026-06-01");
    await completeDeadline(actor, erledigt, T0);
    const liste = await listDueDeadlines(actor, {}, HEUTE);
    expect(liste.map((d) => [d.dueDate, d.overdue])).toEqual([
      ["2026-01-02", true],
      ["2026-06-15", false],
      ["2026-09-13", false],
    ]);
    expect(liste[1]).toMatchObject({
      internalNumber: "2026-0002",
      title: "Beta Gerät",
      country: "AT",
    });
    const aktenListe = await listCaseDeadlines(actor, de, HEUTE);
    expect(aktenListe.map((d) => [d.dueDate, d.overdue])).toEqual([
      ["2026-01-02", true],
      ["2026-06-01", false], // erledigt, nie überfällig
      ["2026-09-13", false],
      ["2026-09-14", false],
    ]);
  });

  it("REQ-042: [2, 5] Filter nach Art, Land und Akte; unbekannte Werte werden ignoriert", async () => {
    const { actor, de, at } = await setup();
    await add(actor, de, "response", "2026-06-20");
    await add(actor, at, "payment", "2026-06-21");
    const f = async (raw: Record<string, unknown>) =>
      (await listDueDeadlines(actor, raw, HEUTE)).map((d) => d.kind);
    expect(await f({ kind: "payment" })).toEqual(["payment"]);
    expect(await f({ country: "de" })).toEqual(["response"]);
    expect(await f({ case: "beta" })).toEqual(["payment"]);
    expect(await f({ case: "2026-0001" })).toEqual(["response"]);
    expect(await f({ case: "100%" })).toEqual([]);
    expect(await f({ kind: "x", country: "??" })).toEqual(["response", "payment"]);
  });

  it("REQ-042: Rolle Lesen darf die Liste sehen", async () => {
    const leser = db.asActor(await db.insertUser({ role: "lesen" }));
    expect(await listDueDeadlines(leser, {}, HEUTE)).toEqual([]);
  });
});

describe("Erinnerungen", () => {
  it("REQ-043: [1, 2] zählt überfällige und in 14 Tagen fällige offene Fristen; ohne Fristen null", async () => {
    const { actor, de } = await setup();
    expect(await countReminders(actor, HEUTE)).toEqual({ overdue: 0, soon: 0 });
    await add(actor, de, "response", "2026-06-14"); // überfällig
    await add(actor, de, "response", "2026-06-15"); // heute
    await add(actor, de, "response", "2026-06-29"); // + 14
    await add(actor, de, "response", "2026-06-30"); // + 15
    const erledigt = await add(actor, de, "other", "2026-06-16");
    await completeDeadline(actor, erledigt, T0);
    expect(await countReminders(actor, HEUTE)).toEqual({ overdue: 1, soon: 2 });
  });
});
