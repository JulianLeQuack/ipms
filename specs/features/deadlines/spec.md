# Feature: Fristen und Jahresgebühren

## Ziel
Alle Fristen und Jahresgebühren einer Akte sind erfasst und in einer Fälligkeitsliste sichtbar. Gelöst, wenn keine offene Frist der nächsten 90 Tage fehlt und überfällige Fristen auffallen.

## Nutzergeschichten
- Als Bearbeiter möchte ich Fristen und Jahresgebühren an einer Akte erfassen und als erledigt markieren.
- Als Bearbeiter möchte ich eine Liste aller fälligen Fristen sehen.
- Als Admin möchte ich überfällige Fristen sofort erkennen.

## Requirements

### REQ-040: Fristen erfassen
Status: active

Eine Frist hat Art (Erwiderung, Zahlung, Jahresgebühr, Sonstige), Fälligkeitsdatum, optional eine Beschreibung und Status offen, erledigt oder storniert (REQ-044). Anlegen und erledigen dürfen Admin und Bearbeiter; die Rolle Lesen sieht Fristen nur.

Akzeptanzkriterien:
1. WENN ein Bearbeiter eine Frist mit Art und Fälligkeitsdatum an einer Akte anlegt, DANN SOLL das System sie mit Status offen speichern.
2. FALLS das Fälligkeitsdatum fehlt oder kein gültiges Datum ist, DANN SOLL das System das Speichern ablehnen.
3. FALLS die Art unbekannt ist oder die Beschreibung länger als 500 Zeichen ist, DANN SOLL das System das Speichern ablehnen.
4. FALLS die Akte nicht (mehr) existiert, DANN SOLL das System das Speichern mit einem Hinweis ablehnen.
5. WENN eine Frist als erledigt markiert wird, DANN SOLL das System das Erledigungsdatum (heutiger Tag) und den Benutzer speichern.
6. FALLS die Frist nicht (mehr) existiert oder bereits erledigt ist, DANN SOLL das System das Erledigen mit einem Hinweis ablehnen.
7. FALLS ein Benutzer mit der Rolle Lesen eine Frist anlegt oder erledigt, DANN SOLL das System dies serverseitig ablehnen.
8. WENN eine Frist angelegt oder erledigt wird, DANN SOLL das System dies mit Benutzer, Zeitpunkt sowie altem und neuem Wert in der Historie der Akte protokollieren; kann der Eintrag nicht gespeichert werden, SOLL die Änderung nicht gespeichert werden.
9. WENN ein Benutzer eine Akte öffnet, DANN SOLL das System deren Fristen nach Fälligkeit aufsteigend mit Art, Datum (TT.MM.JJJJ), Beschreibung und Status zeigen.
10. FALLS beim Anlegen Eingaben ungültig sind, DANN SOLL das Formular alle eingegebenen Werte behalten und jeden Fehler beim betroffenen Feld nennen.
11. Das System SOLL das Fälligkeitsdatum über eine Datumsauswahl erfassen lassen.
12. FALLS das Fälligkeitsdatum vor dem 01.01.1900 oder mehr als 10 Jahre nach heute liegt, DANN SOLL das System nicht speichern, beim Feld nachfragen, ob das Datum stimmt, und alle Eingaben behalten.
13. WENN der Benutzer dieses Datum unverändert bestätigt, DANN SOLL das System die Frist speichern. FALLS er das Datum danach ändert, DANN SOLL das System das neue Datum erneut prüfen.

Annahmen: Fristen werden nicht geändert oder gelöscht; ein Irrtum wird korrigiert, indem die falsche Frist mit Grund storniert (REQ-044) und eine neue angelegt wird; die stornierte bleibt als Nachweis sichtbar. Das System berechnet keine Fristen (Verfassung, Art. 13). Ob ein Fälligkeitsdatum in der Vergangenheit liegt, wird nicht geprüft (nachträgliche Erfassung ist erlaubt). Das Erledigungsdatum ist der heutige Tag in der Zeitzone Europe/Berlin; es lässt sich nicht frei wählen.

### REQ-041: Jahresgebühren
Status: active

Jahresgebühren sind Fristen der Art Jahresgebühr mit Gebührenjahr, Betrag und Währung, manuell erfasst.

Akzeptanzkriterien:
1. WENN ein Bearbeiter eine Jahresgebühr mit Gebührenjahr, Betrag, Währung und Fälligkeit erfasst, DANN SOLL das System sie speichern.
2. FALLS der Betrag negativ oder keine Zahl mit höchstens zwei Nachkommastellen ist, DANN SOLL das System das Speichern ablehnen.
3. FALLS die Währung kein gültiger ISO-4217-Code ist, DANN SOLL das System das Speichern ablehnen.
4. FALLS das Gebührenjahr keine ganze Zahl von 1 bis 99 ist, DANN SOLL das System das Speichern ablehnen.
5. FALLS für dieselbe Akte das Gebührenjahr bereits erfasst und nicht storniert ist, DANN SOLL das System das Speichern ablehnen, auch bei gleichzeitigem Speichern.
6. WENN ein Benutzer eine Akte öffnet, DANN SOLL das System bei Jahresgebühren Gebührenjahr und Betrag mit Währung zeigen.

Annahmen: Das Gebührenjahr ist das Laufjahr der Gebühr (z. B. 3 für die dritte Jahresgebühr). Die Währung ist im Formular mit EUR vorbelegt. Der Betrag wird ohne Tausendertrennzeichen mit Komma oder Punkt als Dezimaltrenner eingegeben und mit zwei Nachkommastellen angezeigt. Felder für Gebührenjahr, Betrag und Währung gelten nur für die Art Jahresgebühr.

### REQ-042: Fälligkeitsliste
Status: active

Eine Liste zeigt offene Fristen aller Akten nach Fälligkeit aufsteigend. Alle angemeldeten Benutzer dürfen sie sehen.

Akzeptanzkriterien:
1. WENN ein Benutzer die Fälligkeitsliste öffnet, DANN SOLL das System offene Fristen der nächsten 90 Tage (heute eingeschlossen) und alle überfälligen nach Datum aufsteigend zeigen, je mit Akte (interne Nummer, Titel, Land), Art, Datum (TT.MM.JJJJ) und Beschreibung.
2. WENN ein Benutzer nach Art, Land oder Akte (interne Nummer oder Titel) filtert, DANN SOLL das System nur passende Fristen zeigen.
3. SOLANGE eine offene Frist überfällig ist (Fälligkeit vor heute), SOLL das System sie in der Liste und an der Akte deutlich als überfällig kennzeichnen.
4. FALLS keine Frist passt, DANN SOLL das System dies ausdrücklich melden.
5. FALLS ein Filterwert unbekannt ist, DANN SOLL das System ihn ignorieren.
6. Erledigte Fristen SOLL das System in der Liste nicht zeigen.
7. WENN ein Benutzer mit Schreibrecht in der Fälligkeitsliste eine Frist nach Rückfrage als erledigt markiert, DANN SOLL das System sie wie an der Akte erledigen (Datum, Benutzer, Protokoll) und nicht mehr in der Liste zeigen. FALLS ein Benutzer nur lesen darf, DANN SOLL das System dort keinen Erledigen-Knopf zeigen.

Annahme: „Überfällig“ bedeutet Fälligkeit vor dem heutigen Tag (Europe/Berlin); am Fälligkeitstag ist die Frist noch nicht überfällig.

### REQ-043: Erinnerungen in der App
Status: active

Fristen, die in 14 Tagen oder früher fällig sind, werden nach der Anmeldung hervorgehoben.

Akzeptanzkriterien:
1. WENN sich ein Benutzer anmeldet, DANN SOLL das System die Anzahl überfälliger und in 14 Tagen (heute eingeschlossen) fälliger offener Fristen auf der Startseite zeigen, mit Verweis auf die Fälligkeitsliste.
2. FALLS keine Fristen anstehen, DANN SOLL das System dies ausdrücklich so anzeigen.
3. Die Startseite SOLL die Zahlen als getrennte Kennzahlen zeigen: überfällig, in den nächsten 14 Tagen fällig und offen in den nächsten 90 Tagen, jede mit Verweis auf die Fälligkeitsliste.
4. Die Startseite SOLL die nächsten höchstens fünf offenen Fristen (überfällige zuerst, überfällige gekennzeichnet) mit Datum, Art und Akte als Verweis auf den Reiter Fristen der Akte zeigen.

### REQ-044: Fristen stornieren
Status: active

Eine falsch erfasste Frist darf nicht als „erledigt“ markiert werden müssen, weil das den Nachweis verfälscht. Sie wird mit Pflichtgrund storniert und bleibt an der Akte sichtbar. Stornieren dürfen Admin und Bearbeiter.

Akzeptanzkriterien:
1. WENN ein Bearbeiter eine offene Frist mit einem Grund storniert, DANN SOLL das System sie mit Status storniert, Stornodatum (heutiger Tag), Benutzer und Grund speichern.
2. FALLS der Grund fehlt, nur aus Leerzeichen besteht oder länger als 500 Zeichen ist, DANN SOLL das System das Stornieren ablehnen und den Fehler beim Feld Grund nennen.
3. FALLS die Frist nicht (mehr) existiert, bereits erledigt oder bereits storniert ist, DANN SOLL das System das Stornieren mit einem Hinweis ablehnen.
4. FALLS ein Benutzer mit der Rolle Lesen eine Frist storniert, DANN SOLL das System dies serverseitig ablehnen.
5. WENN eine Frist storniert wird, DANN SOLL das System dies mit Benutzer, Zeitpunkt sowie altem und neuem Wert (Status, Storniert am, Storniert von, Grund) in der Historie der Akte protokollieren; kann der Eintrag nicht gespeichert werden, SOLL die Frist offen bleiben.
6. Stornierte Fristen SOLL das System weder in der Fälligkeitsliste noch in den Zahlen und nächsten Fristen der Startseite zeigen.
7. WENN ein Benutzer eine Akte öffnet, DANN SOLL das System stornierte Fristen mit der Kennzeichnung „storniert“, Datum, Benutzer und Grund zeigen.
8. WENN eine Jahresgebühr storniert ist, DANN SOLL das System dasselbe Gebührenjahr für diese Akte wieder annehmen.
9. WENN ein Bearbeiter an der Akte „Stornieren“ wählt, DANN SOLL das System vor dem Speichern nach dem Grund fragen; Abbrechen ändert nichts.

Annahme: Eine stornierte Frist lässt sich nicht wieder öffnen; bei einem Irrtum wird sie neu angelegt.

## Nicht Teil dieses Features
- E-Mail-Erinnerungen
- Automatische Fristberechnung aus Anmeldedaten oder Ländergesetzen
- Gebührenberechnung je Land

## Offene Fragen
Keine. Annahmen (Julian bitte bei Gelegenheit bestätigen):
- Fristen werden keiner Person zugeordnet; alle Bearbeiter sehen alle Fristen.
- Es gibt keine Vorfrist; nur das Fälligkeitsdatum zählt.
- „Heute“ ist der Kalendertag in Europe/Berlin.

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
| 2026-12-15 | REQ-040 und REQ-041 präzisiert und freigegeben (Fehlerfälle, Historie, Formularverhalten); offene Fragen als Annahmen entschieden | REQ-040, REQ-041 | #21 |
| 2026-12-15 | REQ-042 und REQ-043 präzisiert und freigegeben (Fehlerfälle, Überfälligkeit) | REQ-042, REQ-043 | dieser PR |
| 2026-12-15 | Erledigen direkt in der Fälligkeitsliste; Startseite mit Kennzahlen und nächsten Fristen | REQ-042, REQ-043 | – |
| 2026-12-15 | Fristen mit Pflichtgrund stornieren; stornierte Jahresgebühr gibt das Gebührenjahr frei | REQ-040, REQ-041, REQ-044 | – |
| 2026-12-15 | Rückfrage bei unplausiblem Fälligkeitsdatum (vor 1900 oder mehr als 10 Jahre voraus) | REQ-040 | – |
