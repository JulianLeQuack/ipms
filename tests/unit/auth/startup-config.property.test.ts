import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { readAdminConfig, shouldRunStartup } from "../../../src/lib/startup";

const FESTE_TEXTE = [
  "IPMS_ADMIN_EMAIL ist nicht gesetzt.",
  "IPMS_ADMIN_PASSWORD (Startpasswort) ist nicht gesetzt.",
  "IPMS_ADMIN_EMAIL ist keine gültige E-Mail-Adresse.",
  "IPMS_ADMIN_PASSWORD (Startpasswort) ist kürzer als 12 Zeichen.",
  "Start abgebrochen: ",
];

describe("readAdminConfig (E6)", () => {
  it("REQ-005: [7] E6: keine Meldung von readAdminConfig enthält das Startpasswort", () => {
    const password = fc
      .stringMatching(/^[A-Za-z0-9 ]{0,30}$/)
      .map((s) => `PWX-${s}`)
      .filter((p) => !FESTE_TEXTE.some((t) => t.includes(p)));
    const email = fc.oneof(
      fc.constant(undefined),
      fc.constant(""),
      fc.constant("kein-email"),
      fc.stringMatching(/^[a-z]{1,8}@[a-z]{1,8}\.[a-z]{2,3}$/),
    );
    fc.assert(
      fc.property(email, password, (e, p) => {
        const result = readAdminConfig({ IPMS_ADMIN_EMAIL: e, IPMS_ADMIN_PASSWORD: p });
        if (!result.ok) {
          expect(JSON.stringify(result.fehler)).not.toContain(p);
          expect(result.fehler.length).toBeGreaterThan(0);
        } else {
          expect(result.config.password).toBe(p);
        }
      }),
      { numRuns: 300 },
    );
  });

  it("REQ-005: [1] eine gültige Konfiguration wird übernommen, die E-Mail normalisiert", () => {
    fc.assert(
      fc.property(fc.stringMatching(/^[A-Za-z0-9]{12,30}$/), (p) => {
        const result = readAdminConfig({
          IPMS_ADMIN_EMAIL: "  Admin@Example.Test ",
          IPMS_ADMIN_PASSWORD: p,
        });
        expect(result).toEqual({ ok: true, config: { email: "admin@example.test", password: p } });
      }),
    );
  });

  it("REQ-005: [6] Passwörter unter 12 Zeichen werden nie angenommen, ab 12 immer", () => {
    fc.assert(
      fc.property(fc.string({ unit: "binary", maxLength: 30 }), (p) => {
        fc.pre(p.length > 0);
        const result = readAdminConfig({
          IPMS_ADMIN_EMAIL: "admin@example.test",
          IPMS_ADMIN_PASSWORD: p,
        });
        expect(result.ok).toBe([...p].length >= 12);
      }),
      { numRuns: 300 },
    );
  });
});

describe("shouldRunStartup (E9)", () => {
  it("REQ-005: [1] E9: genau dann wahr, wenn NEXT_RUNTIME nodejs und NEXT_PHASE nicht phase-production-build", () => {
    const runtime = fc.oneof(
      fc.constant(undefined),
      fc.constantFrom("nodejs", "edge", "Nodejs", ""),
      fc.string({ maxLength: 8 }),
    );
    const phase = fc.oneof(
      fc.constant(undefined),
      fc.constantFrom(
        "phase-production-build",
        "phase-production-server",
        "phase-development-server",
      ),
      fc.string({ maxLength: 12 }),
    );
    fc.assert(
      fc.property(runtime, phase, (r, p) => {
        const env = { NEXT_RUNTIME: r, NEXT_PHASE: p };
        expect(shouldRunStartup(env)).toBe(r === "nodejs" && p !== "phase-production-build");
      }),
      { numRuns: 300 },
    );
  });
});
