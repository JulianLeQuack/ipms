# 0005: Audit-Log als unveränderliche Tabelle, Eintrag in der Transaktion der Änderung

- Status: vorgeschlagen
- Datum: 2026-12-11
- Betrifft: REQ-010, REQ-011, REQ-012, REQ-013, REQ-102, REQ-103, REQ-104 (und alle späteren Fachdaten-Features)

## Kontext
Artikel 12 verlangt, dass jede Änderung an Akten, Fristen, Beteiligten und Dokumenten mit Benutzer, Zeitpunkt, altem und neuem Wert protokolliert wird und das Protokoll nur lesbar ist. REQ-010, 2 verlangt, dass Änderung und Eintrag nur gemeinsam gelingen; REQ-011 verlangt, dass niemand über die Anwendung Einträge ändert oder löscht. Das Audit-Log entsteht vor den Fachdaten (Bauplan Schritt 2) und legt damit eine Regel fest, an die sich alle späteren Features halten müssen. Deshalb ist es eine Architekturentscheidung und nicht nur ein Feature-Design.

Betrachtete Optionen:
1. **Eine Tabelle `audit_log` in PostgreSQL, Eintrag per Funktion in der Transaktion des Aufrufers, Unveränderlichkeit per Trigger.**
2. Datenbank-Trigger auf jeder Fachdatentabelle, die den Eintrag selbst erzeugen: Benutzer und Zeitpunkt müssten über Sitzungsvariablen in die Datenbank gereicht werden, Feldnamen und Anzeigewerte (Datum TT.MM.JJJJ, Rollentitel) entstünden in SQL statt im Code; Anmeldeereignisse passen nicht in dieses Muster. Mehr Magie, schwerer zu testen.
3. Protokoll als Datei (Append-only-Log): Änderung und Eintrag lassen sich nicht gemeinsam festschreiben (REQ-010, 2); Filtern und Paginieren müssten nachgebaut werden.
4. Eigene Datenbankrolle nur mit `INSERT`/`SELECT` auf `audit_log`: stärker gegen Fehler in der Anwendung, aber zweite Verbindung bzw. Rollenverwaltung in Betrieb, Migrationen und Tests. Für den in der Spec verlangten Schutz (Änderungen über die Anwendung, REQ-011) nicht nötig; Schutz gegen direkten Datenbankzugriff ist ausdrücklich nicht Teil des Features.

## Entscheidung
- Tabelle `audit_log` (Migration `0002_audit.sql`). Ein Statement-Trigger `BEFORE UPDATE OR DELETE OR TRUNCATE` lehnt jede Änderung mit SQLSTATE `IP011` ab. `INSERT` und `SELECT` bleiben erlaubt.
- Die Anwendung bietet keine Funktion zum Ändern oder Löschen von Einträgen. Ein Vertragstest durchsucht `src/**` nach `UPDATE`, `DELETE`, `TRUNCATE`, `ALTER` oder `DROP` auf `audit_log`.
- Geschrieben wird ausschließlich über `recordAudit` bzw. `recordChange` aus `src/lib/audit/record.ts`. Beide bekommen den Datenbank-Client des Aufrufers und laufen in dessen Transaktion; scheitert der Eintrag, scheitert die Änderung (Rollback durch `withTransaction`).
- **Regeln für jedes Fachdaten-Feature** (verbindlich, im Review geprüft):
  1. `recordChange` in derselben Transaktion wie die Änderung aufrufen.
  2. Den Zustand vor der Änderung unter `SELECT … FOR UPDATE` lesen (REQ-010, 8).
  3. Felder mit ihrer deutschen Bezeichnung und Werte als Anzeigetext übergeben (Datum `TT.MM.JJJJ`, Art. 13 und 14); keine Passwörter, Hashes oder Tokens.
  4. Untergeordnete Objekte einer Akte (Fristen, Jahresgebühren, Dokumente, Zuordnungen) geben die Akte als übergeordnetes Objekt an (REQ-104, 8); Stammdaten von Beteiligten nicht (REQ-104, 9).
  5. `AuditWriteError` außerhalb der Transaktion in die Meldung `MELDUNG_AUDIT.nichtProtokolliert` übersetzen.
  6. Die Historie über `readObjectHistory` mit einer eigenen Typbeschreibung (Rollen, Existenzprüfung) anbieten.
- Zeitpunkt liefert die Anwendung (`now: Date`, wie ADR 0003), Benutzer kommt aus der serverseitig aufgelösten Sitzung; Formularwerte werden dafür nie verwendet.
- Keine neue Abhängigkeit.

## Konsequenzen
- Unveränderlichkeit gilt auch für Fehler in künftigem Anwendungscode und für SQL-Injection ohne DDL-Rechte. Der Eigentümer der Tabelle (die Datenbankrolle der Anwendung) kann den Trigger per DDL entfernen; das ist Restrisiko und laut Spec nicht Teil des Features.
- Tests, die Daten zurücksetzen, müssen `audit_log` mit abgeschalteten Triggern leeren (nur in `tests/support`, als Superuser der Testdatenbank). Der Vertragstest prüft die Trigger im Normalbetrieb.
- Benutzerkonten dürfen nicht mehr gelöscht werden, sobald es Einträge zu ihnen gibt (Fremdschlüssel ohne Kaskade). Die Anwendung löscht ohnehin keine Benutzer.
- Jede fehlgeschlagene Anmeldung schreibt eine Zeile, auch ohne Anmeldung. Wachstum ist durch die scrypt-Prüfung pro Versuch begrenzt; Aufbewahrung und Löschkonzept sind nicht Teil der Spec.
- Eine einzige Verweis-Spalte auf das übergeordnete Objekt: Soll ein Eintrag später in zwei Historien erscheinen (z. B. Zuordnung Akte–Beteiligter auch beim Beteiligten), braucht es eine neue Migration und eine Ergänzung dieses ADR.
