# Feature: Dokumente pro Akte

## Ziel
Dokumente wie Anmeldeunterlagen, Amtsbescheide und Korrespondenz hängen an der Akte. Gelöst, wenn ein Bearbeiter eine Datei hochlädt und jeder berechtigte Benutzer sie herunterladen kann.

## Nutzergeschichten
- Als Bearbeiter möchte ich Dokumente an eine Akte hängen.
- Als Benutzer möchte ich Dokumente einer Akte ansehen und herunterladen.

## Requirements

### REQ-050: Dokument hochladen
Status: active

Eine Datei mit Titel und Kategorie (Anmeldeunterlagen, Amtsbescheid, Korrespondenz, Sonstiges) wird an eine Akte gehängt. Hochladen dürfen Admin und Bearbeiter.

Akzeptanzkriterien:
1. WENN ein Bearbeiter eine Datei mit Titel und Kategorie hochlädt, DANN SOLL das System sie speichern und in der Aktenansicht mit Titel, Kategorie, Dateiname, Größe, Datum (TT.MM.JJJJ) und Benutzer auflisten.
2. FALLS die Datei größer als 25 MB ist, DANN SOLL das System sie ablehnen.
3. FALLS der Dateityp nicht zu den erlaubten gehört (PDF, Word, Excel, Bilder, Text) oder der Inhalt nicht zur Endung passt, DANN SOLL das System sie ablehnen.
4. FALLS das Speichern der Datei fehlschlägt, DANN SOLL das System keinen Eintrag in der Akte anlegen.
5. FALLS keine Datei gewählt oder die Datei leer ist, der Titel fehlt oder länger als 200 Zeichen ist oder die Kategorie unbekannt ist, DANN SOLL das System das Speichern ablehnen.
6. FALLS beim Hochladen Eingaben ungültig sind, DANN SOLL das Formular Titel und Kategorie behalten und jeden Fehler beim betroffenen Feld nennen.
7. FALLS die Akte nicht (mehr) existiert, DANN SOLL das System das Speichern mit einem Hinweis ablehnen.
8. WENN ein Dokument hochgeladen wird, DANN SOLL das System dies mit Benutzer, Zeitpunkt und neuem Wert in der Historie der Akte protokollieren; kann der Eintrag nicht gespeichert werden, SOLL das Dokument nicht gespeichert werden.
9. FALLS ein Benutzer mit der Rolle Lesen hochlädt, DANN SOLL das System dies serverseitig ablehnen.
10. WENN ein Benutzer eine Datei wählt und das Titelfeld leer ist, DANN SOLL das Formular den Titel mit dem Dateinamen ohne Endung vorbelegen; ein bereits eingegebener Titel bleibt unverändert.
11. FALLS das Hochladen wegen ungültiger Eingaben abgelehnt wird, DANN SOLL das Formular darauf hinweisen, dass die Datei erneut gewählt werden muss (Browser behalten gewählte Dateien nicht).

Annahmen: Der Dateiname bleibt als Anzeigename erhalten (ohne Pfadanteile und Steuerzeichen, höchstens 200 Zeichen); die Datei selbst liegt unter einem vom Nutzer unabhängigen Namen. Erlaubte Endungen: pdf, doc, docx, xls, xlsx, png, jpg, jpeg, gif, txt.

### REQ-051: Dokument herunterladen
Status: active

Berechtigte laden Dokumente mit ursprünglichem Dateinamen herunter.

Akzeptanzkriterien:
1. WENN ein angemeldeter Benutzer ein Dokument anfordert, DANN SOLL das System die Datei mit ursprünglichem Namen als Download ausliefern.
2. FALLS ein nicht angemeldeter Besucher die Adresse eines Dokuments aufruft, DANN SOLL das System dies ablehnen.
3. FALLS das Dokument nicht existiert, DANN SOLL das System eine verständliche Fehlermeldung zeigen.
4. Das System SOLL Dokumente über die Download-Adresse nie im Browser darstellen oder ausführen, sondern nur als Download ausliefern.

### REQ-053: Dokument im Browser ansehen
Status: active

Berechtigte sehen PDF, Bilder (PNG, JPG, GIF) und Textdateien direkt in der Anwendung, ohne die Datei herunterzuladen. Word und Excel bleiben Download.

Akzeptanzkriterien:
1. WENN ein angemeldeter Benutzer bei einem PDF, Bild oder einer Textdatei „Ansehen“ wählt, DANN SOLL das System das Dokument auf einer Ansichtsseite der Anwendung darstellen und dort einen Download-Link anbieten.
2. Das System SOLL für Word- und Excel-Dokumente kein „Ansehen“ anbieten, sondern nur den Download.
3. FALLS ein nicht angemeldeter Besucher die Ansicht oder den Inhalt aufruft, DANN SOLL das System dies ablehnen.
4. FALLS das Dokument nicht existiert oder seine Datei nicht lesbar ist, DANN SOLL das System eine verständliche Fehlermeldung zeigen.
5. FALLS der Typ des Dokuments nicht ansehbar ist, DANN SOLL das System die Ansicht mit einem Hinweis ablehnen.
6. Das System SOLL Inhalte aus Uploads in der Ansicht nie als Skript oder Seite ausführen.
7. FALLS die Textdatei größer als 1 MB ist, DANN SOLL das System nur den Anfang zeigen und auf den Download hinweisen.

### REQ-052: Dokument löschen
Status: active

Bearbeiter dürfen Dokumente entfernen; der Vorgang wird protokolliert. Löschen ist endgültig.

Akzeptanzkriterien:
1. WENN ein Bearbeiter ein Dokument löscht, DANN SOLL das System es aus der Akte entfernen und den Vorgang mit Benutzer, Zeitpunkt und altem Wert in der Historie der Akte protokollieren.
2. FALLS ein Benutzer mit Rolle Lesen löschen will, DANN SOLL das System dies serverseitig ablehnen.
3. FALLS das Dokument nicht (mehr) existiert, DANN SOLL das System das Löschen mit einem Hinweis ablehnen.
4. FALLS der Protokolleintrag nicht gespeichert werden kann, DANN SOLL das System das Dokument nicht löschen.

## Nicht Teil dieses Features
- Versionierung von Dokumenten
- Volltextsuche in Dokumenten
- Vorschau von Word- und Excel-Dateien (nur Download; eine Umwandlung bräuchte schwere Zusatzbibliotheken)
- Virenscan

## Offene Fragen
Keine. Annahmen (Julian bitte bei Gelegenheit bestätigen):
- Dokumente liegen im Docker-Volume der Anwendung; Aufbewahrung und Backup liegen beim Betreiber.
- Löschen ist endgültig (kein Papierkorb), aber protokolliert.

## Prüfliste vor der Freigabe
- [x] Keine `[KLÄREN: …]` mehr offen
- [ ] Jedes Kriterium ist ein einzelner, testbarer SOLL-Satz
- [ ] Fehlerfälle und Grenzwerte sind abgedeckt
- [ ] Keine Technik in dieser Datei (gehört in design.md)
- [ ] Keine spekulativen Funktionen
- [ ] Erfolg ist messbar

## Änderungshistorie
| Datum | Änderung | REQ / BUG | PR |
|-------|----------|-----------|----|
| 2026-12-10 | Entwurf beim Einrichten | alle | Setup-PR |
| 2026-12-15 | REQ-050 bis REQ-052 präzisiert und freigegeben (Fehlerfälle, Historie, Formularverhalten); offene Fragen als Annahmen entschieden | REQ-050, REQ-051, REQ-052 | dieser PR |
| 2026-12-15 | Ansicht im Browser für PDF, Bilder, Text (Download-Pfad bleibt reiner Anhang) | REQ-051, REQ-053 | dieser PR |
| 2026-12-15 | Titel aus Dateinamen vorbelegen, Hinweis zur erneuten Dateiwahl | REQ-050 | dieser PR |
