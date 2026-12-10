import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  MAX_FEHLVERSUCHE,
  SPERRDAUER_MS,
  evaluateAttempt,
  type LockState,
} from "../../../src/lib/auth/lockout";

const MIN = 60_000;

// Referenzmodell: zählt Fehlversuche in Folge und merkt sich das Ende der letzten Sperre.
class Model {
  fails = 0;
  lockedUntil: number | null = null;
  attempt(correct: boolean, now: number): boolean {
    const locked = this.lockedUntil !== null && now < this.lockedUntil;
    if (locked) return false;
    if (correct) {
      this.fails = 0;
      this.lockedUntil = null;
      return true;
    }
    this.lockedUntil = null; // eine abgelaufene Sperre ist vorbei
    this.fails += 1;
    if (this.fails === 5) {
      this.fails = 0;
      this.lockedUntil = now + 15 * MIN;
    }
    return false;
  }
}

describe("evaluateAttempt (E2)", () => {
  it("REQ-001: [3, 4] E2: stimmt für jede Versuchsfolge mit dem Referenzmodell überein", () => {
    const step = fc.record({
      correct: fc.boolean(),
      // Abstände: oft klein (Sperre bleibt), manchmal über 15 Minuten
      delta: fc.oneof(
        fc.integer({ min: 0, max: 2 * MIN }),
        fc.integer({ min: 0, max: 20 * MIN }),
        fc.constantFrom(0, 1, 15 * MIN - 1, 15 * MIN, 15 * MIN + 1),
      ),
    });
    fc.assert(
      fc.property(fc.array(step, { minLength: 1, maxLength: 60 }), (steps) => {
        let state: LockState = { failedAttempts: 0, lockedUntil: null };
        const model = new Model();
        let t = Date.UTC(2026, 2, 10, 8, 0, 0);
        for (const s of steps) {
          t += s.delta;
          const result = evaluateAttempt(state, s.correct, new Date(t));
          const expected = model.attempt(s.correct, t);
          expect(result.allowed).toBe(expected);
          // erlaubt genau dann, wenn richtig und nicht gesperrt
          expect(result.next.failedAttempts).toBe(model.fails);
          expect(result.next.lockedUntil?.getTime() ?? null).toBe(model.lockedUntil);
          expect(result.next.failedAttempts).toBeGreaterThanOrEqual(0);
          expect(result.next.failedAttempts).toBeLessThanOrEqual(4);
          state = result.next;
        }
      }),
      { numRuns: 300 },
    );
  });

  it("REQ-001: [3, 4] Konstanten: fünf Fehlversuche, 15 Minuten", () => {
    expect(MAX_FEHLVERSUCHE).toBe(5);
    expect(SPERRDAUER_MS).toBe(15 * MIN);
  });
});
