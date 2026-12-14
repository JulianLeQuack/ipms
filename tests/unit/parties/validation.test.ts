import { describe, expect, it } from "vitest";
import { COUNTRY_CODES, countryName, isCountryCode } from "../../../src/lib/parties/countries";
import { escapeLike, parsePartyInput } from "../../../src/lib/parties/validation";

const OK = { name: "Muster GmbH", kind: "organisation", country: "DE" };

describe("Länderliste (REQ-020)", () => {
  it("REQ-020: [2] ISO 3166-1 hat 249 Codes, jeder hat einen deutschen Namen", () => {
    expect(COUNTRY_CODES).toHaveLength(249);
    for (const code of COUNTRY_CODES) expect(countryName(code)).not.toBe(code);
    expect(countryName("DE")).toBe("Deutschland");
  });

  it("REQ-020: [2] nur Großbuchstaben-Codes aus der Liste sind gültig", () => {
    for (const bad of ["", "de", "DEU", "XX", "D", " DE", 7, null, undefined]) {
      expect(isCountryCode(bad)).toBe(false);
    }
    expect(isCountryCode("DE")).toBe(true);
  });
});

describe("parsePartyInput (REQ-020)", () => {
  it("REQ-020: [1] Name, Art und Land genügen; Anschrift und E-Mail sind optional", () => {
    expect(parsePartyInput(OK)).toEqual({
      ok: true,
      value: {
        name: "Muster GmbH",
        kind: "organisation",
        address: null,
        country: "DE",
        email: null,
      },
    });
  });

  it("REQ-020: [1] Ränder werden getrimmt, leere optionale Felder werden null", () => {
    const r = parsePartyInput({
      name: "  Eva Ex  ",
      kind: "person",
      address: "  Weg 1\n12345 Ort ",
      country: "AT",
      email: "  EVA@Example.Test ",
    });
    expect(r).toEqual({
      ok: true,
      value: {
        name: "Eva Ex",
        kind: "person",
        address: "Weg 1\n12345 Ort",
        country: "AT",
        email: "eva@example.test",
      },
    });
    expect(parsePartyInput({ ...OK, address: "   ", email: "" })).toMatchObject({
      ok: true,
      value: { address: null, email: null },
    });
  });

  it.each([
    ["leerer Name", { ...OK, name: "   " }],
    ["fehlender Name", { ...OK, name: undefined }],
    ["Name zu lang", { ...OK, name: "a".repeat(201) }],
    ["unbekannte Art", { ...OK, kind: "firma" }],
    ["fehlende Art", { ...OK, kind: undefined }],
    ["leeres Land", { ...OK, country: "" }],
    ["Land kein ISO-Code", { ...OK, country: "XX" }],
    ["Land klein geschrieben", { ...OK, country: "de" }],
    ["Anschrift zu lang", { ...OK, address: "x".repeat(501) }],
    ["E-Mail ohne @", { ...OK, email: "eva.example.test" }],
    ["E-Mail mit Leerzeichen", { ...OK, email: "e va@example.test" }],
    ["Name kein Text", { ...OK, name: 5 }],
  ])("REQ-020: [2, 3] %s wird abgelehnt", (_titel, input) => {
    const r = parsePartyInput(input);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.fehler.length).toBeGreaterThan(0);
  });

  it("REQ-020: [2] Name mit genau 200 Zeichen ist gültig", () => {
    expect(parsePartyInput({ ...OK, name: "a".repeat(200) }).ok).toBe(true);
  });
});

describe("escapeLike (REQ-021)", () => {
  it("REQ-021: [4] %, _ und \\ werden maskiert", () => {
    expect(escapeLike("50%_a\\b")).toBe("50\\%\\_a\\\\b");
    expect(escapeLike("Muster")).toBe("Muster");
  });
});
