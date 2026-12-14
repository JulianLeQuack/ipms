# Design: <Feature>

Umsetzt: REQ-…

## Ansatz
<Wie das Feature umgesetzt wird, betroffene Module, Datenfluss. So knapp wie möglich.>

## Schnittstellen und Verträge
<Öffentliche Funktionen, Endpunkte, Kommandos, Ereignisse mit Ein- und Ausgaben. Hierfür werden zuerst Vertragstests geschrieben.>

## Datenmodell
<Strukturen, Validierungsregeln, Persistenz, Migrationen.>

## Fehlerbehandlung
| Fehlerfall | Erkennung | Reaktion | REQ |
|---|---|---|---|

## Sicherheit
<Eingaben von außen, Vertrauensgrenzen, schützenswerte Daten, Berechtigungen, mögliche Missbrauchsfälle und Gegenmaßnahmen. "Keine Eingaben von außen" ist eine gültige Antwort.>

## Test-Eigenschaften
<Regeln, die für alle gültigen Eingaben gelten und eigenschaftsbasiert getestet werden, z. B. "Für jede Liste von Aufgaben gilt: Anlegen und Löschen derselben Aufgabe ergibt die Ausgangsliste." Mit REQ-Verweis.>

## Verfassungs-Check
- [ ] Einfachheit (Art. 7): keine neue Abstraktion oder Laufzeit-Abhängigkeit ohne Begründung
- [ ] Echt vor Attrappe (Art. 6): Mocks nur, wo begründet
- [ ] Sicher als Standard (Art. 8): Bedrohungsbetrachtung oben
- [ ] Ehrlich scheitern (Art. 9): Fehlerfälle oben vollständig

## Abweichungen
<Leer, oder: welcher Artikel, warum, welche einfachere Alternative verworfen wurde.>
