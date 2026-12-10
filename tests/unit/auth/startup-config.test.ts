import { describe, expect, it } from "vitest";
import { readAdminConfig, shouldRunStartup } from "../../../src/lib/startup";

const MAIL_FEHLT = "IPMS_ADMIN_EMAIL ist nicht gesetzt.";
const PW_FEHLT = "IPMS_ADMIN_PASSWORD (Startpasswort) ist nicht gesetzt.";
const MAIL_UNGUELTIG = "IPMS_ADMIN_EMAIL ist keine gültige E-Mail-Adresse.";
const PW_KURZ = "IPMS_ADMIN_PASSWORD (Startpasswort) ist kürzer als 12 Zeichen.";

function fehler(env: Record<string, string | undefined>): string {
  const result = readAdminConfig(env);
  if (result.ok) throw new Error("Fehler erwartet");
  return result.fehler.join("\n");
}
function count(env: Record<string, string | undefined>): number {
  const result = readAdminConfig(env);
  return result.ok ? 0 : result.fehler.length;
}

describe("readAdminConfig", () => {
  it("REQ-005: [1] gültige Konfiguration wird gelesen, die E-Mail normalisiert", () => {
    expect(
      readAdminConfig({
        IPMS_ADMIN_EMAIL: " Admin@Example.test ",
        IPMS_ADMIN_PASSWORD: "Zwoelf-Zeich",
      }),
    ).toEqual({ ok: true, config: { email: "admin@example.test", password: "Zwoelf-Zeich" } });
  });

  it("REQ-005: [4] fehlende E-Mail: genau der Text aus design.md", () => {
    const env = { IPMS_ADMIN_PASSWORD: "Zwoelf-Zeich" };
    expect(fehler(env)).toContain(MAIL_FEHLT);
    expect(count(env)).toBe(1);
  });

  it("REQ-005: [4] fehlendes Startpasswort: genau der Text aus design.md", () => {
    const env = { IPMS_ADMIN_EMAIL: "a@example.test" };
    expect(fehler(env)).toContain(PW_FEHLT);
    expect(count(env)).toBe(1);
  });

  it("REQ-005: [4] fehlen beide, werden beide genannt", () => {
    const text = fehler({});
    expect(text).toContain(MAIL_FEHLT);
    expect(text).toContain(PW_FEHLT);
    expect(count({})).toBe(2);
  });

  it("REQ-005: [4] eine E-Mail nur aus Leerzeichen und ein leeres Passwort gelten als nicht gesetzt", () => {
    const text = fehler({ IPMS_ADMIN_EMAIL: "   ", IPMS_ADMIN_PASSWORD: "" });
    expect(text).toContain(MAIL_FEHLT);
    expect(text).toContain(PW_FEHLT);
    expect(text).not.toContain(MAIL_UNGUELTIG);
    expect(text).not.toContain(PW_KURZ);
  });

  it("REQ-005: [5] ungültige E-Mail: genau der Text, ohne den Wert", () => {
    const env = { IPMS_ADMIN_EMAIL: "keine-adresse", IPMS_ADMIN_PASSWORD: "Zwoelf-Zeich" };
    const text = fehler(env);
    expect(text).toContain(MAIL_UNGUELTIG);
    expect(text).not.toContain("keine-adresse");
    expect(count(env)).toBe(1);
  });

  it("REQ-005: [6] Startpasswort mit 11 Zeichen: genau der Text, ohne das Passwort; mit 12 angenommen", () => {
    const base = { IPMS_ADMIN_EMAIL: "a@example.test" };
    const text = fehler({ ...base, IPMS_ADMIN_PASSWORD: "Elf-Zeiche1" });
    expect(text).toContain(PW_KURZ);
    expect(text).not.toContain("Elf-Zeiche1");
    expect(readAdminConfig({ ...base, IPMS_ADMIN_PASSWORD: "Zwoelf-Zeich" }).ok).toBe(true);
  });

  it("REQ-005: [4, 5, 6] mehrere Fehler stehen gemeinsam in der Rückgabe", () => {
    const text = fehler({ IPMS_ADMIN_EMAIL: "kaputt", IPMS_ADMIN_PASSWORD: "kurz" });
    expect(text).toContain(MAIL_UNGUELTIG);
    expect(text).toContain(PW_KURZ);
  });
});

describe("shouldRunStartup", () => {
  it("REQ-005: [1] während next build (NEXT_PHASE = phase-production-build) falsch", () => {
    expect(shouldRunStartup({ NEXT_RUNTIME: "nodejs", NEXT_PHASE: "phase-production-build" })).toBe(
      false,
    );
  });

  it("REQ-005: [1] in der Edge-Laufzeit falsch", () => {
    expect(shouldRunStartup({ NEXT_RUNTIME: "edge" })).toBe(false);
    expect(shouldRunStartup({ NEXT_RUNTIME: "edge", NEXT_PHASE: "phase-production-server" })).toBe(
      false,
    );
  });

  it("REQ-005: [1] sonst wahr (nodejs, Server- oder Entwicklungsphase, auch ohne Phase)", () => {
    expect(shouldRunStartup({ NEXT_RUNTIME: "nodejs" })).toBe(true);
    expect(
      shouldRunStartup({ NEXT_RUNTIME: "nodejs", NEXT_PHASE: "phase-production-server" }),
    ).toBe(true);
    expect(
      shouldRunStartup({ NEXT_RUNTIME: "nodejs", NEXT_PHASE: "phase-development-server" }),
    ).toBe(true);
  });

  it("REQ-005: [1] ohne Laufzeitangabe falsch", () => {
    expect(shouldRunStartup({})).toBe(false);
  });
});
