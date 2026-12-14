# Feature: Beteiligte

## Ziel
Anmelder, Erfinder, Vertreter und Mandanten werden einmal erfasst und in Akten wiederverwendet. Gelöst, wenn eine Person oder Firma nur einmal existiert und in beliebig vielen Akten vorkommt.

## Nutzergeschichten
- Als Bearbeiter möchte ich Beteiligte mit Adresse anlegen, damit ich sie in Akten verknüpfen kann.
- Als Bearbeiter möchte ich alle Akten eines Beteiligten sehen.

## Requirements

### REQ-020: Beteiligte anlegen und ändern
Status: active

Ein Beteiligter ist eine natürliche Person oder Organisation mit Name, Anschrift, Land und optional E-Mail. Anlegen, ändern und löschen dürfen Admin und Bearbeiter; die Rolle Lesen sieht Beteiligte nur.

Akzeptanzkriterien:
1. WENN ein Bearbeiter einen Beteiligten mit Name, Art (Person oder Organisation) und Land anlegt, DANN SOLL das System ihn speichern.
2. FALLS der Name leer ist oder länger als 200 Zeichen, oder das Land kein gültiger ISO-Ländercode (ISO 3166-1, zwei Buchstaben) ist, oder die Art unbekannt ist, DANN SOLL das System das Speichern ablehnen.
3. FALLS die E-Mail-Adresse ein ungültiges Format hat, DANN SOLL das System das Speichern ablehnen.
4. WENN ein Bearbeiter die Daten eines Beteiligten ändert und gültig speichert, DANN SOLL das System die neuen Werte übernehmen.
5. FALLS der zu ändernde Beteiligte nicht (mehr) existiert, DANN SOLL das System die Änderung mit einem Hinweis ablehnen.
6. FALLS ein Benutzer mit der Rolle Lesen einen Beteiligten anlegt, ändert oder löscht, DANN SOLL das System dies serverseitig ablehnen.
7. WENN ein Beteiligter angelegt, geändert oder gelöscht wird, DANN SOLL das System dies mit Benutzer, Zeitpunkt sowie altem und neuem Wert protokollieren (Audit-Log, REQ-010).
8. FALLS der Protokolleintrag nicht gespeichert werden kann, DANN SOLL das System die Änderung nicht speichern.

Annahme: Die Anschrift ist ein optionaler Freitext (höchstens 500 Zeichen). Name, Anschrift und E-Mail werden an den Rändern von Leerraum befreit. Ein Beteiligter hat genau eine Anschrift und keine Kundennummer.

### REQ-021: Beteiligte suchen
Status: active

Beteiligte lassen sich nach Name finden. Alle angemeldeten Rollen dürfen suchen.

Akzeptanzkriterien:
1. WENN ein Benutzer einen Suchbegriff eingibt, DANN SOLL das System Beteiligte zeigen, deren Name den Begriff enthält, ohne Beachtung der Groß- und Kleinschreibung, nach Name sortiert.
2. FALLS kein Beteiligter passt, DANN SOLL das System eine leere Trefferliste mit Hinweis zeigen.
3. WENN der Suchbegriff leer ist, DANN SOLL das System alle Beteiligten zeigen.
4. WENN der Suchbegriff die Zeichen `%`, `_` oder `\` enthält, DANN SOLL das System sie als gewöhnlichen Text behandeln.

### REQ-022: Beteiligte löschen
Status: active

Akzeptanzkriterien:
1. WENN ein Bearbeiter einen Beteiligten löscht, der in keiner Akte verwendet wird, DANN SOLL das System ihn entfernen.
2. FALLS der zu löschende Beteiligte nicht (mehr) existiert, DANN SOLL das System dies mit einem Hinweis melden und nichts ändern.

### REQ-023: Löschschutz bei Verknüpfung mit Akten
Status: active

Die Verknüpfung entsteht in den Akten (`cases/spec.md`, REQ-032).

Akzeptanzkriterien:
1. FALLS ein Beteiligter mit mindestens einer Akte verknüpft ist, DANN SOLL das System das Löschen ablehnen und die Akten nennen.
2. WENN ein Benutzer einen Beteiligten ansieht, DANN SOLL das System alle Akten zeigen, in denen er vorkommt.
3. FALLS ein Beteiligter gleichzeitig verknüpft und gelöscht wird, DANN SOLL das System das Löschen ablehnen und nichts löschen.

## Nicht Teil dieses Features
- Dublettenzusammenführung
- Import aus Fremdsystemen
- Kundennummern oder Aktenzeichen des Mandanten, mehrere Anschriften pro Beteiligtem (Annahme, bei Bedarf später)

## Bedrohungsbetrachtung
Namen und Adressen sind personenbezogene Daten und vertraulich (Art. 11): Alle Seiten und Aktionen prüfen Anmeldung und Rolle auf dem Server. Eingaben werden validiert, die Suche läuft über Parameter (kein SQL aus Eingaben), Ausgaben werden von React maskiert.

## Änderungshistorie
| Datum | Änderung | REQ / BUG | PR |
|-------|----------|-----------|----|
| 2026-12-10 | Entwurf beim Einrichten | alle | Setup-PR |
| 2026-12-14 | REQ-020 bis 022 umgesetzt, Rollen, Protokoll und Annahmen ergänzt; Löschschutz und Aktenliste als REQ-023 abgetrennt (braucht Akten); offene Fragen als Annahmen entschieden | REQ-020 bis 023 | dieser PR |
| 2026-12-14 | REQ-023 umgesetzt (Löschschutz, Aktenliste je Beteiligtem) | REQ-023 | dieser PR |
