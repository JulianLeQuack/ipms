import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { loginAttemptLabel } from "../../../src/lib/audit/record";
import { isValidEmail, normalizeEmail } from "../../../src/lib/auth/validation";

// Eigenschaft A7, reiner Teil.
const UNGUELTIG = "ungültige Eingabe";

describe("loginAttemptLabel", () => {
  it("REQ-103: [4] ist die normalisierte E-Mail genau dann, wenn die Eingabe eine gültige E-Mail ist, sonst 'ungültige Eingabe'", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 300 }), (e) => {
        expect(loginAttemptLabel(e)).toBe(isValidEmail(e) ? normalizeEmail(e) : UNGUELTIG);
      }),
      { numRuns: 500 },
    );
  });

  it("REQ-103: [4] bei gültigen E-Mail-Formen (auch mit Groß-/Kleinschreibung, Leerzeichen) wird die normalisierte E-Mail gespeichert", () => {
    const part = fc.stringMatching(/^[A-Za-z0-9]{1,20}$/);
    fc.assert(
      fc.property(part, part, part, fc.constantFrom("", " ", "  "), (local, domain, tld, pad) => {
        const input = `${pad}${local}@${domain}.${tld}${pad}`;
        expect(loginAttemptLabel(input)).toBe(`${local}@${domain}.${tld}`.toLowerCase());
      }),
    );
  });

  it("REQ-013: [5] eine Eingabe ohne @ (etwa ein ins E-Mail-Feld getipptes Passwort) wird nie gespeichert", () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 80 }), (s) => {
        fc.pre(!s.includes("@"));
        expect(loginAttemptLabel(s)).toBe(UNGUELTIG);
      }),
    );
  });

  it("REQ-103: [4] Ergebnis ist nie leer und höchstens 254 Zeichen lang", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 400 }), (s) => {
        const label = loginAttemptLabel(s);
        expect(label.length).toBeGreaterThanOrEqual(1);
        expect(label.length).toBeLessThanOrEqual(254);
      }),
    );
  });
});
