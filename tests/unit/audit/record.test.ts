import type { ClientBase } from "pg";
import { describe, expect, it } from "vitest";
import { MELDUNG_AUDIT } from "../../../src/lib/audit/messages";
import {
  AKTION_TITEL,
  AuditWriteError,
  OBJEKTTYP_TITEL,
  SYSTEMTYPEN,
  SYSTEM_ACTOR,
  actorFromUser,
  loginAttemptLabel,
  recordAudit,
} from "../../../src/lib/audit/record";
import { ROLLEN_TITEL } from "../../../src/lib/auth/roles";

const NOW = new Date("2026-03-10T09:00:00.000Z");

/** Nimmt Anweisungen entgegen, ohne eine Datenbank zu brauchen (nur für die reine Feldprüfung). */
function recordingClient() {
  const calls: unknown[][] = [];
  const client = {
    query: async (...args: unknown[]) => {
      calls.push(args);
      return { rows: [], rowCount: 1 };
    },
  } as unknown as ClientBase;
  return { client, calls };
}

const eintrag = (feld: string) => ({
  actor: { id: null, label: "System" },
  action: "updated" as const,
  objectType: "beispiel",
  objectId: 1,
  objectLabel: "x",
  changes: [{ feld, alt: "GEHEIM-ALT", neu: "GEHEIM-NEU" }],
});

describe("Feldnamen in Einträgen", () => {
  it.each([
    "Passwort",
    "passwort",
    "PASSWORT",
    "Startpasswort",
    "Neues Kennwort",
    "password_hash",
    "Password",
    "Pass-Wort",
    "API-Token",
    "token",
    "Sitzungskennung",
    "Sitzungs-ID",
    "Sitzungs_Id",
    "Session-ID",
    "session id",
  ])(
    "REQ-010: [9] der Feldname %j wird abgelehnt, ohne Eintrag und ohne Werte in der Meldung",
    async (feld) => {
      const { client, calls } = recordingClient();
      const error = await recordAudit(client, eintrag(feld), NOW).then(
        () => undefined,
        (e: unknown) => e,
      );
      expect(error).toBeInstanceOf(Error);
      expect(error).not.toBeInstanceOf(AuditWriteError);
      expect((error as Error).message).not.toContain("GEHEIM");
      expect(calls).toHaveLength(0);
    },
  );

  it.each([
    "Sitzungstermin",
    "Prüfsumme",
    "Tokenanzahl",
    "Name",
    "Aktenzeichen",
    "E-Mail",
    "Status",
  ])("REQ-010: [9] der Feldname %j ist erlaubt", async (feld) => {
    const { client, calls } = recordingClient();
    await recordAudit(client, eintrag(feld), NOW);
    expect(calls).toHaveLength(1);
  });

  it("REQ-102: [6] Feldnamen zu Benutzerkonten: kein Passwort, Startpasswort oder Passwort-Hash", async () => {
    for (const feld of ["Passwort", "Startpasswort", "Passwort-Hash"]) {
      const { client, calls } = recordingClient();
      await expect(recordAudit(client, eintrag(feld), NOW)).rejects.toThrow();
      expect(calls).toHaveLength(0);
    }
  });
});

describe("Fehlerklasse und Konstanten", () => {
  it("REQ-010: [2] AuditWriteError ist ein Error", () => {
    expect(AuditWriteError.prototype).toBeInstanceOf(Error);
  });

  it("REQ-012: [2], REQ-013: [1 bis 4], REQ-102: [4] AKTION_TITEL enthält genau die Texte aus der Spec", () => {
    expect(AKTION_TITEL).toEqual({
      created: "angelegt",
      updated: "geändert",
      deleted: "gelöscht",
      password_changed: "Passwort geändert",
      login_succeeded: "Anmeldung erfolgreich",
      login_failed: "Anmeldung fehlgeschlagen",
      account_locked: "Konto gesperrt",
      logout: "Abmeldung",
    });
  });

  it('REQ-012: [7] OBJEKTTYP_TITEL kennt im aktuellen Stand "Anmeldung", "Benutzer", "Beteiligter", "Akte", "Frist" und "Dokument"', () => {
    expect(OBJEKTTYP_TITEL).toEqual({
      login: "Anmeldung",
      user: "Benutzer",
      party: "Beteiligter",
      case: "Akte",
      deadline: "Frist",
      document: "Dokument",
    });
    expect([...SYSTEMTYPEN]).toEqual(["login", "user"]);
  });

  it("REQ-102: [1] ROLLEN_TITEL: Admin, Bearbeiter, Lesen", () => {
    expect(ROLLEN_TITEL).toEqual({ admin: "Admin", bearbeiter: "Bearbeiter", lesen: "Lesen" });
  });

  it('REQ-102: [5] SYSTEM_ACTOR hat keine Benutzer-ID und die Bezeichnung "System"; actorFromUser nutzt die E-Mail', () => {
    expect(SYSTEM_ACTOR).toEqual({ id: null, label: "System" });
    expect(actorFromUser({ id: 5, email: "a@example.test" })).toEqual({
      id: 5,
      label: "a@example.test",
    });
  });

  it("REQ-012: [10, 11, 12, 13], REQ-102: [7, 8], REQ-103: [4] Meldungstexte aus design.md", () => {
    expect(MELDUNG_AUDIT).toMatchObject({
      keineEintraege: "Keine Einträge gefunden.",
      keineAenderungen: "Keine Änderungen protokolliert.",
      objektNichtGefunden: "Das Objekt wurde nicht gefunden.",
      vonUngueltig:
        "Das Datum im Feld „Von“ ist ungültig. Bitte ein gültiges Datum im Format TT.MM.JJJJ angeben.",
      bisUngueltig:
        "Das Datum im Feld „Bis“ ist ungültig. Bitte ein gültiges Datum im Format TT.MM.JJJJ angeben.",
      zeitraumUmgekehrt: "Das Anfangsdatum liegt nach dem Enddatum.",
      objekttypUnbekannt: "Unbekannter Objekttyp.",
      benutzerUnbekannt: "Der gewählte Benutzer existiert nicht.",
      nichtProtokolliert:
        "Die Änderung wurde nicht gespeichert, weil sie nicht protokolliert werden konnte. Bitte versuchen Sie es später erneut.",
      startAbbruch: "Der Protokolleintrag zum ersten Admin konnte nicht gespeichert werden.",
      ungueltigeEingabe: "ungültige Eingabe",
      system: "System",
    });
  });
});

describe("loginAttemptLabel", () => {
  const rest = "@example.test"; // 13 Zeichen

  it("REQ-103: [4] 254 Zeichen: die E-Mail wird gespeichert, 255 Zeichen: 'ungültige Eingabe'", () => {
    const ok = `${"a".repeat(254 - rest.length)}${rest}`;
    const zuLang = `${"a".repeat(255 - rest.length)}${rest}`;
    expect(ok).toHaveLength(254);
    expect(zuLang).toHaveLength(255);
    expect(loginAttemptLabel(ok)).toBe(ok);
    expect(loginAttemptLabel(zuLang)).toBe("ungültige Eingabe");
  });

  it("REQ-103: [4] leer, nur Leerraum, ohne @, ohne Punkt in der Domain: 'ungültige Eingabe'", () => {
    for (const input of ["", "   ", "keine-mail", "a@b", "@example.test", "a b@example.test"]) {
      expect(loginAttemptLabel(input), input).toBe("ungültige Eingabe");
    }
  });

  it("REQ-013: [2] gültige E-Mail wird in der Form gespeichert, in der die Anmeldung vergleicht (getrimmt, klein)", () => {
    expect(loginAttemptLabel("  Max.Muster@Example.TEST ")).toBe("max.muster@example.test");
  });
});
