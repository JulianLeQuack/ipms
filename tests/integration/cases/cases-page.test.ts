import { describe, expect, it } from "vitest";
import { searchCasesPage } from "../../../src/lib/cases/cases";
import { searchPartiesPage } from "../../../src/lib/parties/parties";
import { setupTestDb } from "../../support/db";

const db = setupTestDb();

async function seed(n: number) {
  await db.pool.query(
    `INSERT INTO cases (internal_number, type, title, country, status, status_date)
     SELECT '2026-' || lpad(g::text, 6, '0'), 'patent', 'Akte ' || lpad(g::text, 6, '0'), 'DE',
            'in_preparation', current_date
     FROM generate_series(1, $1::int) g`,
    [n],
  );
}
const leser = async () => db.asActor(await db.insertUser({ role: "lesen" }));

describe("REQ-134: Akten seitenweise", () => {
  it("REQ-134: liefert 50 je Seite mit Gesamtzahl, sortiert, Rest auf der letzten Seite", async () => {
    await seed(120);
    const actor = await leser();
    const s1 = await searchCasesPage(actor, {});
    expect(s1.zeilen).toHaveLength(50);
    expect(s1.gesamt).toBe(120);
    expect(s1.seitenzahl).toBe(3);
    expect(s1.zeilen[0]?.internalNumber).toBe("2026-000120"); // Standard: neueste zuerst
    const s3 = await searchCasesPage(actor, {}, { seite: "3" });
    expect(s3.zeilen).toHaveLength(20);
    const auf = await searchCasesPage(actor, {}, { sortierung: "titel", richtung: "asc" });
    expect(auf.zeilen[0]?.title).toBe("Akte 000001");
  });

  it("REQ-134: ungültige Seite oder Sortierung fällt auf Standard zurück", async () => {
    await seed(60);
    const actor = await leser();
    const r = await searchCasesPage(actor, {}, { seite: "99", sortierung: "x; drop table cases" });
    expect(r.seite).toBe(1);
    expect(r.sortierung).toEqual({ schluessel: "nummer", richtung: "desc" });
    expect(r.zeilen).toHaveLength(50);
  });

  it("REQ-134: Filter wirken auf Gesamtzahl und Seiten", async () => {
    await seed(70);
    const actor = await leser();
    const r = await searchCasesPage(actor, { text: "00006" });
    expect(r.gesamt).toBe(11); // 000006 und 000060 bis 000069
    expect(r.zeilen).toHaveLength(11);
  });

  it("REQ-134: Beteiligte seitenweise und sortierbar", async () => {
    await db.pool.query(
      `INSERT INTO parties (name, kind, country)
       SELECT 'Partei ' || lpad(g::text, 3, '0'), 'person', 'DE' FROM generate_series(1, 60) g`,
    );
    const actor = await leser();
    const r = await searchPartiesPage(actor, "", { sortierung: "name", richtung: "desc" });
    expect(r.zeilen).toHaveLength(50);
    expect(r.gesamt).toBe(60);
    expect(r.zeilen[0]?.name).toBe("Partei 060");
  });

  it("REQ-134: Antwort bei 50 000 Akten unter 500 ms (Suche mit Filter, p95 über 20 Läufe)", async () => {
    await seed(50_000);
    const actor = await leser();
    const dauern: number[] = [];
    for (let i = 0; i < 20; i++) {
      const t = performance.now();
      await searchCasesPage(actor, { text: "Akte 0" + (10 + i) }, { seite: "2" });
      dauern.push(performance.now() - t);
    }
    await searchCasesPage(actor, {}, { sortierung: "titel" });
    dauern.sort((a, b) => a - b);
    expect(dauern[Math.floor(dauern.length * 0.95)]).toBeLessThan(500);
  });
});
