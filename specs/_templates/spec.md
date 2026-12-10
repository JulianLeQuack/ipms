# Feature: <Name>

## Ziel
<Welches Nutzerproblem löst das Feature, und woran merkt man, dass es gelöst ist? Keine Technik.>

## Nutzergeschichten
- Als <Rolle> möchte ich <Ziel>, damit <Nutzen>.

## Requirements

### REQ-000: <Titel>
Status: draft

<Beschreibung in 1 bis 3 Sätzen, beobachtbares Verhalten.>

Akzeptanzkriterien:
1. WENN <Auslöser>, DANN SOLL das System <Reaktion>.
2. FALLS <ungültige Eingabe / Fehler / Grenzfall>, DANN SOLL das System <Reaktion>.

## Nicht Teil dieses Features
<Was bewusst ausgeschlossen ist.>

## Offene Fragen
<Alle `[KLÄREN: …]`-Punkte, bis sie beantwortet sind.>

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
