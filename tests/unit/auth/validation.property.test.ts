import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  isPasswordLongEnough,
  isValidEmail,
  normalizeEmail,
} from "../../../src/lib/auth/validation";

describe("Validierung (E4)", () => {
  it("REQ-004: [3] E4: Passwort lang genug genau dann, wenn mindestens 12 Codepoints", () => {
    const arbitrary = fc.oneof(
      fc.string({ unit: "binary", maxLength: 30 }),
      fc.string({ unit: "grapheme", maxLength: 30 }),
      fc
        .array(fc.constantFrom("😀", "é", "a", " ", "ä", "𠀋"), { maxLength: 30 })
        .map((a) => a.join("")),
    );
    fc.assert(
      fc.property(arbitrary, (s) => {
        expect(isPasswordLongEnough(s)).toBe([...s].length >= 12);
      }),
      { numRuns: 500 },
    );
  });

  it("REQ-005: [6, 13] E4: Emoji und kombinierende Zeichen zählen als einzelne Codepoints", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 24 }), fc.constantFrom("😀", "é"), (n, unit) => {
        expect(isPasswordLongEnough(unit.repeat(n))).toBe(n * [...unit].length >= 12);
      }),
    );
  });
});

describe("normalizeEmail", () => {
  it("REQ-004: [2] ist idempotent", () => {
    fc.assert(
      fc.property(fc.oneof(fc.string({ unit: "binary" }), fc.string()), (s) => {
        const once = normalizeEmail(s);
        expect(normalizeEmail(once)).toBe(once);
      }),
      { numRuns: 500 },
    );
  });

  it("REQ-004: [2] trim und Kleinschreibung: Schreibweise und Umrandung ändern das Ergebnis nicht", () => {
    fc.assert(
      fc.property(
        fc.stringMatching(/^[a-z0-9]{1,10}@[a-z0-9]{1,8}\.[a-z]{2,4}$/),
        fc.array(fc.boolean(), { minLength: 30, maxLength: 30 }),
        fc.constantFrom("", " ", "\t", "  "),
        (email, flips, pad) => {
          const varied = [...email].map((c, i) => (flips[i % 30] ? c.toUpperCase() : c)).join("");
          expect(normalizeEmail(`${pad}${varied}${pad}`)).toBe(email);
          expect(isValidEmail(`${pad}${varied}${pad}`)).toBe(true);
        },
      ),
    );
  });

  it("REQ-004: [8] isValidEmail wertet nach der Normalisierung und lehnt Texte ohne @ ab", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 40 }), (s) => {
        expect(isValidEmail(s)).toBe(isValidEmail(normalizeEmail(s)));
        if (!s.includes("@")) expect(isValidEmail(s)).toBe(false);
      }),
    );
  });
});
