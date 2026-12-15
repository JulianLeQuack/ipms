import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { isPlausibleDueDate } from "../../../src/lib/deadlines/validation";

const HEUTE = "2026-12-15";
const iso = (d: Date) => d.toISOString().slice(0, 10);

describe("Plausibles Fälligkeitsdatum", () => {
  it("REQ-040: [12] Grenzen: ab 01.01.1900 bis genau 10 Jahre nach heute", () => {
    expect(isPlausibleDueDate("1900-01-01", HEUTE)).toBe(true);
    expect(isPlausibleDueDate("1899-12-31", HEUTE)).toBe(false);
    expect(isPlausibleDueDate("2036-12-15", HEUTE)).toBe(true);
    expect(isPlausibleDueDate("2036-12-16", HEUTE)).toBe(false);
    expect(isPlausibleDueDate("2062-03-01", HEUTE)).toBe(false);
    expect(isPlausibleDueDate("0026-03-01", HEUTE)).toBe(false);
    // Schalttag: 10 Jahre nach dem 29.02.2028 ist der 28.02.2038 noch plausibel, der 01.03. nicht
    expect(isPlausibleDueDate("2038-02-28", "2028-02-29")).toBe(true);
    expect(isPlausibleDueDate("2038-03-01", "2028-02-29")).toBe(false);
  });

  it("REQ-040: [12] eigenschaftsbasiert: plausibel genau im Fenster [1900-01-01, heute + 10 Jahre]", () => {
    const tag = fc.date({
      min: new Date("0001-01-01"),
      max: new Date("9999-12-31"),
      noInvalidDate: true,
    });
    const heute = fc.date({
      min: new Date("1950-01-01"),
      max: new Date("2200-12-31"),
      noInvalidDate: true,
    });
    fc.assert(
      fc.property(tag, heute, (d, h) => {
        const grenze = new Date(h);
        grenze.setUTCFullYear(h.getUTCFullYear() + 10);
        // 29.02. + 10 Jahre rollt in JS auf den 01.03.; die Grenze ist dann der 28.02.
        if (grenze.getUTCMonth() !== h.getUTCMonth()) grenze.setUTCDate(0);
        const erwartet = iso(d) >= "1900-01-01" && iso(d) <= iso(grenze);
        expect(isPlausibleDueDate(iso(d), iso(h))).toBe(erwartet);
      }),
    );
  });
});
