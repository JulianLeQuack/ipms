import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseDeadlineInput } from "../../../src/lib/deadlines/validation";

const basis = { kind: "response", dueDate: "2026-05-04", description: "" };

describe("Fristen: Eingabeprüfung", () => {
  it("REQ-040: [1] Art und Datum genügen; Datum als JJJJ-MM-TT oder TT.MM.JJJJ", () => {
    const a = parseDeadlineInput(basis);
    expect(a).toEqual({
      ok: true,
      value: { kind: "response", dueDate: "2026-05-04", description: "", fee: null },
    });
    const b = parseDeadlineInput({ ...basis, dueDate: "04.05.2026", description: "  Text  " });
    expect(b.ok && b.value.dueDate).toBe("2026-05-04");
    expect(b.ok && b.value.description).toBe("Text");
  });

  it("REQ-040: [2] fehlendes oder ungültiges Datum wird am Feld gemeldet", () => {
    for (const dueDate of ["", undefined, "2026-02-30", "31.04.2026", "morgen", "2026-13-01"]) {
      const r = parseDeadlineInput({ ...basis, dueDate });
      expect(r.ok, String(dueDate)).toBe(false);
      expect(!r.ok && Object.keys(r.felder)).toEqual(["dueDate"]);
    }
  });

  it("REQ-040: [3] unbekannte Art und zu lange Beschreibung werden je Feld gemeldet, alle Fehler zugleich", () => {
    const r = parseDeadlineInput({
      kind: "x",
      dueDate: "",
      description: "a".repeat(501),
    });
    expect(!r.ok && Object.keys(r.felder).sort()).toEqual(["description", "dueDate", "kind"]);
    expect(parseDeadlineInput({ ...basis, description: "a".repeat(500) }).ok).toBe(true);
  });

  const fee = {
    kind: "annual_fee",
    dueDate: "2026-05-04",
    feeYear: "3",
    amount: "120,50",
    currency: "eur",
  };

  it("REQ-041: [1] Jahresgebühr mit Jahr, Betrag (Komma oder Punkt) und Währung", () => {
    const r = parseDeadlineInput(fee);
    expect(r).toEqual({
      ok: true,
      value: {
        kind: "annual_fee",
        dueDate: "2026-05-04",
        description: "",
        fee: { year: 3, amount: "120.50", currency: "EUR" },
      },
    });
    const p = parseDeadlineInput({ ...fee, amount: "99.9" });
    expect(p.ok && p.value.fee?.amount).toBe("99.90");
  });

  it("REQ-041: [2] negativer oder ungültiger Betrag wird abgelehnt", () => {
    for (const amount of ["-1", "-0,5", "", "abc", "1,234", "1.234,50", "12345678901", "1e3"]) {
      const r = parseDeadlineInput({ ...fee, amount });
      expect(!r.ok && Object.keys(r.felder), amount).toEqual(["amount"]);
    }
    expect(parseDeadlineInput({ ...fee, amount: "0" }).ok).toBe(true);
  });

  it("REQ-041: [3, 4] ungültige Währung und ungültiges Gebührenjahr werden abgelehnt", () => {
    for (const currency of ["", "EU", "EURO", "XXX1", "ABC"]) {
      const r = parseDeadlineInput({ ...fee, currency });
      expect(!r.ok && Object.keys(r.felder), currency).toEqual(["currency"]);
    }
    for (const feeYear of ["", "0", "100", "1.5", "-2", "x"]) {
      const r = parseDeadlineInput({ ...fee, feeYear });
      expect(!r.ok && Object.keys(r.felder), feeYear).toEqual(["feeYear"]);
    }
  });

  it("REQ-041: Felder der Jahresgebühr werden bei anderen Arten ignoriert", () => {
    const r = parseDeadlineInput({ ...basis, feeYear: "x", amount: "-1", currency: "?" });
    expect(r.ok && r.value.fee).toBeNull();
  });

  it("REQ-041: [2] für jeden gültigen Betrag mit höchstens zwei Nachkommastellen entsteht derselbe Wert in zwei Schreibweisen", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 999_999_999 }),
        fc.integer({ min: 0, max: 99 }),
        (a, b) => {
          const cents = String(b).padStart(2, "0");
          const comma = parseDeadlineInput({ ...fee, amount: `${a},${cents}` });
          const dot = parseDeadlineInput({ ...fee, amount: `${a}.${cents}` });
          expect(comma).toEqual(dot);
          expect(comma.ok && comma.value.fee?.amount).toBe(`${a}.${cents}`);
        },
      ),
    );
  });
});
