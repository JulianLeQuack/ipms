import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { normalizeEmail } from "../../../src/lib/auth/validation";
import { changeRole, createUser, deactivateUser } from "../../../src/lib/auth/users";
import { setupTestDb } from "../../support/db";

const db = setupTestDb();

const PASSWORT = "Eigenschaft-Passwort-1";

describe("Eigenschaften der Benutzerverwaltung (echte Datenbank)", () => {
  it("REQ-004: [2] E7: ein zweites Anlegen scheitert für jede Schreibweise und jede Umrandung der E-Mail", async () => {
    const localPart = fc.stringMatching(/^[a-z][a-z0-9]{0,10}$/);
    const domain = fc.stringMatching(/^[a-z][a-z0-9]{0,8}$/);
    await fc.assert(
      fc.asyncProperty(
        localPart,
        domain,
        fc.array(fc.boolean(), { minLength: 40, maxLength: 40 }),
        fc.constantFrom("", " ", "  ", "\t", "\n"),
        fc.constantFrom("", " ", "  ", "\t"),
        async (local, dom, flips, left, right) => {
          await db.reset();
          const admin = await db.insertUser({ role: "admin" });
          const actor = db.asActor(admin);
          const email = `${local}@${dom}.test`;
          const first = await createUser(actor, { email, role: "lesen", password: PASSWORT });
          expect(first).toEqual({ ok: true });
          const varied = [...email]
            .map((ch, i) => (flips[i % flips.length] ? ch.toUpperCase() : ch))
            .join("");
          const second = await createUser(actor, {
            email: `${left}${varied}${right}`,
            role: "admin",
            password: PASSWORT,
          });
          expect(second.ok).toBe(false);
          const same = (await db.allUsers()).filter((u) => u.email === normalizeEmail(email));
          expect(same).toHaveLength(1);
          expect(same[0]?.role).toBe("lesen");
        },
      ),
      { numRuns: 12 },
    );
  });

  it("REQ-004: [4] E8: nach beliebigen Folgen von Rollenänderungen und Deaktivierungen gibt es mindestens einen aktiven Admin", async () => {
    type Op =
      | { kind: "role"; actor: number; target: number; role: string }
      | { kind: "deactivate"; actor: number; target: number };
    const op = fc.oneof(
      fc.record({
        kind: fc.constant("role" as const),
        actor: fc.nat({ max: 3 }),
        target: fc.nat({ max: 3 }),
        role: fc.constantFrom("admin", "bearbeiter", "lesen"),
      }),
      fc.record({
        kind: fc.constant("deactivate" as const),
        actor: fc.nat({ max: 3 }),
        target: fc.nat({ max: 3 }),
      }),
    ) as fc.Arbitrary<Op>;

    await fc.assert(
      fc.asyncProperty(
        fc.array(op, { minLength: 1, maxLength: 12 }),
        fc.boolean(),
        async (ops, parallel) => {
          await db.reset();
          const rows = [
            await db.insertUser({ role: "admin" }),
            await db.insertUser({ role: "admin" }),
            await db.insertUser({ role: "bearbeiter" }),
            await db.insertUser({ role: "lesen" }),
          ];
          const run = async (o: Op) => {
            // Handelnder ist immer ein Admin laut ursprünglichem Zustand; die Logik darf ihn
            // ablehnen, wenn er inzwischen kein Admin mehr ist (dann wird nichts geändert).
            const actorRow = rows[o.actor % 2]!;
            const actor = db.asActor(actorRow);
            const targetId = rows[o.target]!.id;
            try {
              return o.kind === "role"
                ? await changeRole(actor, targetId, o.role)
                : await deactivateUser(actor, targetId);
            } catch (error) {
              // Abgelehnt ohne Wirkung: Handelnder ist kein Admin mehr (ForbiddenError) oder die
              // Transaktion wurde von der Datenbank zurückgerollt (Verklemmung/Serialisierung).
              const code = (error as { code?: string }).code;
              const rolledBack = code === "40P01" || code === "40001";
              if (!rolledBack) expect((error as Error).constructor.name).toBe("ForbiddenError");
              return undefined;
            }
          };
          if (parallel) await Promise.all(ops.map(run));
          else for (const o of ops) await run(o);
          const admins = (await db.allUsers()).filter((u) => u.role === "admin" && u.active);
          expect(admins.length).toBeGreaterThanOrEqual(1);
        },
      ),
      { numRuns: 15 },
    );
  });
});
