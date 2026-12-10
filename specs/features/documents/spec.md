# Feature: Dokumente pro Akte

## Ziel
Dokumente wie Anmeldeunterlagen, Amtsbescheide und Korrespondenz hängen an der Akte. Gelöst, wenn ein Bearbeiter eine Datei hochlädt und jeder berechtigte Benutzer sie herunterladen kann.

## Nutzergeschichten
- Als Bearbeiter möchte ich Dokumente an eine Akte hängen.
- Als Benutzer möchte ich Dokumente einer Akte ansehen und herunterladen.

## Requirements

### REQ-050: Dokument hochladen
Status: draft

Eine Datei mit Titel und Kategorie wird an eine Akte gehängt.

Akzeptanzkriterien:
1. WENN ein Bearbeiter eine Datei mit Titel hochlädt, DANN SOLL das System sie speichern und in der Aktenansicht auflisten.
2. FALLS die Datei größer als 25 MB ist, DANN SOLL das System sie ablehnen.
3. FALLS der Dateityp nicht zu den erlaubten gehört (PDF, Word, Excel, Bilder, Text), DANN SOLL das System sie ablehnen.
4. FALLS das Speichern der Datei fehlschlägt, DANN SOLL das System keinen Eintrag in der Akte anlegen.

### REQ-051: Dokument herunterladen
Status: draft

Berechtigte laden Dokumente mit ursprünglichem Dateinamen herunter.

Akzeptanzkriterien:
1. WENN ein angemeldeter Benutzer ein Dokument anfordert, DANN SOLL das System die Datei mit ursprünglichem Namen ausliefern.
2. FALLS ein nicht angemeldeter Besucher die Adresse eines Dokuments aufruft, DANN SOLL das System dies ablehnen.
3. FALLS das Dokument nicht existiert, DANN SOLL das System eine verständliche Fehlermeldung zeigen.

### REQ-052: Dokument löschen
Status: draft

Bearbeiter dürfen Dokumente entfernen; der Vorgang wird protokolliert.

Akzeptanzkriterien:
1. WENN ein Bearbeiter ein Dokument löscht, DANN SOLL das System es aus der Akte entfernen und den Vorgang im Protokoll vermerken.
2. FALLS ein Benutzer mit Rolle Lesen löschen will, DANN SOLL das System dies ablehnen.

## Nicht Teil dieses Features
- Versionierung von Dokumenten
- Volltextsuche in Dokumenten
- Vorschau im Browser
- Virenscan

## Offene Fragen
- [KLÄREN: Wie lange und wo werden Dokumente aufbewahrt (Vorschlag: Docker-Volume, Backup durch den Betreiber)?]
- [KLÄREN: Soll Löschen endgültig sein oder zunächst in einen Papierkorb (Vorschlag: endgültig, mit Protokoll)?]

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
