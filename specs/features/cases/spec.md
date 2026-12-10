# Feature: Schutzrechtsakten und Familien

## Ziel
Alle Schutzrechte einer Organisation sind als Akten mit Typ, Land, Status und Aktenzeichen erfasst und zu Familien verknüpfbar. Gelöst, wenn eine Akte samt Familie, Beteiligten und Status in drei Klicks gefunden ist.

## Nutzergeschichten
- Als Bearbeiter möchte ich eine Akte mit Typ, Land, Anmelde- und Aktenzeichen anlegen.
- Als Bearbeiter möchte ich Akten einer Erfindung oder Marke zu einer Familie bündeln.
- Als Benutzer möchte ich Akten nach Aktenzeichen, Titel, Land und Status suchen.

## Requirements

### REQ-030: Akte anlegen und ändern
Status: draft

Eine Akte hat interne Nummer, Typ (Patent, Marke, Gebrauchsmuster, Design), Titel, Land, Status und optional Anmelde-, Veröffentlichungs- und Erteilungsdaten.

Akzeptanzkriterien:
1. WENN ein Bearbeiter eine Akte mit Typ, Titel und Land anlegt, DANN SOLL das System sie mit eindeutiger interner Nummer speichern.
2. FALLS Typ, Titel oder Land fehlen, DANN SOLL das System das Speichern ablehnen.
3. FALLS das Veröffentlichungsdatum vor dem Anmeldedatum liegt, DANN SOLL das System das Speichern ablehnen.
4. FALLS ein amtliches Aktenzeichen im selben Land bereits vergeben ist, DANN SOLL das System das Speichern ablehnen.

### REQ-031: Status einer Akte
Status: draft

Der Status folgt einer festen Liste: in Vorbereitung, angemeldet, erteilt bzw. eingetragen, abgelehnt, zurückgenommen, erloschen.

Akzeptanzkriterien:
1. WENN ein Bearbeiter den Status ändert, DANN SOLL das System den neuen Status mit Datum speichern.
2. FALLS der Status einer erloschenen Akte auf angemeldet gesetzt wird, DANN SOLL das System dies ablehnen.

### REQ-032: Beteiligte an Akten
Status: draft

Akten verweisen mit einer Rolle (Anmelder, Erfinder, Vertreter, Mandant) auf Beteiligte.

Akzeptanzkriterien:
1. WENN ein Bearbeiter einen Beteiligten mit Rolle zu einer Akte hinzufügt, DANN SOLL das System die Verknüpfung speichern.
2. FALLS dieselbe Kombination aus Beteiligtem und Rolle bereits in der Akte existiert, DANN SOLL das System sie ablehnen.
3. FALLS eine Akte keinen Anmelder hat, DANN SOLL das System den Status angemeldet verweigern.

### REQ-033: Familien
Status: draft

Akten lassen sich zu einer Familie zusammenfassen (z. B. Prioritätsanmeldung und Auslandsanmeldungen).

Akzeptanzkriterien:
1. WENN ein Bearbeiter eine Akte einer Familie zuordnet, DANN SOLL das System alle Akten der Familie in der Aktenansicht anzeigen.
2. FALLS eine Akte bereits einer anderen Familie angehört, DANN SOLL das System die Zuordnung ablehnen, bis sie dort entfernt wurde.

### REQ-034: Akten suchen und filtern
Status: draft

Die Aktenliste ist nach Text, Typ, Land und Status filterbar.

Akzeptanzkriterien:
1. WENN ein Benutzer einen Suchbegriff eingibt, DANN SOLL das System Akten zeigen, deren Titel, interne Nummer oder amtliches Aktenzeichen den Begriff enthält.
2. FALLS kein Treffer vorliegt, DANN SOLL das System eine leere Liste mit Hinweis zeigen.

## Nicht Teil dieses Features
- Automatische Übernahme von Amtsdaten
- Priorität und Unterlagen im Detail (Prioritätsansprüche)
- Kosten und Rechnungen

## Offene Fragen
- [KLÄREN: Soll es eine eigene Akte-Art für Marken mit Klassen (Nizza) geben oder genügt ein Textfeld?]
- [KLÄREN: Wie sieht das Schema der internen Nummer aus (Vorschlag: Jahr plus laufende Nummer)?]
- [KLÄREN: Sind Teilanmeldungen und Abzweigungen in der ersten Version nötig?]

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
