import { describe, expect, it } from "vitest";
import { isWellFormedToken } from "../../../src/lib/auth/session";

describe("isWellFormedToken", () => {
  const ok = "Abc123_-".repeat(5) + "xyz"; // 43 Zeichen

  it("REQ-002: [1] genau 43 Zeichen base64url sind wohlgeformt", () => {
    expect(ok).toHaveLength(43);
    expect(isWellFormedToken(ok)).toBe(true);
  });

  it("REQ-002: [1] 42 und 44 Zeichen sind es nicht", () => {
    expect(isWellFormedToken(ok.slice(0, 42))).toBe(false);
    expect(isWellFormedToken(`${ok}A`)).toBe(false);
    expect(isWellFormedToken("")).toBe(false);
  });

  it("REQ-002: [1] fremde Zeichen (Standard-Base64, Auffüllung, Leerzeichen, Zeilenumbruch, Umlaut) sind es nicht", () => {
    for (const bad of ["+", "/", "=", " ", "\n", "ä", "%", ".", "\u0000"]) {
      expect(isWellFormedToken(ok.slice(0, 42) + bad), JSON.stringify(bad)).toBe(false);
      expect(isWellFormedToken(bad + ok.slice(1)), JSON.stringify(bad)).toBe(false);
    }
  });
});
