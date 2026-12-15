import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkAccess } from "../../../src/lib/auth/access";
import { login } from "../../../src/lib/auth/login";
import { ROLLEN_ALLE } from "../../../src/lib/auth/roles";
import { resolveSession } from "../../../src/lib/auth/session";
import {
  changeOwnPassword,
  changeRole,
  createUser,
  deactivateUser,
  reactivateUser,
  resetPassword,
} from "../../../src/lib/auth/users";
import { DatabaseUnavailableError, getPool } from "../../../src/lib/db/pool";
import { captureConsole, errorText } from "../../support/console";
import { closedPort } from "../../support/db";

// Pool gegen einen geschlossenen Port: die Datenbank ist nicht erreichbar.
const DB_PASSWORT = "Datenbank-Geheimnis-77";
const NUTZER_PASSWORT = "Nutzer-Geheimnis-88";
const TOKEN = "T".repeat(43); // wohlgeformt, aber nicht zu prüfen
const NOW = new Date("2026-03-10T08:00:00.000Z");
const ADMIN = {
  id: 1,
  email: "admin@example.test",
  role: "admin" as const,
  mustChangePassword: false,
};

let previous: string | undefined;

beforeAll(async () => {
  const port = await closedPort();
  previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = `postgres://ipms:${DB_PASSWORT}@127.0.0.1:${port}/ipms`;
});

afterAll(async () => {
  await getPool()
    .end()
    .catch(() => undefined);
  if (previous === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = previous;
});

async function outcome(fn: () => Promise<unknown>) {
  const captured = await captureConsole(fn);
  return captured;
}

function expectUnavailableWithoutSecrets(c: Awaited<ReturnType<typeof outcome>>) {
  expect(c.error, "erwartet DatabaseUnavailableError, nie ein Ergebnis").toBeInstanceOf(
    DatabaseUnavailableError,
  );
  expect((c.error as DatabaseUnavailableError).cause).toBeDefined();
  const text = errorText(c.error);
  for (const secret of [DB_PASSWORT, NUTZER_PASSWORT, TOKEN]) {
    expect(text).not.toContain(secret);
    expect(c.output).not.toContain(secret);
  }
}

describe("Datenbank nicht erreichbar (fail closed)", () => {
  it("REQ-001: [8] resolveSession wirft DatabaseUnavailableError, nie null", async () => {
    expectUnavailableWithoutSecrets(await outcome(() => resolveSession(TOKEN, NOW)));
  });

  it("REQ-001: [8] checkAccess wirft DatabaseUnavailableError, nie ok oder unauthenticated", async () => {
    expectUnavailableWithoutSecrets(await outcome(() => checkAccess(TOKEN, NOW, ROLLEN_ALLE)));
  });

  it("REQ-001: [8] login wirft DatabaseUnavailableError, nie ok", async () => {
    expectUnavailableWithoutSecrets(
      await outcome(() => login("a@example.test", NUTZER_PASSWORT, NOW)),
    );
  });

  it("REQ-001: [8] createUser wirft DatabaseUnavailableError", async () => {
    expectUnavailableWithoutSecrets(
      await outcome(() =>
        createUser(ADMIN, { email: "neu@example.test", role: "lesen", password: NUTZER_PASSWORT }),
      ),
    );
  });

  it("REQ-001: [8] changeRole und deactivateUser werfen DatabaseUnavailableError", async () => {
    expectUnavailableWithoutSecrets(await outcome(() => changeRole(ADMIN, 2, "lesen")));
    expectUnavailableWithoutSecrets(await outcome(() => deactivateUser(ADMIN, 2)));
  });

  it("REQ-006: [13] REQ-008: [8] resetPassword und reactivateUser werfen DatabaseUnavailableError", async () => {
    expectUnavailableWithoutSecrets(await outcome(() => resetPassword(ADMIN, 2, NUTZER_PASSWORT)));
    expectUnavailableWithoutSecrets(await outcome(() => reactivateUser(ADMIN, 2)));
  });

  it("REQ-007: [15] changeOwnPassword wirft DatabaseUnavailableError", async () => {
    expectUnavailableWithoutSecrets(
      await outcome(() =>
        changeOwnPassword(ADMIN, TOKEN, { current: "Altes-Passwort-12", next: NUTZER_PASSWORT }),
      ),
    );
  });

  it("REQ-001: [8] ohne Token oder mit schlecht geformtem Token braucht resolveSession keine Datenbank", async () => {
    expect(await resolveSession(undefined, NOW)).toBeNull();
    expect(await resolveSession("zu-kurz", NOW)).toBeNull();
  });

  it("REQ-001: [8] der Fehler nennt Operation und Ursache, aber weder Passwort noch Token", async () => {
    const c = await outcome(() => login("a@example.test", NUTZER_PASSWORT, NOW));
    const error = c.error as DatabaseUnavailableError;
    expect(error.message.length).toBeGreaterThan(0);
    const cause = (error as { cause?: { code?: string } }).cause;
    expect(`${cause?.code ?? ""} ${errorText(cause)}`).toMatch(/ECONNREFUSED/);
  });
});
