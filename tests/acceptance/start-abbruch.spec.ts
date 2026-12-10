import { expect, test } from "@playwright/test";
import { countUsers, createDatabase, dropDatabase, setRole } from "./support/db";
import { ADMIN_EMAIL } from "./support/env";
import { runUntilExit, startServer, waitUntilReady } from "./support/server";

// Echter Prozess: zweiter Server (nach dem Build des Akzeptanzlaufs) mit eigener Datenbank.
const FRIST_MS = 90_000;
const PASSWORT_ELF = "Elf-Zeiche1"; // 11 Zeichen
const PASSWORT_OK = "Zwoelf-Zeich1"; // 13 Zeichen

let counter = 0;
const dbName = () => `ipms_e2e_abbruch_${process.pid}_${Date.now().toString(36)}_${counter++}`;

function expectNoSecret(out: { stdout: string; stderr: string }, secret: string) {
  expect(out.stdout).not.toContain(secret);
  expect(out.stderr).not.toContain(secret);
}

test.describe("Startabbruch bei fehlender oder ungültiger Konfiguration", () => {
  test.describe.configure({ timeout: 4 * FRIST_MS });

  test("REQ-005: ohne IPMS_ADMIN_EMAIL bricht der Start ab und nennt den Wert", async () => {
    const name = dbName();
    const url = await createDatabase(name);
    try {
      const result = await runUntilExit(
        { DATABASE_URL: url, IPMS_ADMIN_PASSWORD: PASSWORT_OK },
        FRIST_MS,
      );
      expect(result.timedOut, "Server hätte sich beenden müssen").toBe(false);
      expect(result.code).not.toBe(0);
      expect(result.code).not.toBeNull();
      expect(result.stderr).toContain("IPMS_ADMIN_EMAIL ist nicht gesetzt.");
      expectNoSecret(result, PASSWORT_OK);
      expect(await countUsers(url)).toBe(0);
    } finally {
      await dropDatabase(name);
    }
  });

  test("REQ-005: mit ungültiger E-Mail bricht der Start ab und nennt sie als ungültig", async () => {
    const name = dbName();
    const url = await createDatabase(name);
    try {
      const result = await runUntilExit(
        { DATABASE_URL: url, IPMS_ADMIN_EMAIL: "keine-adresse", IPMS_ADMIN_PASSWORD: PASSWORT_OK },
        FRIST_MS,
      );
      expect(result.timedOut).toBe(false);
      expect(result.code).not.toBe(0);
      expect(result.code).not.toBeNull();
      expect(result.stderr).toContain("IPMS_ADMIN_EMAIL ist keine gültige E-Mail-Adresse.");
      expectNoSecret(result, PASSWORT_OK);
      expect(await countUsers(url)).toBe(0);
    } finally {
      await dropDatabase(name);
    }
  });

  test("REQ-005: mit 11-stelligem Startpasswort bricht der Start ab, ohne das Passwort auszugeben", async () => {
    const name = dbName();
    const url = await createDatabase(name);
    try {
      const result = await runUntilExit(
        { DATABASE_URL: url, IPMS_ADMIN_EMAIL: ADMIN_EMAIL, IPMS_ADMIN_PASSWORD: PASSWORT_ELF },
        FRIST_MS,
      );
      expect(result.timedOut).toBe(false);
      expect(result.code).not.toBe(0);
      expect(result.code).not.toBeNull();
      expect(result.stderr).toContain(
        "IPMS_ADMIN_PASSWORD (Startpasswort) ist kürzer als 12 Zeichen.",
      );
      expectNoSecret(result, PASSWORT_ELF);
      expect(await countUsers(url)).toBe(0);
    } finally {
      await dropDatabase(name);
    }
  });

  test("REQ-005: mit bereits vergebener E-Mail bricht der Start ab", async () => {
    const name = dbName();
    const url = await createDatabase(name);
    try {
      // Erster Start legt Schema und Admin an; danach wird der Admin zum Bearbeiter herabgestuft,
      // so dass es keinen Admin mehr gibt, die E-Mail aber vergeben ist.
      const first = await startServer({
        DATABASE_URL: url,
        IPMS_ADMIN_EMAIL: ADMIN_EMAIL,
        IPMS_ADMIN_PASSWORD: PASSWORT_OK,
      });
      try {
        await waitUntilReady(first, FRIST_MS);
        expect(await countUsers(url)).toBe(1);
      } finally {
        await first.stop();
      }
      await setRole(ADMIN_EMAIL, "bearbeiter", url);

      const result = await runUntilExit(
        { DATABASE_URL: url, IPMS_ADMIN_EMAIL: ADMIN_EMAIL, IPMS_ADMIN_PASSWORD: PASSWORT_OK },
        FRIST_MS,
      );
      expect(result.timedOut).toBe(false);
      expect(result.code).not.toBe(0);
      expect(result.code).not.toBeNull();
      expect(result.stderr).toContain(
        "IPMS_ADMIN_EMAIL ist bereits einem anderen Benutzer zugeordnet.",
      );
      expectNoSecret(result, PASSWORT_OK);
      expect(await countUsers(url)).toBe(1);
    } finally {
      await dropDatabase(name);
    }
  });

  test("REQ-005: mit bestehendem Admin startet der Server auch ohne Konfiguration", async () => {
    const name = dbName();
    const url = await createDatabase(name);
    try {
      const first = await startServer({
        DATABASE_URL: url,
        IPMS_ADMIN_EMAIL: ADMIN_EMAIL,
        IPMS_ADMIN_PASSWORD: PASSWORT_OK,
      });
      try {
        await waitUntilReady(first, FRIST_MS);
      } finally {
        await first.stop();
      }
      const second = await startServer({ DATABASE_URL: url });
      try {
        await waitUntilReady(second, FRIST_MS);
        expect(second.hasExited()).toBe(false);
        expect(await countUsers(url)).toBe(1);
      } finally {
        await second.stop();
      }
    } finally {
      await dropDatabase(name);
    }
  });
});
