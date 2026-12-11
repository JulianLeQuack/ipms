import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { diffFields, type AuditRecord } from "../../../src/lib/audit/record";

// Eigenschaft A1 (design.md "Test-Eigenschaften"): diffFields (rein).
const field = fc.constantFrom("A", "B", "C", "D", "E", "Sitzungstermin", "Prüfsumme");
const value = fc.option(fc.constantFrom("x", "y", "z", "", "1"), { nil: null });
const record = fc.dictionary(field, value) as fc.Arbitrary<AuditRecord>;

const norm = (r: AuditRecord, f: string): string | null => r[f] ?? null;

describe("diffFields", () => {
  it("REQ-010: [4] enthält genau die Felder mit verschiedenem Wert, mit altem und neuem Wert", () => {
    fc.assert(
      fc.property(record, record, (before, after) => {
        const changes = diffFields(before, after);
        const expected = new Set(
          [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
            (f) => norm(before, f) !== norm(after, f),
          ),
        );
        expect(new Set(changes.map((c) => c.feld))).toEqual(expected);
        expect(changes).toHaveLength(expected.size); // kein Feld doppelt
        for (const c of changes) {
          expect(c.alt).toBe(norm(before, c.feld));
          expect(c.neu).toBe(norm(after, c.feld));
        }
      }),
    );
  });

  it("REQ-010: [4] before mit den neuen Werten überschrieben ergibt after (fehlende Felder als null)", () => {
    fc.assert(
      fc.property(record, record, (before, after) => {
        const result: Record<string, string | null> = { ...before };
        for (const c of diffFields(before, after)) result[c.feld] = c.neu ?? null;
        for (const f of new Set([...Object.keys(before), ...Object.keys(after)])) {
          expect(result[f] ?? null).toBe(norm(after, f));
        }
      }),
    );
  });

  it("REQ-010: [6] leer genau dann, wenn beide Zustände gleich sind (fehlendes Feld zählt als null)", () => {
    fc.assert(
      fc.property(record, record, (before, after) => {
        const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
        const equal = [...keys].every((f) => norm(before, f) === norm(after, f));
        expect(diffFields(before, after).length === 0).toBe(equal);
      }),
    );
    fc.assert(
      fc.property(record, (r) => {
        expect(diffFields(r, { ...r })).toEqual([]);
      }),
    );
  });

  it("REQ-010: [4] Reihenfolge: zuerst die Felder in der Reihenfolge von after, danach die nur in before vorhandenen", () => {
    fc.assert(
      fc.property(record, record, (before, after) => {
        const order = [...Object.keys(after), ...Object.keys(before).filter((f) => !(f in after))];
        const fields = diffFields(before, after).map((c) => c.feld);
        expect(fields).toEqual(order.filter((f) => fields.includes(f)));
      }),
    );
  });

  it("REQ-010: [4] Beispiele: neues, geändertes und entferntes Feld", () => {
    expect(diffFields({ A: "1", B: "2" }, { A: "1", B: "3", C: "4" })).toEqual([
      { feld: "B", alt: "2", neu: "3" },
      { feld: "C", alt: null, neu: "4" },
    ]);
    expect(diffFields({ A: "1", B: "2" }, { A: "1" })).toEqual([
      { feld: "B", alt: "2", neu: null },
    ]);
    expect(diffFields({ A: "" }, { A: null })).toEqual([{ feld: "A", alt: "", neu: null }]);
  });
});
