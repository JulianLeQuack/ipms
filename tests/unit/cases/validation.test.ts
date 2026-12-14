import { describe, expect, it } from "vitest";
import { MELDUNG_AKTEN as M } from "../../../src/lib/cases/messages";
import { formatDate, parseCaseFilter, parseCaseInput } from "../../../src/lib/cases/validation";

const GUELTIG = { type: "patent", title: "Verfahren X", country: "DE" };

describe("Akteneingaben prüfen", () => {
  it("REQ-030: [1] gültige Pflichtfelder werden bereinigt übernommen", () => {
    expect(
      parseCaseInput({
        ...GUELTIG,
        title: "  Verfahren X  ",
        officialNumber: " 10 2026 ",
        filingDate: "01.02.2026",
      }),
    ).toEqual({
      ok: true,
      value: {
        type: "patent",
        title: "Verfahren X",
        country: "DE",
        officialNumber: "10 2026",
        filingDate: "2026-02-01",
        publicationDate: null,
        grantDate: null,
      },
    });
  });

  it("REQ-030: [2, 5] fehlende oder ungültige Pflichtfelder und Längen werden abgelehnt", () => {
    const fehler = (i: Record<string, unknown>) => {
      const r = parseCaseInput(i);
      return r.ok ? null : r.fehler;
    };
    expect(fehler({ ...GUELTIG, type: undefined })).toBe(M.typUngueltig);
    expect(fehler({ ...GUELTIG, type: "toString" })).toBe(M.typUngueltig);
    expect(fehler({ ...GUELTIG, title: "  " })).toBe(M.titelLeer);
    expect(fehler({ ...GUELTIG, title: "a".repeat(301) })).toBe(M.titelZuLang);
    expect(parseCaseInput({ ...GUELTIG, title: "a".repeat(300) }).ok).toBe(true);
    expect(fehler({ ...GUELTIG, country: "XX" })).toBe(M.landUngueltig);
    expect(fehler({ ...GUELTIG, country: undefined })).toBe(M.landUngueltig);
    expect(fehler({ ...GUELTIG, officialNumber: "1".repeat(101) })).toBe(M.aktenzeichenZuLang);
    expect(parseCaseInput({ ...GUELTIG, officialNumber: "1".repeat(100) }).ok).toBe(true);
  });

  it("REQ-030: [3, 5] ungültige Daten und Veröffentlichung vor Anmeldung werden abgelehnt", () => {
    const fehler = (i: Record<string, unknown>) => {
      const r = parseCaseInput({ ...GUELTIG, ...i });
      return r.ok ? null : r.fehler;
    };
    expect(fehler({ filingDate: "2026-02-01" })).toBe(M.anmeldedatumUngueltig);
    expect(fehler({ filingDate: "30.02.2026" })).toBe(M.anmeldedatumUngueltig);
    expect(fehler({ publicationDate: "31.04.2026" })).toBe(M.veroeffentlichungUngueltig);
    expect(fehler({ grantDate: "x" })).toBe(M.erteilungUngueltig);
    expect(fehler({ filingDate: "02.02.2026", publicationDate: "01.02.2026" })).toBe(
      M.veroeffentlichungVorAnmeldung,
    );
    expect(fehler({ filingDate: "02.02.2026", publicationDate: "02.02.2026" })).toBeNull();
    expect(fehler({ publicationDate: "01.02.2026" })).toBeNull();
  });

  it("REQ-030: Datum wird als TT.MM.JJJJ angezeigt", () => {
    expect(formatDate("2026-02-01")).toBe("01.02.2026");
    expect(formatDate(null)).toBe("");
  });
});

describe("Aktenfilter", () => {
  it("REQ-034: [5] unbekannte Filterwerte werden ignoriert", () => {
    expect(parseCaseFilter({ text: " x ", type: "nope", country: "zz", status: "?" })).toEqual({
      text: "x",
      type: null,
      country: null,
      status: null,
    });
    expect(parseCaseFilter({ type: "design", country: "at", status: "lapsed" })).toEqual({
      text: "",
      type: "design",
      country: "AT",
      status: "lapsed",
    });
    expect(parseCaseFilter({ type: ["design"], text: 5 })).toEqual({
      text: "",
      type: null,
      country: null,
      status: null,
    });
  });
});
