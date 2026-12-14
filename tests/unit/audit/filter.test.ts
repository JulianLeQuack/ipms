import { describe, expect, it } from "vitest";
import { parseCursor, parseGermanDate, parseProtokollFilter } from "../../../src/lib/audit/filter";

const TYPEN = ["login", "user"];
const VON =
  "Das Datum im Feld „Von“ ist ungültig. Bitte ein gültiges Datum im Format TT.MM.JJJJ angeben.";
const BIS =
  "Das Datum im Feld „Bis“ ist ungültig. Bitte ein gültiges Datum im Format TT.MM.JJJJ angeben.";
const UMGEKEHRT = "Das Anfangsdatum liegt nach dem Enddatum.";
const TYP = "Unbekannter Objekttyp.";
const BENUTZER = "Der gewählte Benutzer existiert nicht.";

type Params = Record<string, string | string[] | undefined>;
const parse = (params: Params) => parseProtokollFilter(params, TYPEN);

describe("parseGermanDate", () => {
  it.each([
    ["29.02.2024", "2024-02-29"],
    ["29.02.2000", "2000-02-29"], // durch 400 teilbar
    ["01.01.0001", "0001-01-01"],
    ["31.12.9999", "9999-12-31"],
    ["31.01.2026", "2026-01-31"],
    ["30.04.2026", "2026-04-30"],
    [" 15.01.2026 ", "2026-01-15"],
  ])("REQ-012: [5] %s ist gültig", (input, iso) => {
    expect(parseGermanDate(input)).toBe(iso);
  });

  it.each([
    "29.02.2023",
    "29.02.1900", // durch 100, nicht durch 400
    "31.04.2026",
    "00.01.2026",
    "32.01.2026",
    "01.00.2026",
    "01.13.2026",
    "1.1.2026",
    "01.1.2026",
    "01.01.26",
    "01.01.0000",
    "01.01.10000",
    "2026-01-01",
    "01/01/2026",
    "01.01.2026 12:00",
    "０１.０１.２０２６",
    "",
    "   ",
    "abc",
  ])("REQ-012: [12] %j ist ungültig", (input) => {
    expect(parseGermanDate(input)).toBeNull();
  });
});

describe("parseProtokollFilter", () => {
  it.each(["abc", "-1", "99999999999"])(
    "REQ-012: [18] ungültiges Konto %j wird abgelehnt",
    (konto) => {
      const result = parse({ konto });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.fehler).toEqual([BENUTZER]);
    },
  );

  it("REQ-012: [4, 5, 7] ohne Parameter und mit leeren Werten gibt es keinen Filter", () => {
    for (const params of [{}, { benutzer: "", typ: "", von: "", bis: "" }, { von: "   " }]) {
      const result = parse(params);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.filter).toEqual({
          benutzerId: null,
          kontoId: null,
          objektTyp: null,
          von: null,
          bis: null,
        });
      }
    }
  });

  it("REQ-012: [4, 5, 7, 8] gültige Werte werden übernommen, roh enthält die eingegebenen Texte", () => {
    const result = parse({
      benutzer: "12",
      konto: "7",
      typ: "user",
      von: "01.02.2026",
      bis: "28.02.2026",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.filter).toEqual({
      benutzerId: 12,
      kontoId: 7,
      objektTyp: "user",
      von: "2026-02-01",
      bis: "2026-02-28",
    });
    expect(result.roh).toEqual({
      benutzer: "12",
      konto: "7",
      typ: "user",
      von: "01.02.2026",
      bis: "28.02.2026",
    });
  });

  it("REQ-012: [6] nur Von oder nur Bis lässt die andere Seite offen", () => {
    const von = parse({ von: "01.02.2026" });
    const bis = parse({ bis: "01.02.2026" });
    expect(von.ok && von.filter).toMatchObject({ von: "2026-02-01", bis: null });
    expect(bis.ok && bis.filter).toMatchObject({ von: null, bis: "2026-02-01" });
  });

  it("REQ-012: [5] Von gleich Bis ist erlaubt (ein ganzer Tag)", () => {
    const result = parse({ von: "15.01.2026", bis: "15.01.2026" });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.filter).toMatchObject({ von: "2026-01-15", bis: "2026-01-15" });
  });

  it("REQ-012: [11] Von nach Bis: Fehlermeldung", () => {
    const result = parse({ von: "16.01.2026", bis: "15.01.2026" });
    expect(result).toMatchObject({ ok: false, fehler: [UMGEKEHRT] });
  });

  it("REQ-012: [12] ungültiges Von bzw. Bis: eigene Meldung; kein Vergleich, wenn eines ungültig ist", () => {
    expect(parse({ von: "31.02.2026" })).toMatchObject({ ok: false, fehler: [VON] });
    expect(parse({ bis: "2026-01-01" })).toMatchObject({ ok: false, fehler: [BIS] });
    expect(parse({ von: "31.02.2026", bis: "01.01.2020" })).toMatchObject({
      ok: false,
      fehler: [VON],
    });
  });

  it("REQ-012: [13] unbekannter Objekttyp, auch ein Schlüssel von Object.prototype oder anderer Schreibweise", () => {
    for (const typ of ["unbekannt", "LOGIN", "beispiel", "constructor", "__proto__", "toString"]) {
      expect(parse({ typ }), typ).toMatchObject({ ok: false, fehler: [TYP] });
    }
  });

  it("REQ-012: [13] ungültige Benutzer-ID", () => {
    for (const benutzer of ["abc", "-1", "1.5", "1e3", "12345678901", "2147483648", "٣"]) {
      expect(parse({ benutzer }), benutzer).toMatchObject({ ok: false, fehler: [BENUTZER] });
    }
    expect(parse({ benutzer: "2147483647" }).ok).toBe(true);
  });

  it("REQ-012: [13] mehrfach übergebener Parameter (Array) ist ungültig", () => {
    expect(parse({ typ: ["user", "login"] })).toMatchObject({ ok: false, fehler: [TYP] });
    expect(parse({ benutzer: ["1", "2"] })).toMatchObject({ ok: false, fehler: [BENUTZER] });
    expect(parse({ von: ["01.01.2026", "02.01.2026"] })).toMatchObject({
      ok: false,
      fehler: [VON],
    });
    expect(parse({ bis: ["01.01.2026"] })).toMatchObject({ ok: false, fehler: [BIS] });
  });

  it("REQ-012: [11, 12, 13] mehrere Fehler werden gesammelt; roh bleibt für das Formular erhalten", () => {
    const result = parse({ benutzer: "abc", typ: "foo", von: "31.02.2026", bis: "x" });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect([...result.fehler].sort()).toEqual([BENUTZER, BIS, TYP, VON].sort());
    expect(result.roh).toEqual({
      benutzer: "abc",
      konto: "",
      typ: "foo",
      von: "31.02.2026",
      bis: "x",
    });
  });

  it("REQ-012: [13] die Liste der bekannten Typen bestimmt, was gültig ist", () => {
    expect(parseProtokollFilter({ typ: "akte" }, ["login", "user", "akte"]).ok).toBe(true);
    expect(parseProtokollFilter({ typ: "akte" }, ["login", "user"]).ok).toBe(false);
  });
});

describe("parseCursor", () => {
  it.each(["1", "42", "123456789", "9223372036854775807"])(
    "REQ-012: [14] %s ist eine gültige Marke",
    (v) => {
      expect(parseCursor(v)).toBe(v);
    },
  );

  it.each([
    "0",
    "-1",
    "01",
    "",
    " 5",
    "5 ",
    "1e3",
    "abc",
    "1.5",
    "12345678901234567890", // 20 Ziffern
    "9223372036854775808", // 2^63
    "9999999999999999999",
  ])("REQ-012: [14] %j ist keine gültige Marke", (v) => {
    expect(parseCursor(v)).toBeNull();
  });

  it("REQ-012: [14] Nicht-Strings und fehlende Werte liefern null", () => {
    for (const v of [undefined, null, 5, ["5"], {}, true]) expect(parseCursor(v)).toBeNull();
  });
});
