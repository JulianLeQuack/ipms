import { describe, expect, it } from "vitest";
import {
  SITZUNG_HOECHSTDAUER_MS,
  isSessionValid,
  isWellFormedToken,
  isWithinMaxAge,
} from "../../../src/lib/auth/session";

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

describe("Höchstdauer einer Sitzung", () => {
  const c = new Date("2026-03-10T08:00:00.000Z");
  const D7 = 7 * 24 * 60 * 60 * 1000;

  it("REQ-009: [2] an der Grenze von genau 7 Tagen ist die Sitzung beendet", () => {
    expect(SITZUNG_HOECHSTDAUER_MS).toBe(D7);
    expect(isWithinMaxAge(c, new Date(c.getTime() + D7))).toBe(false);
  });

  it("REQ-009: [1] 7 Tage minus 1 ms besteht die Sitzung noch", () => {
    expect(isWithinMaxAge(c, new Date(c.getTime() + D7 - 1))).toBe(true);
  });

  it("REQ-009: [2] auch bei Aktivität bis zuletzt endet die Sitzung nach 7 Tagen", () => {
    const now = new Date(c.getTime() + D7);
    expect(isSessionValid(c, new Date(now.getTime() - 1000), now)).toBe(false);
  });
});
