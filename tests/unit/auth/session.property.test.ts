import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { isSessionAlive } from "../../../src/lib/auth/session";

const H8 = 8 * 60 * 60 * 1000;

describe("isSessionAlive (E3)", () => {
  it("REQ-001: [6, 7] E3: lebt genau dann, wenn b - a < 8 h", () => {
    const base = fc.integer({ min: 0, max: 4_000_000_000_000 });
    const delta = fc.oneof(
      fc.integer({ min: 0, max: 3 * H8 }),
      fc.constantFrom(0, 1, H8 - 1, H8, H8 + 1),
    );
    fc.assert(
      fc.property(base, delta, (a, d) => {
        expect(isSessionAlive(new Date(a), new Date(a + d))).toBe(d < H8);
      }),
      { numRuns: 500 },
    );
  });

  it("REQ-001: [7] an der Grenze von genau 8 Stunden ist die Sitzung beendet", () => {
    const a = new Date("2026-03-10T08:00:00.000Z");
    expect(isSessionAlive(a, new Date(a.getTime() + H8))).toBe(false);
    expect(isSessionAlive(a, new Date(a.getTime() + H8 - 1))).toBe(true);
  });
});
