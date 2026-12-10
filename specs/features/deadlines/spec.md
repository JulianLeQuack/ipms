# Feature: Fristen und Jahresgebühren

## Ziel
Alle Fristen und Jahresgebühren einer Akte sind erfasst und in einer Fälligkeitsliste sichtbar. Gelöst, wenn keine offene Frist der nächsten 90 Tage fehlt und überfällige Fristen auffallen.

## Nutzergeschichten
- Als Bearbeiter möchte ich Fristen und Jahresgebühren an einer Akte erfassen und als erledigt markieren.
- Als Bearbeiter möchte ich eine Liste aller fälligen Fristen sehen.
- Als Admin möchte ich überfällige Fristen sofort erkennen.

## Requirements

### REQ-040: Fristen erfassen
Status: draft

Eine Frist hat Art (z. B. Erwiderung, Zahlung, Jahresgebühr, Sonstige), Fälligkeitsdatum, Beschreibung und Status offen oder erledigt.

Akzeptanzkriterien:
1. WENN ein Bearbeiter eine Frist mit Art und Fälligkeitsdatum an einer Akte anlegt, DANN SOLL das System sie speichern.
2. FALLS das Fälligkeitsdatum fehlt oder kein gültiges Datum ist, DANN SOLL das System das Speichern ablehnen.
3. WENN eine Frist als erledigt markiert wird, DANN SOLL das System das Erledigungsdatum und den Benutzer speichern.

### REQ-041: Jahresgebühren
Status: draft

Jahresgebühren sind Fristen der Art Jahresgebühr mit Jahr, Betrag und Währung, manuell erfasst.

Akzeptanzkriterien:
1. WENN ein Bearbeiter eine Jahresgebühr mit Gebührenjahr, Betrag und Fälligkeit erfasst, DANN SOLL das System sie speichern.
2. FALLS der Betrag negativ ist oder die Währung kein gültiger ISO-Code ist, DANN SOLL das System das Speichern ablehnen.
3. FALLS für dieselbe Akte das Gebührenjahr bereits erfasst ist, DANN SOLL das System das Speichern ablehnen.

### REQ-042: Fälligkeitsliste
Status: draft

Eine Liste zeigt offene Fristen aller Akten nach Fälligkeit aufsteigend.

Akzeptanzkriterien:
1. WENN ein Benutzer die Fälligkeitsliste öffnet, DANN SOLL das System offene Fristen der nächsten 90 Tage und alle überfälligen nach Datum aufsteigend zeigen.
2. WENN ein Benutzer nach Art, Land oder Akte filtert, DANN SOLL das System nur passende Fristen zeigen.
3. SOLANGE eine offene Frist überfällig ist, SOLL das System sie in der Liste und an der Akte deutlich als überfällig kennzeichnen.

### REQ-043: Erinnerungen in der App
Status: draft

Fristen, die in 14 Tagen oder früher fällig sind, werden nach der Anmeldung hervorgehoben.

Akzeptanzkriterien:
1. WENN sich ein Benutzer anmeldet, DANN SOLL das System die Anzahl überfälliger und in 14 Tagen fälliger Fristen auf der Startseite zeigen.
2. FALLS keine Fristen anstehen, DANN SOLL das System dies ausdrücklich so anzeigen.

## Nicht Teil dieses Features
- E-Mail-Erinnerungen
- Automatische Fristberechnung aus Anmeldedaten oder Ländergesetzen
- Gebührenberechnung je Land

## Offene Fragen
- [KLÄREN: Wie werden Fristen einer Person zugeordnet (verantwortlicher Bearbeiter pro Akte oder Frist)?]
- [KLÄREN: Sollen Fristen eine interne und eine amtliche Frist unterscheiden (Vorschlag: ja, Vorfrist)?]
- [KLÄREN: Welche Zeitzone gilt für 'heute' (Vorschlag: Europe/Berlin)?]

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
