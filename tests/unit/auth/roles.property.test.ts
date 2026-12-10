import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ROLLEN_ADMIN, ROLLEN_ALLE, authorize, type Role } from "../../../src/lib/auth/roles";

const role = fc.constantFrom<Role>("admin", "bearbeiter", "lesen");
const user = fc.record({
  id: fc.integer({ min: 1, max: 1_000_000 }),
  email: fc.constant("a@example.test"),
  role,
  mustChangePassword: fc.boolean(),
});
const maybeUser = fc.option(user, { nil: null });
const roleList = fc.subarray<Role>(["admin", "bearbeiter", "lesen"]);
const opts = fc.option(fc.record({ allowPendingPasswordChange: fc.boolean() }), {
  nil: undefined,
});

describe("authorize (E1)", () => {
  it("REQ-003: [1, 2, 3] E1: ok genau dann, wenn Benutzer vorhanden, kein Wechsel blockiert und Rolle erlaubt", () => {
    fc.assert(
      fc.property(maybeUser, roleList, opts, (u, allowed, o) => {
        const decision = authorize(u, allowed, o);
        const pendingBlocks = u?.mustChangePassword === true && !o?.allowPendingPasswordChange;
        const expectedOk = u !== null && !pendingBlocks && allowed.includes(u.role);
        expect(decision.ok).toBe(expectedOk);
        if (decision.ok) expect(decision.user).toEqual(u);
      }),
    );
  });

  it("REQ-002: [1] ohne Benutzer ist der Grund immer unauthenticated", () => {
    fc.assert(
      fc.property(roleList, opts, (allowed, o) => {
        expect(authorize(null, allowed, o)).toEqual({ ok: false, reason: "unauthenticated" });
      }),
    );
  });

  it("REQ-005: [10] ein ausstehender Wechsel liefert password_change_required, bevor die Rolle geprüft wird", () => {
    fc.assert(
      fc.property(user, roleList, (u, allowed) => {
        const pending = { ...u, mustChangePassword: true };
        expect(authorize(pending, allowed)).toEqual({
          ok: false,
          reason: "password_change_required",
        });
        expect(authorize(pending, allowed, { allowPendingPasswordChange: false })).toEqual({
          ok: false,
          reason: "password_change_required",
        });
      }),
    );
  });

  it("REQ-003: [1, 2, 3] ohne passende Rolle und ohne ausstehenden Wechsel ist der Grund forbidden", () => {
    fc.assert(
      fc.property(user, roleList, opts, (u, allowed, o) => {
        const free = { ...u, mustChangePassword: false };
        const decision = authorize(free, allowed, o);
        if (!allowed.includes(free.role)) {
          expect(decision).toEqual({ ok: false, reason: "forbidden" });
        }
      }),
    );
  });

  it("REQ-003: [1, 2] Lesen und Bearbeiter erhalten nie ok für ROLLEN_ADMIN", () => {
    const nonAdmin = fc.record({
      id: fc.integer({ min: 1 }),
      email: fc.constant("a@example.test"),
      role: fc.constantFrom<Role>("bearbeiter", "lesen"),
      mustChangePassword: fc.boolean(),
    });
    fc.assert(
      fc.property(nonAdmin, opts, (u, o) => {
        expect(authorize(u, ROLLEN_ADMIN, o).ok).toBe(false);
      }),
    );
  });

  it("REQ-003: [1] die Rollenlisten enthalten genau die vorgesehenen Rollen", () => {
    expect([...ROLLEN_ALLE].sort()).toEqual(["admin", "bearbeiter", "lesen"]);
    expect([...ROLLEN_ADMIN]).toEqual(["admin"]);
  });
});
