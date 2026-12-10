import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "../../../src/lib/auth/password";

describe("Passwort-Hash (E5)", () => {
  it("REQ-005: [12, 14] E5: verify(p, hash(p)) gilt, für q ≠ p nicht, zwei Hashes desselben Passworts unterscheiden sich", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.string({ unit: "binary", minLength: 1, maxLength: 40 }),
        fc.string({ unit: "binary", minLength: 1, maxLength: 40 }),
        async (p, q) => {
          fc.pre(p !== q);
          const h1 = await hashPassword(p);
          const h2 = await hashPassword(p);
          expect(h1).not.toBe(h2);
          expect(await verifyPassword(p, h1)).toBe(true);
          expect(await verifyPassword(p, h2)).toBe(true);
          expect(await verifyPassword(q, h1)).toBe(false);
        },
      ),
      { numRuns: 10 },
    );
  }, 120_000);

  it("REQ-004: [1] der Hash enthält das Passwort nicht im Klartext", async () => {
    await fc.assert(
      fc.asyncProperty(fc.stringMatching(/^[A-Za-z0-9]{12,30}$/), async (p) => {
        expect(await hashPassword(p)).not.toContain(p);
      }),
      { numRuns: 8 },
    );
  }, 120_000);
});
