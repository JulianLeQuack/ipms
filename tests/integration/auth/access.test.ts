import { describe, expect, it } from "vitest";
import { checkAccess } from "../../../src/lib/auth/access";
import { ROLLEN_ADMIN, ROLLEN_ALLE } from "../../../src/lib/auth/roles";
import { createSession } from "../../../src/lib/auth/session";
import { setupTestDb, type Role } from "../../support/db";

const db = setupTestDb();

const T0 = new Date("2026-03-10T08:00:00.000Z");
const later = new Date(T0.getTime() + 60_000);

async function tokenFor(role: Role, mustChangePassword = false) {
  const user = await db.insertUser({ role, mustChangePassword });
  const client = await db.pool.connect();
  try {
    return { user, token: await createSession(client, user.id, T0) };
  } finally {
    client.release();
  }
}

describe("checkAccess", () => {
  it("REQ-002: [1, 2] ohne Token → unauthenticated", async () => {
    expect(await checkAccess(undefined, later, ROLLEN_ALLE)).toEqual({
      ok: false,
      reason: "unauthenticated",
    });
    expect(await checkAccess("", later, ROLLEN_ADMIN)).toEqual({
      ok: false,
      reason: "unauthenticated",
    });
  });

  it("REQ-002: [1, 2] mit manipuliertem oder unbekanntem Token → unauthenticated", async () => {
    await tokenFor("admin");
    for (const bad of ["x".repeat(43), "kaputt"]) {
      expect(await checkAccess(bad, later, ROLLEN_ALLE)).toEqual({
        ok: false,
        reason: "unauthenticated",
      });
    }
  });

  it("REQ-002: [1] mit gültiger Sitzung und passender Rolle → ok mit Benutzer", async () => {
    const { user, token } = await tokenFor("bearbeiter");
    expect(await checkAccess(token, later, ROLLEN_ALLE)).toEqual({
      ok: true,
      user: { id: user.id, email: user.email, role: "bearbeiter", mustChangePassword: false },
    });
  });

  it("REQ-003: [1, 2] Lesen und Bearbeiter gegen ROLLEN_ADMIN → forbidden", async () => {
    for (const role of ["lesen", "bearbeiter"] as const) {
      const { token } = await tokenFor(role);
      expect(await checkAccess(token, later, ROLLEN_ADMIN)).toEqual({
        ok: false,
        reason: "forbidden",
      });
    }
  });

  it("REQ-003: [3] Admin gegen ROLLEN_ADMIN → ok", async () => {
    const { token } = await tokenFor("admin");
    expect((await checkAccess(token, later, ROLLEN_ADMIN)).ok).toBe(true);
  });

  it("REQ-005: [10, 11] ausstehender Passwortwechsel → password_change_required", async () => {
    for (const role of ["admin", "bearbeiter", "lesen"] as const) {
      const { token } = await tokenFor(role, true);
      expect(await checkAccess(token, later, ROLLEN_ALLE)).toEqual({
        ok: false,
        reason: "password_change_required",
      });
    }
  });

  it("REQ-003: [1] mit allowPendingPasswordChange → ok, auch für die Rolle Lesen", async () => {
    const { user, token } = await tokenFor("lesen", true);
    expect(
      await checkAccess(token, later, ROLLEN_ALLE, { allowPendingPasswordChange: true }),
    ).toEqual({
      ok: true,
      user: { id: user.id, email: user.email, role: "lesen", mustChangePassword: true },
    });
  });

  it("REQ-005: [10] ausstehender Wechsel hat Vorrang vor der Rollenprüfung", async () => {
    const { token } = await tokenFor("lesen", true);
    expect(await checkAccess(token, later, ROLLEN_ADMIN)).toEqual({
      ok: false,
      reason: "password_change_required",
    });
  });

  it("REQ-001: [7] abgelaufene Sitzung → unauthenticated", async () => {
    const { token } = await tokenFor("admin");
    const expired = new Date(T0.getTime() + 8 * 60 * 60_000);
    expect(await checkAccess(token, expired, ROLLEN_ALLE)).toEqual({
      ok: false,
      reason: "unauthenticated",
    });
  });
});
