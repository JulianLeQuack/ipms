import { describe, expect, it } from "vitest";
import { evaluateAttempt, type LockState } from "../../../src/lib/auth/lockout";

const NOW = new Date("2026-03-10T08:00:00.000Z");
const MIN = 60_000;
const free = (n: number): LockState => ({ failedAttempts: n, lockedUntil: null });

describe("evaluateAttempt", () => {
  it("REQ-001: [3] der vierte Fehlversuch zählt nur", () => {
    expect(evaluateAttempt(free(3), false, NOW)).toEqual({
      allowed: false,
      next: { failedAttempts: 4, lockedUntil: null },
    });
  });

  it("REQ-001: [3] der fünfte Fehlversuch sperrt für 15 Minuten und setzt den Zähler zurück", () => {
    const result = evaluateAttempt(free(4), false, NOW);
    expect(result.allowed).toBe(false);
    expect(result.next.failedAttempts).toBe(0);
    expect(result.next.lockedUntil).toEqual(new Date(NOW.getTime() + 15 * MIN));
  });

  it("REQ-001: [4] während der Sperre wird auch das richtige Passwort abgelehnt, der Zustand bleibt", () => {
    const locked: LockState = {
      failedAttempts: 0,
      lockedUntil: new Date(NOW.getTime() + 10 * MIN),
    };
    for (const correct of [true, false]) {
      expect(evaluateAttempt(locked, correct, NOW)).toEqual({ allowed: false, next: locked });
    }
  });

  it("REQ-001: [4] Versuche während der Sperre verlängern sie nicht und zählen nicht", () => {
    const until = new Date(NOW.getTime() + 15 * MIN);
    const locked: LockState = { failedAttempts: 0, lockedUntil: until };
    const later = new Date(NOW.getTime() + 14 * MIN);
    const result = evaluateAttempt(locked, false, later);
    expect(result.next.lockedUntil).toEqual(until);
    expect(result.next.failedAttempts).toBe(0);
  });

  it("REQ-001: [4] eine Millisekunde vor lockedUntil gesperrt, genau bei lockedUntil erlaubt", () => {
    const until = new Date(NOW.getTime() + 15 * MIN);
    const locked: LockState = { failedAttempts: 0, lockedUntil: until };
    expect(evaluateAttempt(locked, true, new Date(until.getTime() - 1)).allowed).toBe(false);
    expect(evaluateAttempt(locked, true, until)).toEqual({ allowed: true, next: free(0) });
  });

  it("REQ-001: [3] nach abgelaufener Sperre zählt ein Fehlversuch wieder von vorn und die Sperre ist aufgehoben", () => {
    const until = new Date(NOW.getTime() + 15 * MIN);
    const result = evaluateAttempt({ failedAttempts: 0, lockedUntil: until }, false, until);
    expect(result).toEqual({ allowed: false, next: free(1) });
  });

  it("REQ-001: [3] ein Erfolg setzt den Zähler zurück", () => {
    expect(evaluateAttempt(free(4), true, NOW)).toEqual({ allowed: true, next: free(0) });
    expect(evaluateAttempt(free(0), true, NOW)).toEqual({ allowed: true, next: free(0) });
  });

  it("REQ-001: [3] ein falsches Passwort ohne Vorgeschichte zählt 1", () => {
    expect(evaluateAttempt(free(0), false, NOW).next).toEqual(free(1));
  });
});
