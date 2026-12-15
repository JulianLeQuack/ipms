import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { deutschZuIso, isoZuDeutsch } from "../../../src/components/ui/datum";
import { parseCaseInput } from "../../../src/lib/cases/validation";
import { parsePartyInput } from "../../../src/lib/parties/validation";

describe("REQ-131: Datumsumwandlung für den Kalender", () => {
  it("REQ-131: wandelt ISO in TT.MM.JJJJ und zurück", () => {
    expect(isoZuDeutsch("2026-03-05")).toBe("05.03.2026");
    expect(deutschZuIso("05.03.2026")).toBe("2026-03-05");
    expect(deutschZuIso("5.3.2026")).toBe("2026-03-05");
  });

  it("REQ-131: ungültige Kalendertage ergeben keinen Kalenderwert (31.02.)", () => {
    expect(deutschZuIso("31.02.2026")).toBe("");
    expect(deutschZuIso("kein Datum")).toBe("");
    expect(isoZuDeutsch("kein Datum")).toBe("kein Datum");
  });

  it("REQ-131: Umwandlung ist umkehrbar für gültige Tage (Eigenschaft)", () => {
    fc.assert(
      fc.property(
        fc.date({ min: new Date("1900-01-01"), max: new Date("2100-12-31"), noInvalidDate: true }),
        (d) => {
          const iso = d.toISOString().slice(0, 10);
          expect(deutschZuIso(isoZuDeutsch(iso))).toBe(iso);
        },
      ),
    );
  });

  it("REQ-131: Akte lehnt 31.02. mit Feldfehler am Datumsfeld ab", () => {
    const r = parseCaseInput({
      type: "patent",
      title: "X",
      country: "DE",
      filingDate: "31.02.2026",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.felder.filingDate).toBeTruthy();
  });
});

describe("REQ-132: Fehler je Feld", () => {
  it("REQ-132: Akte meldet jeden Fehler am Feld, fehler bleibt der erste", () => {
    const r = parseCaseInput({
      type: "patent",
      title: "",
      country: "XX",
      filingDate: "x",
      grantDate: "y",
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(Object.keys(r.felder).sort()).toEqual(["country", "filingDate", "grantDate", "title"]);
      expect(r.fehler).toBe(r.felder.title);
    }
  });

  it("REQ-132: Beteiligter meldet Name, Land und E-Mail gleichzeitig", () => {
    const r = parsePartyInput({ name: " ", kind: "person", country: "XX", email: "kaputt" });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.felder).sort()).toEqual(["country", "email", "name"]);
  });

  it("REQ-132: gültige Eingaben ergeben keine Feldfehler", () => {
    expect(parsePartyInput({ name: "A", kind: "person", country: "DE" }).ok).toBe(true);
    expect(parseCaseInput({ type: "patent", title: "A", country: "DE" }).ok).toBe(true);
  });
});
