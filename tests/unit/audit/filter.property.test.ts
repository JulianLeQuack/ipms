import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseGermanDate } from "../../../src/lib/audit/filter";

// Eigenschaft A4: parseGermanDate (rein).
const pad = (n: number, width: number) => String(n).padStart(width, "0");

/** Referenz: Rundreise über Date (setUTCFullYear, damit Jahre unter 100 nicht auf 1900+ fallen). */
function isRealDate(year: number, month: number, day: number): boolean {
  if (year < 1 || year > 9999) return false;
  const probe = new Date(0);
  probe.setUTCFullYear(year, month - 1, day);
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

describe("parseGermanDate", () => {
  it("REQ-012: [5, 6] jedes gültige Datum TT.MM.JJJJ wird zu JJJJ-MM-TT", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 9999 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1, max: 31 }),
        (year, month, day) => {
          fc.pre(isRealDate(year, month, day));
          expect(parseGermanDate(`${pad(day, 2)}.${pad(month, 2)}.${pad(year, 4)}`)).toBe(
            `${pad(year, 4)}-${pad(month, 2)}-${pad(day, 2)}`,
          );
        },
      ),
      { numRuns: 500 },
    );
  });

  it("REQ-012: [12] jede Zahlenkombination in der Form TT.MM.JJJJ, die kein Kalendertag ist, liefert null", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 99 }),
        fc.integer({ min: 0, max: 99 }),
        fc.integer({ min: 0, max: 9999 }),
        (day, month, year) => {
          fc.pre(!isRealDate(year, month, day));
          expect(parseGermanDate(`${pad(day, 2)}.${pad(month, 2)}.${pad(year, 4)}`)).toBeNull();
        },
      ),
      { numRuns: 500 },
    );
  });

  it("REQ-012: [12] jeder String, der nicht genau die Form TT.MM.JJJJ hat, liefert null", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 20 }), (s) => {
        fc.pre(!/^\d{2}\.\d{2}\.\d{4}$/.test(s.trim()));
        expect(parseGermanDate(s)).toBeNull();
      }),
      { numRuns: 500 },
    );
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 28 }),
        fc.integer({ min: 1, max: 12 }),
        fc.integer({ min: 1000, max: 9999 }),
        fc.constantFrom("-", "/", ",", " ", ""),
        (day, month, year, sep) => {
          expect(parseGermanDate(`${pad(day, 2)}${sep}${pad(month, 2)}${sep}${year}`)).toBeNull();
        },
      ),
    );
  });

  it("REQ-012: [5] Datum mit Leerraum am Rand wird nach trim akzeptiert", () => {
    fc.assert(
      fc.property(fc.constantFrom("", " ", "  ", "\t"), fc.constantFrom("", " ", "\n"), (a, b) => {
        expect(parseGermanDate(`${a}15.01.2026${b}`)).toBe("2026-01-15");
      }),
    );
  });
});
