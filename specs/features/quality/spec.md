# Feature: Qualitätsanforderungen

## Ziel
Vertraulichkeit, deutsche Oberfläche und Robustheit sind messbar festgelegt.

## Nutzergeschichten
- Als Betreiber möchte ich, dass die Anwendung vertrauliche Daten schützt.

## Requirements

### REQ-090: Passwörter sicher speichern
Status: draft

Passwörter liegen nie im Klartext in Datenbank oder Protokollen.

Akzeptanzkriterien:
1. Das System SOLL Passwörter ausschließlich als Hash mit Salt speichern.
2. FALLS ein Fehler beim Anmelden protokolliert wird, DANN SOLL das System kein Passwort in das Protokoll schreiben.

### REQ-091: Deutsche Oberfläche
Status: draft

Alle Texte und Datumsangaben sind Deutsch.

Akzeptanzkriterien:
1. Das System SOLL Datumsangaben im Format TT.MM.JJJJ darstellen.
2. FALLS ein Fehler auftritt, DANN SOLL das System eine deutsche, verständliche Meldung zeigen.

### REQ-092: Antwortzeit
Status: draft

Listen bleiben bei realistischem Datenumfang schnell.

Akzeptanzkriterien:
1. WENN ein Benutzer bei 10.000 Akten eine Liste oder Suche aufruft, DANN SOLL das System in höchstens zwei Sekunden antworten.
2. FALLS eine Liste mehr als 50 Einträge hat, DANN SOLL das System sie seitenweise darstellen.

## Nicht Teil dieses Features
- Barrierefreiheit nach WCAG (später)
- Mehrsprachigkeit

## Offene Fragen
- [KLÄREN: Sind die Antwortzeit und der Datenumfang so realistisch (10.000 Akten)?]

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
