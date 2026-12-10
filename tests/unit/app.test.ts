import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { APP_NAME, normalizeFileNumber } from "../../src/lib/app";

describe("Gerüst", () => {
  it("nennt die Anwendung IPMS", () => {
    expect(APP_NAME).toBe("IPMS");
  });

  it("normalisiert Aktenzeichen", () => {
    expect(normalizeFileNumber("EP 21 123 456.7")).toBe("EP211234567");
  });

  it("Normalisierung ist idempotent (Eigenschaft)", () => {
    fc.assert(
      fc.property(fc.string(), (s) => {
        const once = normalizeFileNumber(s);
        expect(normalizeFileNumber(once)).toBe(once);
      }),
    );
  });
});
