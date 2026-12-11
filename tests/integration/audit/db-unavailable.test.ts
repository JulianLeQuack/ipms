import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listAuditEntries, readObjectHistory } from "../../../src/lib/audit/read";
import { ROLLEN_ALLE } from "../../../src/lib/auth/roles";
import { DatabaseUnavailableError, getPool } from "../../../src/lib/db/pool";
import { captureConsole, errorText } from "../../support/console";
import { closedPort } from "../../support/db";

// Pool gegen einen geschlossenen Port: die Datenbank ist nicht erreichbar (REQ-012, 17; REQ-104, 7).
const DB_PASSWORT = "Datenbank-Geheimnis-77";
const ADMIN = {
  id: 1,
  email: "admin@example.test",
  role: "admin" as const,
  mustChangePassword: false,
};
const LESER = { ...ADMIN, id: 2, role: "lesen" as const };
const KEIN_FILTER = { benutzerId: null, objektTyp: null, von: null, bis: null };
const TYP = {
  objektTyp: "beispiel",
  rollen: ROLLEN_ALLE,
  existiert: async () => true,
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

function expectUnavailable(c: Awaited<ReturnType<typeof captureConsole>>) {
  expect(c.error, "erwartet DatabaseUnavailableError, nie ein Ergebnis").toBeInstanceOf(
    DatabaseUnavailableError,
  );
  expect(errorText(c.error)).not.toContain(DB_PASSWORT);
  expect(c.output).not.toContain(DB_PASSWORT);
}

describe("Datenbank nicht erreichbar beim Lesen des Protokolls (fail closed)", () => {
  it("REQ-012: [17] listAuditEntries wirft DatabaseUnavailableError, nie eine leere oder teilweise Liste", async () => {
    expectUnavailable(await captureConsole(() => listAuditEntries(ADMIN, KEIN_FILTER, null)));
    expectUnavailable(await captureConsole(() => listAuditEntries(ADMIN, KEIN_FILTER, "5")));
    expectUnavailable(
      await captureConsole(() => listAuditEntries(ADMIN, { ...KEIN_FILTER, benutzerId: 1 }, null)),
    );
  });

  it("REQ-104: [7] readObjectHistory wirft DatabaseUnavailableError, nie eine leere oder teilweise Historie", async () => {
    expectUnavailable(await captureConsole(() => readObjectHistory(LESER, TYP, 1, null)));
    expectUnavailable(await captureConsole(() => readObjectHistory(LESER, TYP, 1, "5")));
  });
});
