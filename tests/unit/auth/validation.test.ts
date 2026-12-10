import { describe, expect, it } from "vitest";
import {
  isPasswordLongEnough,
  isValidEmail,
  normalizeEmail,
  parseRole,
} from "../../../src/lib/auth/validation";

const emailOfLength = (n: number) => `${"a".repeat(n - "@b.co".length)}@b.co`;

describe("normalizeEmail", () => {
  it("REQ-004: [2] entfernt Leerzeichen am Rand und schreibt klein", () => {
    expect(normalizeEmail("  Foo.Bar@Example.COM \t")).toBe("foo.bar@example.com");
    expect(normalizeEmail("")).toBe("");
  });
});

describe("isValidEmail", () => {
  it("REQ-004: [8] akzeptiert gewöhnliche Adressen", () => {
    for (const ok of [
      "a@b.co",
      "vorname.nachname@kanzlei-xy.example",
      "x+tag@sub.domain.de",
      " A@B.CO ",
    ]) {
      expect(isValidEmail(ok), ok).toBe(true);
    }
  });

  it("REQ-004: [8] 254 Zeichen sind erlaubt, 255 nicht (nach Normalisierung)", () => {
    expect(emailOfLength(254)).toHaveLength(254);
    expect(isValidEmail(emailOfLength(254))).toBe(true);
    expect(isValidEmail(emailOfLength(255))).toBe(false);
    // Leerzeichen am Rand zählen nach der Normalisierung nicht mit
    expect(isValidEmail(`  ${emailOfLength(254)}  `)).toBe(true);
  });

  it("REQ-005: [5] lehnt ab: ohne @, mit Leerzeichen, ohne Punkt in der Domain, leer", () => {
    for (const bad of [
      "",
      "   ",
      "keine-adresse",
      "a b@example.test",
      "a@exa mple.test",
      "a@@example.test",
      "@example.test",
      "a@",
      "a@example",
      "a@.test",
      "a@example.",
    ]) {
      expect(isValidEmail(bad), JSON.stringify(bad)).toBe(false);
    }
  });
});

describe("isPasswordLongEnough", () => {
  it("REQ-004: [3] 11 Zeichen sind zu kurz, 12 genug", () => {
    expect(isPasswordLongEnough("a".repeat(11))).toBe(false);
    expect(isPasswordLongEnough("a".repeat(12))).toBe(true);
    expect(isPasswordLongEnough("")).toBe(false);
  });

  it("REQ-005: [6] Emoji zählen als je ein Zeichen (Codepoints, nicht UTF-16-Einheiten)", () => {
    expect(isPasswordLongEnough("😀".repeat(11))).toBe(false);
    expect(isPasswordLongEnough("😀".repeat(12))).toBe(true);
  });

  it("REQ-004: [3] Leerzeichen am Rand zählen mit und werden nicht entfernt", () => {
    expect(isPasswordLongEnough(` ${"a".repeat(10)} `)).toBe(true);
    expect(isPasswordLongEnough(`${"a".repeat(11)} `)).toBe(true);
    expect(isPasswordLongEnough(" ".repeat(12))).toBe(true);
    expect(isPasswordLongEnough(" ".repeat(11))).toBe(false);
  });

  it("REQ-005: [13] kombinierende Zeichen zählen einzeln (Codepoints)", () => {
    expect(isPasswordLongEnough("é".repeat(6))).toBe(true);
    expect(isPasswordLongEnough("é".repeat(5))).toBe(false);
  });
});

describe("parseRole", () => {
  it("REQ-004: [8] erkennt die drei Rollen", () => {
    expect(parseRole("admin")).toBe("admin");
    expect(parseRole("bearbeiter")).toBe("bearbeiter");
    expect(parseRole("lesen")).toBe("lesen");
  });

  it("REQ-004: [8] unbekannte Werte und Nicht-Strings ergeben null", () => {
    for (const bad of [
      "",
      "Admin",
      " admin",
      "admin ",
      "root",
      "lesen,admin",
      null,
      undefined,
      0,
      1,
      true,
      {},
      [],
      ["admin"],
    ]) {
      expect(parseRole(bad), JSON.stringify(bad)).toBeNull();
    }
  });
});
