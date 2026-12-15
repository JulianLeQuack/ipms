import { describe, expect, it } from "vitest";
import { MELDUNG_AKTEN as M } from "../../../src/lib/cases/messages";
import {
  REGIONALE_AEMTER,
  isOfficeCode,
  officeName,
  officeOptions,
} from "../../../src/lib/cases/offices";
import { parseCaseFilter, parseCaseInput } from "../../../src/lib/cases/validation";
import { parseDueFilter } from "../../../src/lib/deadlines/deadlines";
import { parsePartyInput } from "../../../src/lib/parties/validation";

const AEMTER = ["EP", "EM", "WO", "BX", "EA", "AP", "OA"];

describe("Regionale und internationale Ämter", () => {
  it("REQ-035: [1] die Ämter nach WIPO ST.3 und alle Länder sind gültig, anderes nicht", () => {
    expect(Object.keys(REGIONALE_AEMTER).sort()).toEqual([...AEMTER].sort());
    for (const code of [...AEMTER, "DE", "US"]) expect(isOfficeCode(code)).toBe(true);
    for (const wert of ["EU", "XX", "ep", "", 5, null]) expect(isOfficeCode(wert)).toBe(false);
  });

  it("REQ-035: [1] eine Akte mit Amt wird angenommen, ein unbekannter Code abgelehnt", () => {
    const ergebnis = parseCaseInput({ type: "trademark", title: "Unionsmarke", country: "EM" });
    expect(ergebnis.ok && ergebnis.value.country).toBe("EM");
    const falsch = parseCaseInput({ type: "patent", title: "X", country: "EU" });
    expect(falsch.ok).toBe(false);
    expect(!falsch.ok && falsch.felder.country).toBe(M.landUngueltig);
  });

  it("REQ-035: [2, 3] Ämter stehen als eigene Gruppe vor den Ländern und haben deutsche Namen", () => {
    const optionen = officeOptions();
    expect(optionen.slice(0, AEMTER.length).every((o) => o.gruppe === "Ämter")).toBe(true);
    expect(optionen.slice(AEMTER.length).every((o) => o.gruppe === "Länder")).toBe(true);
    expect(optionen.length).toBe(AEMTER.length + 249);
    expect(officeName("EP")).toBe("Europäisches Patentamt");
    expect(officeName("EM")).toBe("EUIPO");
    expect(officeName("WO")).toBe("WIPO (international)");
    expect(officeName("DE")).toBe("Deutschland");
  });

  it("REQ-035: [4] Akten- und Fristenfilter nehmen Ämter an", () => {
    expect(parseCaseFilter({ country: "ep" }).country).toBe("EP");
    expect(parseDueFilter({ country: "WO" }).country).toBe("WO");
    expect(parseDueFilter({ country: "EU" }).country).toBeNull();
  });

  it("REQ-035: [6] Beteiligte haben ein Land, kein Amt", () => {
    const r = parsePartyInput({ name: "Muster GmbH", kind: "organisation", country: "EP" });
    expect(r.ok).toBe(false);
  });
});
