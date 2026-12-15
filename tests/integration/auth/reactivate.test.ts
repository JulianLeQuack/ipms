import { describe, expect, it } from "vitest";
import { login } from "../../../src/lib/auth/login";
import { reactivateUser } from "../../../src/lib/auth/users";
import { setupTestDb, type Role } from "../../support/db";

const db = setupTestDb();

const T0 = new Date("2026-03-10T08:00:00.000Z");

async function expectForbidden(promise: Promise<unknown>) {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect((error as Error | undefined)?.constructor.name).toBe("ForbiddenError");
}

describe("Konto reaktivieren (REQ-008)", () => {
  it("REQ-008: [1] nach dem Reaktivieren gelingt die Anmeldung mit dem bisherigen Passwort", async () => {
    const admin = db.asActor(await db.insertUser({ role: "admin" }));
    const target = await db.insertUser({ active: false });
    expect(await login(target.email, target.password, T0)).toEqual({ ok: false });
    expect(await reactivateUser(admin, target.id, T0)).toEqual({ ok: true });
    expect((await db.getUser(target.id))?.active).toBe(true);
    expect((await login(target.email, target.password, T0)).ok).toBe(true);
  });

  it("REQ-008: [2] Rolle, Passwort und Pflicht zum Passwortwechsel bleiben unverändert", async () => {
    const admin = db.asActor(await db.insertUser({ role: "admin" }));
    const target = await db.insertUser({
      role: "bearbeiter",
      active: false,
      mustChangePassword: true,
    });
    await reactivateUser(admin, target.id, T0);
    const after = await db.getUser(target.id);
    expect(after).toMatchObject({
      role: "bearbeiter",
      password_hash: target.password_hash,
      must_change_password: true,
      active: true,
    });
  });

  it("REQ-008: [4] ein aktives Konto bleibt unverändert, kein Protokolleintrag", async () => {
    const admin = db.asActor(await db.insertUser({ role: "admin" }));
    const target = await db.insertUser();
    expect(await reactivateUser(admin, target.id, T0)).toEqual({ ok: true });
    expect(await db.auditEntries()).toEqual([]);
  });

  it("REQ-008: [5] unbekannte oder ungültige ID: 'Benutzer nicht gefunden.'", async () => {
    const admin = db.asActor(await db.insertUser({ role: "admin" }));
    for (const id of [9999, 0, "3", null]) {
      expect(await reactivateUser(admin, id, T0)).toEqual({
        ok: false,
        fehler: "Benutzer nicht gefunden.",
      });
    }
  });

  it.each<[string, { role: Role; mustChangePassword: boolean }]>([
    ["Lesen", { role: "lesen", mustChangePassword: false }],
    ["Bearbeiter", { role: "bearbeiter", mustChangePassword: false }],
    ["Admin mit ausstehendem Passwortwechsel", { role: "admin", mustChangePassword: true }],
  ])("REQ-008: [6] %s darf nicht reaktivieren, nichts ändert sich", async (_name, spec) => {
    const actor = db.asActor(await db.insertUser(spec));
    const target = await db.insertUser({ active: false });
    await expectForbidden(reactivateUser(actor, target.id, T0));
    expect((await db.getUser(target.id))?.active).toBe(false);
  });
});
