import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  SEITENGROESSE,
  listenLink,
  parseSeite,
  parseSortierung,
  seitenInfo,
} from "../../../src/lib/listen";

const STANDARD = { schluessel: "nummer", richtung: "desc" } as const;

describe("REQ-134: Listenbausteine", () => {
  it("REQ-134: Seitengröße ist 50", () => {
    expect(SEITENGROESSE).toBe(50);
  });

  it("REQ-134: ungültige Seitenzahlen fallen auf 1 zurück (Eigenschaft)", () => {
    expect(parseSeite("3")).toBe(3);
    for (const v of [undefined, "", "0", "-2", "abc", "1.5", "99999999999", 4]) {
      expect(parseSeite(v)).toBe(1);
    }
    fc.assert(
      fc.property(fc.string(), (s) => {
        expect(parseSeite(s)).toBeGreaterThanOrEqual(1);
      }),
    );
  });

  it("REQ-134: unbekannte Sortierspalte ergibt die Standardsortierung", () => {
    const erlaubt = ["nummer", "titel"];
    expect(parseSortierung({ sortierung: "titel", richtung: "desc" }, erlaubt, STANDARD)).toEqual({
      schluessel: "titel",
      richtung: "desc",
    });
    expect(parseSortierung({ sortierung: "titel" }, erlaubt, STANDARD).richtung).toBe("asc");
    expect(parseSortierung({ sortierung: "drop table" }, erlaubt, STANDARD)).toEqual(STANDARD);
    expect(parseSortierung({}, erlaubt, STANDARD)).toEqual(STANDARD);
  });

  it("REQ-134: Seite hinter der letzten fällt auf Seite 1, Offset passt (Eigenschaft)", () => {
    expect(seitenInfo(0, 1)).toEqual({ seite: 1, seitenzahl: 1, offset: 0 });
    expect(seitenInfo(51, 2)).toEqual({ seite: 2, seitenzahl: 2, offset: 50 });
    expect(seitenInfo(51, 3).seite).toBe(1);
    fc.assert(
      fc.property(fc.nat(100_000), fc.integer({ min: 1, max: 5000 }), (gesamt, seite) => {
        const i = seitenInfo(gesamt, seite);
        expect(i.seite).toBeGreaterThanOrEqual(1);
        expect(i.seite).toBeLessThanOrEqual(i.seitenzahl);
        expect(i.offset).toBe((i.seite - 1) * SEITENGROESSE);
      }),
    );
  });

  it("REQ-134: Listenlinks behalten Filter und entfernen leere Werte", () => {
    expect(listenLink("/akten", { suche: "a b", typ: "" }, { seite: "2" })).toBe(
      "/akten?suche=a+b&seite=2",
    );
    expect(listenLink("/akten", { seite: "3" }, { seite: "" })).toBe("/akten");
  });
});
