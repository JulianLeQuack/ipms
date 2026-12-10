import { describe, expect, it } from "vitest";
import { hashPassword, verifyDummy, verifyPassword } from "../../../src/lib/auth/password";
import { captureConsole } from "../../support/console";
import { fixtureHash } from "../../support/fixture-hash";

describe("Passwort-Hash", () => {
  it("REQ-001: [2] der Hash hat das Format aus ADR 0003", async () => {
    const hash = await hashPassword("Ein-Passwort-123");
    expect(hash).toMatch(/^scrypt\$32768\$8\$1\$[A-Za-z0-9+/_-]+=*\$[A-Za-z0-9+/_-]+=*$/);
    expect(hash).not.toContain("Ein-Passwort-123");
  });

  it("REQ-001: [2] ein unabhängig erzeugter Hash im Format aus ADR 0003 wird verifiziert", async () => {
    const stored = fixtureHash("Ein-Passwort-123");
    expect(await verifyPassword("Ein-Passwort-123", stored)).toBe(true);
    expect(await verifyPassword("Ein-Passwort-124", stored)).toBe(false);
  });

  it("REQ-001: [2] unbekanntes Hash-Format ergibt false, ohne Passwort im Protokoll", async () => {
    const probe = "Geheimes-Passwort-98765";
    for (const stored of [
      "",
      "klartext",
      "bcrypt$10$abc",
      "scrypt$nicht$numerisch$x$y$z",
      "scrypt$32768$8$1$nur-ein-teil",
      "scrypt$32768$8$1$$",
    ]) {
      const { value, output, error } = await captureConsole(() => verifyPassword(probe, stored));
      expect(error, stored).toBeUndefined();
      expect(value, stored).toBe(false);
      expect(output).not.toContain(probe);
    }
  });

  it("REQ-001: [2] verifyDummy liefert immer false, auch für das Passwort des Dummy-Hashs", async () => {
    for (const pw of ["", "x", "Ein-Passwort-123", "😀".repeat(12), "admin"]) {
      expect(await verifyDummy(pw)).toBe(false);
    }
  });
});
