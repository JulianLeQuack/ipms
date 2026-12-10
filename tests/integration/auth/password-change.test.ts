import { describe, expect, it } from "vitest";
import { checkAccess } from "../../../src/lib/auth/access";
import { login } from "../../../src/lib/auth/login";
import { ROLLEN_ALLE } from "../../../src/lib/auth/roles";
import { endSession, resolveSession } from "../../../src/lib/auth/session";
import { changeInitialPassword, createUser } from "../../../src/lib/auth/users";
import { startup } from "../../../src/lib/startup";
import { setupTestDb, type Role } from "../../support/db";

const db = setupTestDb();

const T0 = new Date("2026-03-10T08:00:00.000Z");
const at = (ms: number) => new Date(T0.getTime() + ms);

const MELDUNG_KURZ = "Das Passwort muss mindestens 12 Zeichen lang sein.";
const MELDUNG_GLEICH = "Das neue Passwort muss sich vom bisherigen unterscheiden.";

const START_PASSWORT = "Start-Passwort-123";
const NEU = "Neues-Passwort-456";

type Subject = { email: string; password: string; id: number; role: Role };

// Jeder Fall läuft für den ersten Admin (REQ-005, 1) und für einen von einem Admin
// angelegten Benutzer (REQ-004, 7).
const KINDS: { name: string; make: (role?: Role) => Promise<Subject> }[] = [
  {
    name: "erster Admin",
    make: async () => {
      const email = "erster-admin@example.test";
      await startup({
        DATABASE_URL: db.url,
        IPMS_ADMIN_EMAIL: email,
        IPMS_ADMIN_PASSWORD: START_PASSWORT,
      });
      const row = await db.getUserByEmail(email);
      return { email, password: START_PASSWORT, id: row?.id as number, role: "admin" };
    },
  },
  {
    name: "von einem Admin angelegter Benutzer",
    make: async (role = "lesen") => {
      const adminRow = await db.insertUser({ role: "admin", email: "anleger@example.test" });
      const email = "angelegt@example.test";
      const result = await createUser(db.asActor(adminRow), {
        email,
        role,
        password: START_PASSWORT,
      });
      expect(result).toEqual({ ok: true });
      const row = await db.getUserByEmail(email);
      return { email, password: START_PASSWORT, id: row?.id as number, role };
    },
  },
];

async function signIn(subject: Subject, password = subject.password, now = T0) {
  const result = await login(subject.email, password, now);
  if (!result.ok) throw new Error("Anmeldung erwartet");
  const user = await resolveSession(result.token, now);
  if (!user) throw new Error("Sitzung erwartet");
  return { token: result.token, user, mustChange: result.mustChangePassword };
}

describe.each(KINDS)("Pflicht-Passwortwechsel: $name", ({ make }) => {
  it("REQ-005: [10, 11] andere Seiten und Schnittstellen sind bis zum Wechsel gesperrt", async () => {
    const subject = await make();
    const { token, user } = await signIn(subject);
    expect(user.mustChangePassword).toBe(true);
    expect(await checkAccess(token, at(1000), ROLLEN_ALLE)).toEqual({
      ok: false,
      reason: "password_change_required",
    });
    const allowed = await checkAccess(token, at(1000), ROLLEN_ALLE, {
      allowPendingPasswordChange: true,
    });
    expect(allowed.ok).toBe(true);
  });

  it("REQ-005: [12] neues Passwort mit 12 Zeichen wird gespeichert, Pflicht aufgehoben, Anmeldung nur mit dem neuen", async () => {
    const subject = await make();
    const { token, user } = await signIn(subject);
    expect([...NEU]).toHaveLength(18);
    expect(await changeInitialPassword(user, NEU)).toEqual({ ok: true });
    const row = await db.getUser(subject.id);
    expect(row?.must_change_password).toBe(false);
    expect(row?.password_hash).toMatch(/^scrypt\$/);
    expect(row?.password_hash).not.toContain(NEU);
    // dieselbe Sitzung hat jetzt Zugriff
    expect((await checkAccess(token, at(2000), ROLLEN_ALLE)).ok).toBe(true);
    // Anmeldung mit neuem Passwort gelingt (ohne Pflicht), mit altem nicht
    expect(await login(subject.email, NEU, at(3000))).toMatchObject({
      ok: true,
      mustChangePassword: false,
    });
    expect(await login(subject.email, subject.password, at(3000))).toEqual({ ok: false });
  });

  it("REQ-005: [12] genau 12 Zeichen sind erlaubt", async () => {
    const subject = await make();
    const { user } = await signIn(subject);
    expect(await changeInitialPassword(user, "Zwoelf-Zeich")).toEqual({ ok: true });
  });

  it("REQ-005: [13] 11 Zeichen werden abgelehnt, die Pflicht bleibt", async () => {
    const subject = await make();
    const { user } = await signIn(subject);
    const before = await db.getUser(subject.id);
    expect(await changeInitialPassword(user, "Elf-Zeiche1")).toEqual({
      ok: false,
      fehler: MELDUNG_KURZ,
    });
    const after = await db.getUser(subject.id);
    expect(after?.must_change_password).toBe(true);
    expect(after?.password_hash).toBe(before?.password_hash);
  });

  it("REQ-005: [13] Eingaben, die kein String sind, werden abgelehnt, die Pflicht bleibt", async () => {
    const subject = await make();
    const { user } = await signIn(subject);
    for (const bad of [undefined, null, 123456789012, {}]) {
      const result = await changeInitialPassword(user, bad);
      expect(result.ok).toBe(false);
    }
    expect((await db.getUser(subject.id))?.must_change_password).toBe(true);
  });

  it("REQ-005: [14] das bisherige Passwort wird abgelehnt, die Pflicht bleibt", async () => {
    const subject = await make();
    const { user } = await signIn(subject);
    const before = await db.getUser(subject.id);
    expect(await changeInitialPassword(user, subject.password)).toEqual({
      ok: false,
      fehler: MELDUNG_GLEICH,
    });
    const after = await db.getUser(subject.id);
    expect(after?.must_change_password).toBe(true);
    expect(after?.password_hash).toBe(before?.password_hash);
  });

  it("REQ-005: [15] erneute Anmeldung ohne Wechsel behält die Pflicht", async () => {
    const subject = await make();
    const first = await signIn(subject);
    await endSession(first.token);
    const second = await signIn(subject, subject.password, at(60_000));
    expect(second.mustChange).toBe(true);
    expect(second.user.mustChangePassword).toBe(true);
    expect(await checkAccess(second.token, at(61_000), ROLLEN_ALLE)).toEqual({
      ok: false,
      reason: "password_change_required",
    });
  });

  it("REQ-005: [12] zwei gleichzeitige Absendungen ändern höchstens einmal", async () => {
    const subject = await make();
    const { user } = await signIn(subject);
    const pwA = "Parallel-Passwort-A1";
    const pwB = "Parallel-Passwort-B2";
    const results = await Promise.all([
      changeInitialPassword(user, pwA),
      changeInitialPassword(user, pwB),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    const outcomes = [
      (await login(subject.email, pwA, at(5000))).ok,
      (await login(subject.email, pwB, at(5000))).ok,
    ];
    expect(outcomes.filter(Boolean)).toHaveLength(1);
    expect((await db.getUser(subject.id))?.must_change_password).toBe(false);
  });

  it("REQ-005: [12] nach erfolgreichem Wechsel ist ein weiterer Wechsel abgelehnt (kein freiwilliger Wechsel)", async () => {
    const subject = await make();
    const { user } = await signIn(subject);
    expect(await changeInitialPassword(user, NEU)).toEqual({ ok: true });
    const hash = (await db.getUser(subject.id))?.password_hash;
    const again = await changeInitialPassword(user, "Noch-Ein-Passwort-7");
    expect(again.ok).toBe(false);
    expect((await db.getUser(subject.id))?.password_hash).toBe(hash);
  });
});

describe("Pflicht-Passwortwechsel: Rollen und Ablehnung", () => {
  it("REQ-003: [1] ein Benutzer mit Rolle Lesen kann den Pflichtwechsel ausführen", async () => {
    const subject = await KINDS[1]!.make("lesen");
    const { token, user } = await signIn(subject);
    expect(user.role).toBe("lesen");
    expect(await changeInitialPassword(user, NEU)).toEqual({ ok: true });
    expect((await checkAccess(token, at(1000), ROLLEN_ALLE)).ok).toBe(true);
  });

  it("REQ-003: [1] ein Benutzer mit Rolle Bearbeiter kann den Pflichtwechsel ausführen", async () => {
    const subject = await KINDS[1]!.make("bearbeiter");
    const { user } = await signIn(subject);
    expect(await changeInitialPassword(user, NEU)).toEqual({ ok: true });
  });

  it("REQ-005: [12] ein Benutzer ohne ausstehende Pflicht wird abgelehnt, nichts ändert sich", async () => {
    const row = await db.insertUser({ role: "lesen", mustChangePassword: false });
    const before = await db.getUser(row.id);
    const result = await changeInitialPassword(db.asActor(row), NEU);
    expect(result.ok).toBe(false);
    expect(await db.getUser(row.id)).toEqual(before);
  });
});
