# Aufgaben: Benutzer, Login und Rollen

Reihenfolge ist verbindlich. Jede Aufgabe ist klein genug für einen Commit und nennt die REQ-IDs (mit Kriterien-Nummern), die sie betrifft, oder ist als "Infrastruktur" gekennzeichnet. Abhaken, sobald erledigt. Grundlage: `design.md`, ADR 0002, ADR 0003. Testnamen beginnen mit der ID, z. B. `REQ-001: …`.

## 0. Voraussetzungen (kein Produktivcode)
- [x] V0: ADR 0002 und ADR 0003 vom Menschen akzeptiert (Status `akzeptiert`)
- [x] T0a: `pg` und `@types/pg` installieren (Lockfile aktualisieren), `docker-compose.yml` (PostgreSQL 17, Port nur `127.0.0.1`), `.env.example` mit Platzhaltern; Makefile: Target `db-up`, `IPMS_TEST_DATABASE_URL ?= postgres://postgres@127.0.0.1:5432/postgres` exportiert (Infrastruktur, ADR 0002)
- [x] T0b: `tests/support/db-global-setup.ts` (Vorlagen-DB pro Lauf, Migrationen aus `db/migrations`, Aufräumen) und `tests/support/db.ts` (eigene DB pro Testdatei, `DATABASE_URL` setzen, Hilfen zum Anlegen von Benutzern); `tests/support/console.ts` (Konsolenausgaben während eines Tests abfangen); `vitest.config.ts`: `include` um `tests/contract/**` und `tests/integration/**` erweitern, `globalSetup` eintragen. Server nicht erreichbar → Fehlschlag mit klarer Meldung, kein Überspringen (Infrastruktur, ADR 0002)
- [x] T0c: `playwright.config.ts`: `workers: 1`, `webServer.command` mit `tests/acceptance/support/prepare-db.mjs` vor dem Build, `webServer.env` (`DATABASE_URL` auf `ipms_e2e`, `IPMS_ADMIN_EMAIL`, `IPMS_ADMIN_PASSWORD` als feste Testwerte); `tests/acceptance/support/db.ts` (Benutzer direkt anlegen, `last_activity` zurücksetzen, Sperrzustand lesen, Datenbank für Verbindungen sperren/freigeben); `tests/acceptance/support/server.ts` (zweiten Server als Kindprozess auf eigenem Port mit eigener DB starten, Exit-Code und Ausgaben erfassen) (Infrastruktur, ADR 0002)

## 1. Tests (rot)
Reihenfolge nach Art. 4: Vertrag → Integration → Akzeptanz → Eigenschaften (reine Funktionen) → Unit.

### Vertrag
- [x] T1: `tests/contract/schema.test.ts`: Nach `migrate` existieren `users`, `sessions`, `schema_migrations` mit den Spalten (`id integer` Identity), `CHECK`s und dem Unique-Index aus design.md; zweiter Lauf von `migrate` ändert nichts (REQ-001, 3; REQ-004, 2; REQ-005, 1)
- [x] T2: `tests/contract/guard-coverage.test.ts`: Jede `page.tsx`, jedes `layout.tsx` unter `src/app/(geschuetzt)`, jede `"use server"`-Datei (auch `abmelden`) und jede `route.ts` unter `src/app` ruft `requireRole` oder `requireApiRole` auf; einzige Ausnahme `src/app/anmeldung/**`; die Ausnahmeliste im Test hat genau diesen Eintrag (REQ-002, 1 und 2; REQ-003, 1 und 3; REQ-005, 10 und 11)
- [x] T3: `tests/acceptance/api-sitzung.spec.ts`, ausgeführt über den Browser-Kontext (`page.request`), nicht über das eigenständige `request`-Fixture: HTTP-Vertrag `GET /api/sitzung`: 200 mit `{email, rolle}`, 401 ohne bzw. mit manipuliertem Cookie, 403 bei ausstehendem Passwortwechsel, jeweils `Cache-Control: no-store`; Cookie `ipms_session` nach Anmeldung mit `HttpOnly`, `SameSite=Lax`, `Path=/`, `Secure`; erneute Anmeldung im selben Kontext ersetzt das Cookie, und das alte Token liefert danach 401 (alte Sitzung gelöscht); Antwort von `/anmeldung` enthält `Content-Security-Policy` mit `frame-ancestors 'none'` und `X-Frame-Options: DENY` (REQ-001, 1 und 5; REQ-002, 2; REQ-005, 11)

### Integration (echte Datenbank, Uhr über `now`)
- [x] T4: `tests/integration/auth/startup.test.ts`: erster Admin angelegt, aktiv, mit Pflicht zum Wechsel (REQ-005, 1); bestehender Admin bleibt unverändert, kein neuer Benutzer (REQ-005, 2); Start ohne Konfiguration bei bestehendem Admin (REQ-005, 3); fehlende E-Mail, fehlendes Passwort, beides fehlt (REQ-005, 4); ungültige E-Mail (REQ-005, 5); Passwort mit 11 Zeichen (REQ-005, 6); Startpasswort in keiner Meldung und keiner Protokollausgabe (Konsole abgefangen) (REQ-005, 7); fünf gleichzeitige `startup`-Aufrufe mit eigenen Pools ergeben genau einen Admin (REQ-005, 8); E-Mail gehört bereits einem anderen Benutzer → Abbruch mit Text "bereits einem anderen Benutzer zugeordnet", nichts angelegt (REQ-005, 16); `DATABASE_URL` fehlt → Abbruch (REQ-005); `IPMS_COOKIE_SECURE=false` → Warnung im Protokoll, sonst keine (Sicherheit, ADR 0003)
- [x] T5: `tests/integration/auth/login.test.ts`: gültige Daten → Token und Sitzungszeile (REQ-001, 1); falsches Passwort und unbekannte E-Mail → gleiches Ergebnis `{ok:false}` (REQ-001, 2); fünfter Fehlversuch sperrt, vierter nicht (REQ-001, 3); korrektes Passwort während der Sperre abgelehnt, bei `locked_until - 1 ms` abgelehnt, bei `locked_until` erlaubt (REQ-001, 4); zehn gleichzeitige Fehlversuche führen zur Sperre und verletzen keine Invariante (REQ-001, 3); deaktiviertes Konto → `{ok:false}`, Zähler unverändert (REQ-004, 6); `mustChangePassword` ist bei neuem Benutzer und erstem Admin `true` (REQ-005, 9); nach Abmelden und erneuter Anmeldung weiterhin `true` (REQ-005, 15); bei allen Fehlschlägen und bei einem gespeicherten Hash mit unbekanntem Format wird die Konsole abgefangen: kein Passwort und kein Token in der Ausgabe (REQ-001, 2; Überschneidung REQ-090, 2, siehe design.md)
- [x] T6: `tests/integration/auth/session.test.ts`: `endSession` löscht die Zeile, danach `resolveSession` → `null` (REQ-001, 5); Aufruf nach 7 h 59 min erhält die Sitzung und setzt `last_activity` neu, so dass eine Folge von Aufrufen im Abstand < 8 h die Sitzung beliebig lange erhält (REQ-001, 6); nach genau 8 h → `null` und Zeile gelöscht (REQ-001, 7); manipuliertes oder unbekanntes Token → `null` (REQ-002, 1)
- [x] T7: `tests/integration/auth/access.test.ts`: `checkAccess` ohne Token → `unauthenticated` (REQ-002, 1 und 2); Lesen und Bearbeiter gegen `ROLLEN_ADMIN` → `forbidden` (REQ-003, 1 und 2); ausstehender Wechsel → `password_change_required`, mit `allowPendingPasswordChange` → `ok` auch für Rolle Lesen (REQ-003, 1; REQ-005, 10 und 11)
- [x] T8: `tests/integration/auth/users.test.ts`: Anlegen mit gültigen Daten gespeichert (REQ-004, 1); doppelte E-Mail, auch andere Schreibweise und gleichzeitig → abgelehnt, genau ein Datensatz (REQ-004, 2); Startpasswort mit 11 Zeichen abgelehnt, 12 angenommen (REQ-004, 3); letzten aktiven Admin deaktivieren, herabstufen, sich selbst herabstufen → abgelehnt; zwei Admins stufen sich gleichzeitig gegenseitig herab → genau eine Änderung gelingt (REQ-004, 4); Deaktivieren löscht alle Sitzungen des Benutzers (REQ-004, 5); neuer Benutzer hat Pflicht zum Wechsel (REQ-004, 7); ungültige E-Mail, ungültige Rolle beim Anlegen und Ändern, unbekannte bzw. nicht numerische `benutzerId` → Meldung, Tabelle unverändert (REQ-004, 8); Aufrufe mit Handelndem `lesen` bzw. `bearbeiter` werfen `ForbiddenError` und die Tabelle ist unverändert (REQ-003, 1, 2 und 3)
- [x] T9: `tests/integration/auth/password-change.test.ts`, jeder Fall zweimal: mit dem ersten Admin und mit einem per `createUser` von einem Admin angelegten Benutzer (REQ-004, 7): `checkAccess` liefert für andere Seiten `password_change_required` (REQ-005, 10 und 11); neues Passwort mit 12 Zeichen gespeichert, Pflicht aufgehoben, Anmeldung mit neuem Passwort gelingt, mit altem nicht (REQ-005, 12); 11 Zeichen → Meldung, Pflicht bleibt (REQ-005, 13); gleiches Passwort → Meldung, Pflicht bleibt (REQ-005, 14); erneute Anmeldung ohne Wechsel → Pflicht bleibt (REQ-005, 15); Benutzer mit Rolle Lesen kann den Pflichtwechsel ausführen (REQ-003, 1); Benutzer ohne Pflicht → abgelehnt; zwei gleichzeitige Absendungen ändern höchstens einmal
- [x] T10: `tests/integration/auth/db-unavailable.test.ts`: Pool gegen geschlossenen Port: `resolveSession`, `checkAccess`, `login`, `createUser` werfen `DatabaseUnavailableError` (nie `ok`, nie `unauthenticated`); Fehlertext und abgefangene Konsole enthalten weder Passwort noch Token noch Passwortteil der URL (REQ-001, 8; Überschneidung REQ-090, 2)
- [x] T11: `tests/integration/db/migrate.test.ts`: Reihenfolge nach Dateiname, bereits angewandte werden übersprungen, fehlerhafte Migration → Rollback und Fehler mit Dateinamen (REQ-005, 1)
- [x] T12: `tests/integration/auth/users.property.test.ts`: Eigenschaften E7 und E8 gegen echte DB, kleine `numRuns` (REQ-004, 2 und 4)

### Akzeptanz (Playwright, echte Oberfläche)
- [x] T13: `tests/acceptance/auth-anmeldung.spec.ts`: Anmeldung → Startseite (REQ-001, 1); angemeldet `/anmeldung` aufrufen → Startseite (REQ-001, 1); falsches Passwort und unbekannte E-Mail zeigen denselben Text (REQ-001, 2); fünf Fehlversuche, dann korrekte Daten → abgelehnt (REQ-001, 3 und 4); Abmelden → Startseite führt zur Anmeldung (REQ-001, 5); `last_activity` per DB-Hilfe um 8 h zurück → nächster Aufruf landet bei der Anmeldung (REQ-001, 7); nicht angemeldet `/` und `/benutzer` → `/anmeldung` (REQ-002, 1)
- [x] T14: `tests/acceptance/auth-erster-admin.spec.ts` (seriell, nutzt den konfigurierten ersten Admin): Anmeldung → `/passwort-aendern` (REQ-005, 9); `/`, `/benutzer`, `/keine-berechtigung` und `/anmeldung` → `/passwort-aendern` (REQ-005, 10); `GET /api/sitzung` mit Sitzung → 403 (REQ-005, 11); 11 Zeichen → Meldung (REQ-005, 13); bisheriges Passwort → Meldung (REQ-005, 14); Abmelden, erneut anmelden → wieder `/passwort-aendern` (REQ-005, 15); gültiges neues Passwort → Startseite (REQ-005, 12)
- [x] T15: `tests/acceptance/auth-rollen.spec.ts`: Lesen `/benutzer` → "Keine Berechtigung" (REQ-003, 1 und 3); Bearbeiter `/benutzer` → "Keine Berechtigung" (REQ-003, 2); `GET /api/sitzung` ohne Cookie → 401 (REQ-002, 2). Keine Prüfung auf fehlende Bedienelemente: REQ-003, 1 ist durch T2 und T8 belegt (siehe design.md, "Abdeckung REQ-003, 1")
- [x] T16: `tests/acceptance/auth-benutzerverwaltung.spec.ts`: Admin legt Benutzer an, er erscheint in der Liste (REQ-004, 1); doppelte E-Mail → Meldung (REQ-004, 2); Startpasswort mit 11 Zeichen → Meldung (REQ-004, 3); einziger Admin stuft sich herab bzw. deaktiviert sich → Meldung (REQ-004, 4); Benutzer in zweitem Browser-Kontext angemeldet, Admin deaktiviert ihn → dessen nächster Aufruf landet bei der Anmeldung (REQ-004, 5); deaktivierter Benutzer meldet sich an → einheitliche Meldung (REQ-004, 6); ungültige E-Mail → Meldung (REQ-004, 8); neu angelegter Benutzer: Anmeldung → `/passwort-aendern`, `/` → `/passwort-aendern`, 11 Zeichen → Meldung, gültiges neues Passwort → Startseite (REQ-004, 7; REQ-005, 9, 10, 12, 13)
- [x] T17: `tests/acceptance/start.spec.ts` anpassen: vorher anmelden, weil die Startseite jetzt geschützt ist; Erwartung (Überschrift "IPMS") unverändert. Regressionstest der Startseite, prüft kein Kriterium; REQ-002, 1 prüft T13 (keine Abschwächung)
- [x] T18: `tests/acceptance/start-abbruch.spec.ts`: zweiter Server als Kindprozess mit leerer DB und (a) ohne `IPMS_ADMIN_EMAIL`, (b) mit ungültiger E-Mail, (c) mit 11-stelligem Startpasswort, (d) mit vergebener E-Mail: Exit-Code ≠ 0 innerhalb der Frist, `stderr` nennt den Wert, Startpasswort kommt in keiner Ausgabe vor (REQ-005, 4 bis 7 und 16)
- [x] T19: `tests/acceptance/db-ausfall.spec.ts`: zweiter Server mit eigener DB, Benutzer angemeldet, dann DB für neue Verbindungen gesperrt: geschützte Seite zeigt die deutsche Fehlerseite, Anmeldeformular zeigt "derzeit nicht möglich", `GET /api/sitzung` → 503; nach Freigabe sind Benutzer- und Sitzungsdaten unverändert (REQ-001, 8)

### Eigenschaften (fast-check, reine Funktionen)
- [x] T20: `tests/unit/auth/roles.property.test.ts`: E1 (REQ-003, 1 bis 3)
- [x] T21: `tests/unit/auth/lockout.property.test.ts`: E2 gegen Referenzmodell (REQ-001, 3 und 4)
- [x] T22: `tests/unit/auth/session.property.test.ts`: E3 (REQ-001, 6 und 7)
- [x] T23: `tests/unit/auth/validation.property.test.ts`: E4 und Idempotenz von `normalizeEmail` (REQ-004, 2 und 3; REQ-005, 6 und 13)
- [x] T24: `tests/unit/auth/password.property.test.ts`: E5, `numRuns` ≤ 25 (REQ-004, 1; REQ-005, 12 und 14)
- [x] T25: `tests/unit/auth/startup-config.property.test.ts`: E6 und E9 (REQ-005, 1 bis 8)

### Unit (Fehlerfälle und Grenzwerte)
- [x] T26: `validation.test.ts`: E-Mail mit 254/255 Zeichen, ohne `@`, mit Leerzeichen, leer; Passwort 11/12 Codepoints, Emoji, Leerzeichen am Rand zählen mit; `parseRole` mit unbekannten Werten und Nicht-Strings (REQ-004, 1 bis 3 und 8; REQ-005, 5 und 6)
- [x] T27: `startup-config.test.ts`: jeder Fehlertext aus design.md genau, beide fehlend in einer Meldung, E-Mail nur aus Leerzeichen gilt als fehlend; `shouldRunStartup` mit `NEXT_PHASE = 'phase-production-build'` → falsch, mit `NEXT_RUNTIME = 'edge'` → falsch, sonst wahr (REQ-005, 4 bis 6)
- [x] T28: `lockout.test.ts`: 4. und 5. Fehlversuch, Versuch genau bei `lockedUntil`, Versuche während der Sperre verlängern sie nicht, Erfolg setzt zurück (REQ-001, 3 und 4)
- [x] T29: `session.test.ts` und `password.test.ts`: `isWellFormedToken` (42/43/44 Zeichen, fremde Zeichen); `verifyPassword` mit unbekanntem Hash-Format → `false`; `verifyDummy` immer `false` (REQ-001, 2; REQ-002, 1)
- [x] T30: `tests/unit/db/errors.test.ts`: Klassifizierung als `DatabaseUnavailableError` (`ECONNREFUSED`, SQLSTATE `08…`, `57P…`) gegenüber anderen Fehlern; URL im Fehlertext ohne Passwortteil (REQ-001, 8)

## 2. Umsetzung (grün)
- [x] I1: `db/migrations/0001_auth.sql`, `src/lib/db/pool.ts` (inkl. `DatabaseUnavailableError`), `src/lib/db/migrate.ts` → T1, T11, T30 (REQ-001, 8; REQ-004, 2; REQ-005, 1)
- [x] I2: `src/lib/auth/roles.ts` (`authorize`, `ROLLEN_ALLE`, `ROLLEN_ADMIN`) → T20 (REQ-003, 1 bis 3)
- [x] I3: `src/lib/auth/validation.ts` und `messages.ts` → T23, T26 (REQ-004, 1 bis 3 und 8; REQ-005, 5, 6, 13)
- [x] I4: `src/lib/auth/password.ts` → T24, T29 (REQ-001, 2; REQ-005, 12, 14)
- [x] I5: `src/lib/auth/lockout.ts` → T21, T28 (REQ-001, 3 und 4)
- [x] I6: `src/lib/auth/session.ts` → T6, T22, T29 (REQ-001, 5 bis 7; REQ-002, 1)
- [x] I7: `src/lib/auth/login.ts` → T5, T10 (REQ-001, 1 bis 4 und 8; REQ-004, 6; REQ-005, 9, 15)
- [x] I8: `src/lib/auth/access.ts` → T7 (REQ-002, 1 und 2; REQ-003; REQ-005, 10, 11)
- [x] I9: `src/lib/auth/users.ts` (Anlegen, Rolle, Deaktivieren, Liste) → T8, T12 (REQ-003, 1 bis 3; REQ-004, 1 bis 5, 7, 8)
- [x] I10: `changeInitialPassword` in `users.ts` → T9 (REQ-003, 1; REQ-004, 7; REQ-005, 10 bis 15)
- [x] I11: `src/lib/startup.ts` (`shouldRunStartup`, `readAdminConfig`, `startup`, Warnung bei `IPMS_COOKIE_SECURE=false`) → T4, T25, T27 (REQ-005, 1 bis 8 und 16)
- [x] I12: `src/instrumentation.ts` (über `shouldRunStartup`, Meldung und `process.exit(1)`); `make build` ohne DB und ohne Admin-Konfiguration läuft durch (REQ-005, 1 bis 8 und 16)
- [x] I13: `src/app/_auth/cookie.ts`, `require-role.ts` (inkl. 503 bei `DatabaseUnavailableError`), `abmelden.ts` mit `requireRole(ROLLEN_ALLE, {allowPendingPasswordChange: true})` (REQ-001, 5 und 8; REQ-002; REQ-003, 3; REQ-005, 10, 11)
- [x] I14: `src/proxy.ts` mit Matcher, öffentlicher Pfad nur `/anmeldung` (REQ-002, 1 und 2)
- [x] I15: `src/app/error.tsx` und `src/app/global-error.tsx` mit deutscher Meldung (REQ-001, 8)
- [x] I16: `src/app/anmeldung/` (Seite mit Weiterleitung bei gültiger Sitzung, Formular, Action `anmelden` mit Meldung "derzeit nicht möglich"; alte Sitzung löschen und Cookie ersetzen) → T3, T13 (REQ-001, 1 bis 4 und 8; REQ-004, 6; REQ-005, 9, 10)
- [x] I17: `src/app/passwort-aendern/` (Seite mit Abmelden, Action) → T14 (REQ-005, 9 bis 15)
- [x] I18: `src/app/(geschuetzt)/layout.tsx` (`requireRole`, Kopf mit Benutzer, Abmelden, Link "Benutzer" für Admins); `src/app/page.tsx` nach `src/app/(geschuetzt)/page.tsx` verschieben, mit `requireRole(ROLLEN_ALLE)` → T13, T17 (REQ-001, 5; REQ-002, 1; REQ-005, 10)
- [x] I19: `src/app/(geschuetzt)/benutzer/` (Liste, Anlegen, Rolle ändern, Deaktivieren) und `src/app/(geschuetzt)/keine-berechtigung/` → T15, T16 (REQ-003; REQ-004, 1 bis 8)
- [x] I20: `src/app/api/sitzung/route.ts` → T3 (REQ-002, 2; REQ-005, 11)
- [x] I21: `next.config.ts`: `outputFileTracingIncludes` für `db/migrations/**`, Header `frame-ancestors 'none'` und `X-Frame-Options: DENY` → T3, T18, T19 (Infrastruktur und Sicherheit, ADR 0003)
- [x] I22: `.github/workflows/ci.yml`: Service `postgres:17` mit Healthcheck und `POSTGRES_HOST_AUTH_METHOD: trust`, `IPMS_TEST_DATABASE_URL` im Job `check` (Infrastruktur, ADR 0002)
- [x] I23: T2 grün (alle Seiten, Layouts, Actions, Routen geprüft) und Coverage `src/lib/**` ≥ 80 % (REQ-002; REQ-003, 3)

## 3. Abschluss
- [x] Status von REQ-001 bis REQ-005 in spec.md auf `active`, Änderungshistorie ergänzt
- [x] README: lokaler Start mit `make db-up`, benötigte Umgebungsvariablen, Betriebsregel Reverse Proxy (`Host`/`X-Forwarded-Host` vom Proxy gesetzt, Anwendung nur über den Proxy erreichbar)
- [x] `make check` grün

## Abdeckung der Kriterien
| REQ | Kriterium → Tests |
|---|---|
| REQ-001 | 1: T3, T5, T13 · 2: T5, T13, T29 · 3: T1, T5, T13, T21, T28 · 4: T5, T13, T21, T28 · 5: T3, T6, T13 · 6: T6, T22 · 7: T6, T13, T22 · 8: T10, T19, T30 |
| REQ-002 | 1: T2, T6, T7, T13 · 2: T2, T3, T7, T15 |
| REQ-003 | 1: T2, T7, T8, T9, T15, T20 · 2: T7, T8, T15, T20 · 3: T2, T8, T15, T20 |
| REQ-004 | 1: T8, T16, T26 · 2: T1, T8, T12, T16, T23 · 3: T8, T16, T23, T26 · 4: T8, T12, T16 · 5: T8, T16 · 6: T5, T16 · 7: T8, T9, T16 · 8: T8, T16, T26 |
| REQ-006 bis REQ-009 | Aufgaben und Tests im Abschnitt "Kontosicherheit" in `design.md`; jeder Testname nennt ID und Kriterium |
| REQ-005 | 1: T1, T4, T11, T25 · 2: T4 · 3: T4 · 4: T4, T18, T27 · 5: T4, T18, T26, T27 · 6: T4, T18, T23, T26, T27 · 7: T4, T18, T25 · 8: T4 · 9: T5, T14, T16 · 10: T2, T7, T9, T14, T16 · 11: T2, T3, T7, T9, T14 · 12: T9, T14, T16, T24 · 13: T9, T14, T16, T23 · 14: T9, T14, T24 · 15: T5, T9, T14 · 16: T4, T18 |

Sicherheitsmaßnahmen ohne eigenes Kriterium: Ersetzen von Cookie und alter Sitzung bei der Anmeldung (T3), Header gegen Clickjacking (T3), Warnung bei `IPMS_COOKIE_SECURE=false` (T4), kein Passwort im Protokoll bei Anmeldefehlern (T5, T10; Überschneidung REQ-090, 2).
