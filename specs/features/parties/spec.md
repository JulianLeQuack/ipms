# Feature: Beteiligte

## Ziel
Anmelder, Erfinder, Vertreter und Mandanten werden einmal erfasst und in Akten wiederverwendet. Gelöst, wenn eine Person oder Firma nur einmal existiert und in beliebig vielen Akten vorkommt.

## Nutzergeschichten
- Als Bearbeiter möchte ich Beteiligte mit Adresse anlegen, damit ich sie in Akten verknüpfen kann.
- Als Bearbeiter möchte ich alle Akten eines Beteiligten sehen.

## Requirements

### REQ-020: Beteiligte anlegen und ändern
Status: draft

Ein Beteiligter ist eine natürliche Person oder Organisation mit Name, Anschrift, Land und optional E-Mail.

Akzeptanzkriterien:
1. WENN ein Bearbeiter einen Beteiligten mit Name, Art und Land anlegt, DANN SOLL das System ihn speichern.
2. FALLS der Name leer ist oder das Land kein gültiger ISO-Ländercode ist, DANN SOLL das System das Speichern ablehnen.
3. FALLS die E-Mail-Adresse ein ungültiges Format hat, DANN SOLL das System das Speichern ablehnen.

### REQ-021: Beteiligte suchen
Status: draft

Beteiligte lassen sich nach Name finden.

Akzeptanzkriterien:
1. WENN ein Benutzer einen Suchbegriff eingibt, DANN SOLL das System Beteiligte zeigen, deren Name den Begriff enthält, ohne Beachtung der Groß- und Kleinschreibung.
2. FALLS kein Beteiligter passt, DANN SOLL das System eine leere Trefferliste mit Hinweis zeigen.

### REQ-022: Beteiligte löschen
Status: draft

Ein Beteiligter, der in Akten verwendet wird, darf nicht gelöscht werden.

Akzeptanzkriterien:
1. FALLS ein Beteiligter mit mindestens einer Akte verknüpft ist, DANN SOLL das System das Löschen ablehnen und die Akten nennen.
2. WENN ein Beteiligter ohne Verknüpfung gelöscht wird, DANN SOLL das System ihn entfernen.

## Nicht Teil dieses Features
- Dublettenzusammenführung
- Import aus Fremdsystemen

## Offene Fragen
- [KLÄREN: Brauchen Beteiligte Kundennummern oder Aktenzeichen des Mandanten?]
- [KLÄREN: Sollen Adressen mehrere Anschriften pro Beteiligtem erlauben?]

## Prüfliste vor der Freigabe
- [ ] Keine `[KLÄREN: …]` mehr offen
- [ ] Jedes Kriterium ist ein einzelner, testbarer SOLL-Satz
- [ ] Fehlerfälle und Grenzwerte sind abgedeckt
- [ ] Keine Technik in dieser Datei (gehört in design.md)
- [ ] Keine spekulativen Funktionen
- [ ] Erfolg ist messbar

## Änderungshistorie
| Datum | Änderung | REQ / BUG | PR |
|-------|----------|-----------|----|
| 2026-12-10 | Entwurf beim Einrichten | alle | Setup-PR |
