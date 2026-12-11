import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { StartupError, startup } from "../../../src/lib/startup";
import { captureConsole, errorText } from "../../support/console";
import { setupTestDb } from "../../support/db";

const db = setupTestDb();

const EMAIL = "erster.admin@example.test";
const PASSWORD = "Start-Geheim-4711x"; // 18 Zeichen

type Env = Record<string, string | undefined>;
const env = (extra: Env = {}): Env => ({
  DATABASE_URL: db.url,
  IPMS_ADMIN_EMAIL: EMAIL,
  IPMS_ADMIN_PASSWORD: PASSWORD,
  ...extra,
});

async function failure(promise: Promise<unknown>): Promise<Error> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error, "erwartet: Start bricht mit Fehler ab").toBeInstanceOf(Error);
  return error as Error;
}

describe("Start: erster Admin", () => {
  it("REQ-005: [1] ohne Admin wird ein aktiver Admin mit Pflicht zum Passwortwechsel angelegt", async () => {
    await startup(env());
    const users = await db.allUsers();
    expect(users).toHaveLength(1);
    expect(users[0]).toMatchObject({
      email: EMAIL,
      role: "admin",
      active: true,
      must_change_password: true,
      failed_attempts: 0,
      locked_until: null,
    });
    expect(users[0]?.password_hash).toMatch(/^scrypt\$/);
    expect(users[0]?.password_hash).not.toContain(PASSWORD);
  });

  it("REQ-005: [1] die E-Mail wird normalisiert gespeichert", async () => {
    await startup(env({ IPMS_ADMIN_EMAIL: "  Erster.ADMIN@Example.Test " }));
    expect((await db.allUsers())[0]?.email).toBe(EMAIL);
  });

  it("REQ-005: [2] mit bestehendem Admin wird nichts angelegt und nichts verändert", async () => {
    await db.insertUser({ role: "admin", email: "alt@example.test" });
    await db.insertUser({ role: "lesen", email: EMAIL, mustChangePassword: false });
    const before = await db.allUsers();
    await startup(env({ IPMS_ADMIN_EMAIL: "anders@example.test" }));
    await startup(env());
    expect(await db.allUsers()).toEqual(before);
  });

  it("REQ-005: [3] mit bestehendem Admin startet das System ohne E-Mail und ohne Startpasswort", async () => {
    await db.insertUser({ role: "admin" });
    await expect(startup({ DATABASE_URL: db.url })).resolves.toBeUndefined();
    await expect(
      startup({ DATABASE_URL: db.url, IPMS_ADMIN_EMAIL: "kaputt", IPMS_ADMIN_PASSWORD: "kurz" }),
    ).resolves.toBeUndefined();
    expect(await db.allUsers()).toHaveLength(1);
  });

  it("REQ-005: [4] fehlende E-Mail bricht ab und nennt sie", async () => {
    const error = await failure(startup(env({ IPMS_ADMIN_EMAIL: undefined })));
    expect(error.message).toContain("Start abgebrochen: ");
    expect(error.message).toContain("IPMS_ADMIN_EMAIL ist nicht gesetzt.");
    expect(error.message).not.toContain("IPMS_ADMIN_PASSWORD");
    expect(await db.allUsers()).toHaveLength(0);
  });

  it("REQ-005: [4] fehlendes Startpasswort bricht ab und nennt es", async () => {
    const error = await failure(startup(env({ IPMS_ADMIN_PASSWORD: undefined })));
    expect(error.message).toContain("Start abgebrochen: ");
    expect(error.message).toContain("IPMS_ADMIN_PASSWORD (Startpasswort) ist nicht gesetzt.");
    expect(error.message).not.toContain("IPMS_ADMIN_EMAIL");
    expect(await db.allUsers()).toHaveLength(0);
  });

  it("REQ-005: [4] fehlen beide, nennt eine Meldung beide Werte", async () => {
    const error = await failure(
      startup({ DATABASE_URL: db.url, IPMS_ADMIN_EMAIL: "", IPMS_ADMIN_PASSWORD: "" }),
    );
    expect(error.message).toContain("IPMS_ADMIN_EMAIL ist nicht gesetzt.");
    expect(error.message).toContain("IPMS_ADMIN_PASSWORD (Startpasswort) ist nicht gesetzt.");
    expect(await db.allUsers()).toHaveLength(0);
  });

  it("REQ-005: [5] ungültige E-Mail bricht ab, nennt sie als ungültig, aber nicht den Wert", async () => {
    const error = await failure(startup(env({ IPMS_ADMIN_EMAIL: "keine-mail-adresse" })));
    expect(error.message).toContain("IPMS_ADMIN_EMAIL ist keine gültige E-Mail-Adresse.");
    expect(error.message).not.toContain("keine-mail-adresse");
    expect(await db.allUsers()).toHaveLength(0);
  });

  it("REQ-005: [6] Startpasswort mit 11 Zeichen bricht ab und gilt als zu kurz", async () => {
    const short = "Zehn-Zeich1"; // 11 Zeichen
    expect([...short]).toHaveLength(11);
    const error = await failure(startup(env({ IPMS_ADMIN_PASSWORD: short })));
    expect(error.message).toContain(
      "IPMS_ADMIN_PASSWORD (Startpasswort) ist kürzer als 12 Zeichen.",
    );
    expect(error.message).not.toContain(short);
    expect(await db.allUsers()).toHaveLength(0);
  });

  it("REQ-005: [6] Startpasswort mit genau 12 Zeichen wird angenommen", async () => {
    await startup(env({ IPMS_ADMIN_PASSWORD: "Zwoelf-Zeich" }));
    expect(await db.allUsers()).toHaveLength(1);
  });

  it("REQ-005: [7] das Startpasswort erscheint in keiner Meldung und keiner Protokollausgabe", async () => {
    const cases: Env[] = [
      env(),
      env({ IPMS_ADMIN_EMAIL: undefined }),
      env({ IPMS_ADMIN_EMAIL: "ungueltig" }),
      env({ IPMS_ADMIN_PASSWORD: "Kurz-Geheim1" }), // genau 12 Zeichen: wird angenommen
    ];
    for (const e of cases) {
      await db.reset();
      const result = await captureConsole(() => startup(e));
      const secret = e.IPMS_ADMIN_PASSWORD as string;
      expect(result.output).not.toContain(secret);
      expect(errorText(result.error)).not.toContain(secret);
    }
    // zu kurzes Passwort, bestehender Admin und erneuter Start
    await db.reset();
    const tooShort = "Kurz-Geh1";
    const failed = await captureConsole(() => startup(env({ IPMS_ADMIN_PASSWORD: tooShort })));
    expect(failed.output).not.toContain(tooShort);
    expect(errorText(failed.error)).not.toContain(tooShort);
    expect(failed.error).toBeInstanceOf(Error);
  });

  it("REQ-005: [7] Eigenschaft: kein Startpasswort in Meldung oder Protokoll", async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.stringMatching(/^[A-Za-z0-9]{0,24}$/).map((s) => `PWX-${s}`),
        async (password) => {
          await db.reset();
          const result = await captureConsole(() =>
            startup(env({ IPMS_ADMIN_PASSWORD: password })),
          );
          expect(result.output).not.toContain(password);
          expect(errorText(result.error)).not.toContain(password);
          const users = await db.allUsers();
          expect(users.every((u) => !u.password_hash.includes(password))).toBe(true);
        },
      ),
      { numRuns: 8 },
    );
  });

  it("REQ-005: [8] fünf gleichzeitige Starts legen höchstens einen ersten Admin an", async () => {
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => startup(env())));
    expect(results.map((r) => r.status)).toEqual(Array(5).fill("fulfilled"));
    const admins = (await db.allUsers()).filter((u) => u.role === "admin");
    expect(admins).toHaveLength(1);
    expect(await db.allUsers()).toHaveLength(1);
  });

  it("REQ-005: [16] E-Mail gehört bereits einem anderen Benutzer: Abbruch, nichts angelegt", async () => {
    const other = await db.insertUser({ email: EMAIL, role: "lesen", mustChangePassword: false });
    const before = await db.allUsers();
    const error = await failure(startup(env()));
    expect(error.message).toContain("Start abgebrochen: ");
    expect(error.message).toContain(
      "IPMS_ADMIN_EMAIL ist bereits einem anderen Benutzer zugeordnet.",
    );
    expect(await db.allUsers()).toEqual(before);
    expect((await db.getUser(other.id))?.role).toBe("lesen");
  });

  it("REQ-005: [16] auch bei anderer Schreibweise der E-Mail gilt sie als vergeben", async () => {
    await db.insertUser({ email: EMAIL, role: "bearbeiter" });
    const error = await failure(startup(env({ IPMS_ADMIN_EMAIL: "ERSTER.admin@EXAMPLE.test" })));
    expect(error.message).toContain("bereits einem anderen Benutzer zugeordnet");
    expect(await db.allUsers()).toHaveLength(1);
  });

  it("REQ-005: fehlendes DATABASE_URL bricht den Start ab", async () => {
    const error = await failure(
      startup({ IPMS_ADMIN_EMAIL: EMAIL, IPMS_ADMIN_PASSWORD: PASSWORD }),
    );
    expect(error.message).toBe("Start abgebrochen: DATABASE_URL ist nicht gesetzt.");
  });

  it("REQ-005: ein Fehler beim Start rollt alles zurück (kein halber Zustand)", async () => {
    await failure(startup(env({ IPMS_ADMIN_EMAIL: "ungueltig" })));
    expect(await db.allUsers()).toHaveLength(0);
    const { rows } = await db.pool.query("SELECT count(*)::int AS n FROM schema_migrations");
    expect(rows[0].n).toBeGreaterThanOrEqual(1);
  });
});

describe("Start: Warnung bei IPMS_COOKIE_SECURE=false (ADR 0003)", () => {
  it("REQ-005: bei IPMS_COOKIE_SECURE=false steht eine Warnung im Protokoll", async () => {
    await db.insertUser({ role: "admin" });
    const { output, error } = await captureConsole(() =>
      startup(env({ IPMS_COOKIE_SECURE: "false" })),
    );
    expect(error).toBeUndefined();
    expect(output).toContain("IPMS_COOKIE_SECURE");
  });

  it("REQ-005: ohne IPMS_COOKIE_SECURE=false (nicht gesetzt oder true) keine Warnung", async () => {
    await db.insertUser({ role: "admin" });
    for (const value of [undefined, "true"]) {
      const { output, error } = await captureConsole(() =>
        startup(env({ IPMS_COOKIE_SECURE: value })),
      );
      expect(error).toBeUndefined();
      expect(output).not.toContain("IPMS_COOKIE_SECURE");
    }
  });
});

describe("Start: erster Admin wird protokolliert (REQ-102)", () => {
  const NOW = new Date("2026-03-10T07:00:00.000Z");
  const START_ABBRUCH =
    "Start abgebrochen: Der Protokolleintrag zum ersten Admin konnte nicht gespeichert werden.";

  it('REQ-102: [5] der erste Admin erzeugt einen Eintrag "angelegt" mit "System" als Benutzer', async () => {
    await startup(env(), { now: NOW });
    const admin = (await db.allUsers())[0];
    const entries = await db.auditEntries();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      action: "created",
      actor_id: null,
      actor_label: "System",
      object_type: "user",
      object_id: admin?.id,
      object_label: EMAIL,
      parent_type: null,
    });
    expect(entries[0]?.occurred_at.getTime()).toBe(NOW.getTime());
    expect(entries[0]?.changes).toEqual([
      { feld: "E-Mail", neu: EMAIL },
      { feld: "Rolle", neu: "Admin" },
      { feld: "Status", neu: "aktiv" },
    ]);
  });

  it("REQ-102: [5, 6] weder Startpasswort noch Hash stehen im Eintrag", async () => {
    await startup(env(), { now: NOW });
    const text = JSON.stringify(await db.auditEntries());
    expect(text).not.toContain(PASSWORD);
    expect(text).not.toContain("scrypt$");
    expect(text).not.toContain((await db.allUsers())[0]?.password_hash as string);
  });

  it("REQ-102: [5] ohne opts.now wird die aktuelle Zeit verwendet", async () => {
    const before = Date.now();
    await startup(env());
    const at = (await db.auditEntries())[0]?.occurred_at.getTime() as number;
    expect(at).toBeGreaterThanOrEqual(before - 1000);
    expect(at).toBeLessThanOrEqual(Date.now() + 1000);
  });

  it("REQ-102: [9] mit bestehendem Admin entsteht kein Eintrag", async () => {
    await db.insertUser({ role: "admin" });
    await startup(env(), { now: NOW });
    await startup(env(), { now: NOW });
    expect(await db.auditEntries()).toHaveLength(0);
  });

  it("REQ-102: [5] fünf gleichzeitige Starts erzeugen genau einen Eintrag", async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, () => startup(env(), { now: NOW })),
    );
    expect(results.map((r) => r.status)).toEqual(Array(5).fill("fulfilled"));
    expect(await db.auditEntries()).toHaveLength(1);
  });

  it("REQ-102: [8] scheitert der Eintrag, bricht der Start mit der festen Meldung ab; kein Admin, kein Eintrag", async () => {
    await db.failAuditInserts();
    let error: unknown;
    try {
      error = await startup(env(), { now: NOW }).then(
        () => undefined,
        (e: unknown) => e,
      );
    } finally {
      await db.restoreAuditInserts();
    }
    expect(error).toBeInstanceOf(StartupError);
    expect((error as Error).message).toBe(START_ABBRUCH);
    expect(await db.allUsers()).toHaveLength(0);
    expect(await db.auditEntries()).toHaveLength(0);
    // Meldung ohne Werte (Startpasswort, E-Mail)
    expect((error as Error).message).not.toContain(PASSWORD);
    expect((error as Error).message).not.toContain(EMAIL);
  });
});
