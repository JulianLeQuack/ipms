# Feature: Schutzrechtsakten und Familien

## Ziel
Alle Schutzrechte einer Organisation sind als Akten mit Typ, Land, Status und Aktenzeichen erfasst und zu Familien verknüpfbar. Gelöst, wenn eine Akte samt Familie, Beteiligten und Status in drei Klicks gefunden ist.

## Nutzergeschichten
- Als Bearbeiter möchte ich eine Akte mit Typ, Land, Anmelde- und Aktenzeichen anlegen.
- Als Bearbeiter möchte ich Akten einer Erfindung oder Marke zu einer Familie bündeln.
- Als Benutzer möchte ich Akten nach Aktenzeichen, Titel, Land und Status suchen.

## Requirements

### REQ-030: Akte anlegen und ändern
Status: active

Eine Akte hat interne Nummer, Typ (Patent, Marke, Gebrauchsmuster, Design), Titel, Land, Status und optional amtliches Aktenzeichen sowie Anmelde-, Veröffentlichungs- und Erteilungsdatum. Anlegen und ändern dürfen Admin und Bearbeiter; die Rolle Lesen sieht Akten nur.

Akzeptanzkriterien:
1. WENN ein Bearbeiter eine Akte mit Typ, Titel und Land anlegt, DANN SOLL das System sie mit eindeutiger interner Nummer speichern, mit Status in Vorbereitung.
2. FALLS Typ, Titel oder Land fehlen, DANN SOLL das System das Speichern ablehnen.
3. FALLS das Veröffentlichungsdatum vor dem Anmeldedatum liegt, DANN SOLL das System das Speichern ablehnen.
4. FALLS ein amtliches Aktenzeichen im selben Land bereits vergeben ist, DANN SOLL das System das Speichern ablehnen.
5. FALLS der Titel länger als 300 Zeichen ist, das Land/Amt weder ein gültiger ISO-Ländercode (zwei Buchstaben) noch ein Amtscode nach REQ-035 ist, der Typ unbekannt ist, das Aktenzeichen länger als 100 Zeichen ist oder ein Datum kein gültiges Datum im Format TT.MM.JJJJ ist, DANN SOLL das System das Speichern ablehnen.
6. WENN ein Bearbeiter die Daten einer Akte ändert und gültig speichert, DANN SOLL das System die neuen Werte übernehmen; der Status ändert sich dabei nicht (siehe REQ-031).
7. FALLS die zu ändernde Akte nicht (mehr) existiert, DANN SOLL das System die Änderung mit einem Hinweis ablehnen.
8. FALLS ein Benutzer mit der Rolle Lesen eine Akte anlegt oder ändert, DANN SOLL das System dies serverseitig ablehnen.
9. WENN eine Akte angelegt oder geändert wird, DANN SOLL das System dies mit Benutzer, Zeitpunkt sowie altem und neuem Wert protokollieren (Audit-Log, REQ-010).
10. FALLS der Protokolleintrag nicht gespeichert werden kann, DANN SOLL das System die Änderung nicht speichern.

Annahmen: Die interne Nummer lautet Jahr und laufende Nummer, z. B. `2026-0001`; das Jahr ist das des Anlegens, die Zählung beginnt je Jahr bei 1, Nummern werden nicht wiederverwendet. Titel und Aktenzeichen werden an den Rändern von Leerraum befreit. Marken haben in der ersten Version kein Feld für Nizza-Klassen. Eine Akte löschen ist nicht Teil der ersten Version (Akten werden zurückgenommen oder erlöschen).

### REQ-031: Status einer Akte
Status: active

Der Status folgt einer festen Liste: in Vorbereitung, angemeldet, erteilt bzw. eingetragen, abgelehnt, zurückgenommen, erloschen.

Akzeptanzkriterien:
1. WENN ein Bearbeiter den Status ändert, DANN SOLL das System den neuen Status mit Datum speichern.
2. FALLS der Status einer erloschenen Akte auf angemeldet gesetzt wird, DANN SOLL das System dies ablehnen.
3. FALLS der gewählte Status nicht in der Liste steht oder das Statusdatum kein gültiges Datum ist, DANN SOLL das System die Änderung ablehnen.
4. WENN der Status einer Akte geändert wird, DANN SOLL das System dies mit Benutzer, Zeitpunkt sowie altem und neuem Wert protokollieren; kann der Eintrag nicht gespeichert werden, SOLL die Änderung nicht gespeichert werden.
5. FALLS ein Benutzer mit der Rolle Lesen den Status ändert, DANN SOLL das System dies serverseitig ablehnen.
6. FALLS das Statusdatum in der Zukunft liegt (Berliner Datum), DANN SOLL das System die Änderung ablehnen.
7. FALLS ein Statuswechsel abgelehnt wird, DANN SOLL das System den Fehler am betroffenen Feld (Status oder Datum) zeigen und die gewählten Eingaben im Formular behalten; die Regel „angemeldet braucht einen Anmelder“ SOLL schon vor dem Absenden als Hinweis am Statusfeld stehen.

Annahme: Das Statusdatum ist das Datum des Statuswechsels; ohne Angabe gilt der heutige Tag. Beim Anlegen gilt der Status in Vorbereitung mit dem Tag des Anlegens.

### REQ-032: Beteiligte an Akten
Status: active

Akten verweisen mit einer Rolle (Anmelder, Erfinder, Vertreter, Mandant) auf Beteiligte. Hinzufügen und entfernen dürfen Admin und Bearbeiter; die Rolle Lesen sieht die Verknüpfungen nur.

Akzeptanzkriterien:
1. WENN ein Bearbeiter einen Beteiligten mit Rolle zu einer Akte hinzufügt, DANN SOLL das System die Verknüpfung speichern.
2. FALLS dieselbe Kombination aus Beteiligtem und Rolle bereits in der Akte existiert, DANN SOLL das System sie ablehnen.
3. FALLS eine Akte keinen Anmelder hat, DANN SOLL das System den Status angemeldet verweigern.
4. WENN ein Bearbeiter eine Verknüpfung entfernt, DANN SOLL das System sie löschen; existiert sie nicht (mehr), SOLL das System dies mit einem Hinweis melden.
5. FALLS die Akte oder der Beteiligte nicht (mehr) existiert oder die Rolle unbekannt ist, DANN SOLL das System das Hinzufügen mit einem Hinweis ablehnen.
6. FALLS ein Benutzer mit der Rolle Lesen Verknüpfungen hinzufügt oder entfernt, DANN SOLL das System dies serverseitig ablehnen.
7. WENN eine Verknüpfung hinzugefügt oder entfernt wird, DANN SOLL das System dies in der Historie der Akte mit Benutzer und Zeitpunkt protokollieren; kann der Eintrag nicht gespeichert werden, SOLL die Änderung nicht gespeichert werden.

### REQ-033: Familien
Status: active

Akten lassen sich zu einer Familie zusammenfassen (z. B. Prioritätsanmeldung und Auslandsanmeldungen). Zuordnen und entfernen dürfen Admin und Bearbeiter; die Rolle Lesen sieht Familien nur.

Akzeptanzkriterien:
1. WENN ein Bearbeiter eine Akte (über ihre interne Nummer) der Familie einer anderen Akte zuordnet, DANN SOLL das System alle Akten der Familie in der Aktenansicht anzeigen; hat die andere Akte noch keine Familie, SOLL das System eine anlegen.
2. FALLS eine Akte bereits einer anderen Familie angehört, DANN SOLL das System die Zuordnung ablehnen, bis sie dort entfernt wurde.
3. FALLS die Akte bereits dieser Familie angehört, die interne Nummer unbekannt ist oder eine Akte sich selbst zugeordnet wird, DANN SOLL das System die Zuordnung mit einem Hinweis ablehnen.
4. WENN ein Bearbeiter eine Akte aus ihrer Familie entfernt, DANN SOLL das System die Zuordnung aufheben; bleibt weniger als zwei Akten übrig, SOLL das System die Familie auflösen. Gehört die Akte keiner Familie an, SOLL das System dies melden.
5. FALLS ein Benutzer mit der Rolle Lesen zuordnet oder entfernt, DANN SOLL das System dies serverseitig ablehnen.
6. WENN eine Akte einer Familie zugeordnet oder aus ihr entfernt wird, DANN SOLL das System dies in der Historie jeder betroffenen Akte protokollieren; kann ein Eintrag nicht gespeichert werden, SOLL die Änderung nicht gespeichert werden.

Annahme: Eine Familie hat keinen eigenen Namen und wird als „Familie“ mit laufender Nummer protokolliert.

### REQ-034: Akten suchen und filtern
Status: active

Die Aktenliste ist nach Text, Typ, Land und Status filterbar. Alle angemeldeten Rollen dürfen suchen.

Akzeptanzkriterien:
1. WENN ein Benutzer einen Suchbegriff eingibt, DANN SOLL das System Akten zeigen, deren Titel, interne Nummer oder amtliches Aktenzeichen den Begriff enthält, ohne Beachtung der Groß- und Kleinschreibung.
2. FALLS kein Treffer vorliegt, DANN SOLL das System eine leere Liste mit Hinweis zeigen.
3. WENN ein Benutzer nach Typ, Land oder Status filtert, DANN SOLL das System nur Akten zeigen, die allen gewählten Filtern und dem Suchbegriff entsprechen.
4. WENN der Suchbegriff die Zeichen `%`, `_` oder `\` enthält, DANN SOLL das System sie als gewöhnlichen Text behandeln.
5. FALLS ein Filterwert unbekannt ist, DANN SOLL das System ihn ignorieren und alle Werte dieses Filters zeigen.

Annahme: Die Liste ist nach interner Nummer absteigend sortiert (neueste zuerst).

### REQ-035: Regionale und internationale Ämter
Status: active

Europäische Patente, Unionsmarken und internationale Anmeldungen laufen nicht bei einem Landesamt. Akten nennen deshalb „Land/Amt“; die Codes folgen WIPO ST.3.

Akzeptanzkriterien:
1. WENN ein Bearbeiter eine Akte anlegt oder ändert, DANN SOLL das System als Land/Amt neben allen Ländern die Ämter EP (Europäisches Patentamt), EM (EUIPO), WO (WIPO), BX (Benelux-Amt), EA (Eurasisches Patentamt), AP (ARIPO) und OA (OAPI) anbieten und speichern.
2. Die Auswahl SOLL die Ämter als eigene Gruppe vor den Ländern zeigen.
3. WENN eine Akte mit einem Amt angezeigt wird (Aktenliste, Akte, Fälligkeitsliste, Startseite, Protokoll), DANN SOLL das System den deutschen Namen des Amts zeigen.
4. WENN ein Benutzer Akten- oder Fälligkeitsliste nach Land/Amt filtert, DANN SOLL das System die Ämter als Filterwert anbieten und nur passende Einträge zeigen.
5. FALLS ein amtliches Aktenzeichen beim selben Amt bereits vergeben ist, DANN SOLL das System das Speichern ablehnen (wie REQ-030, 4).
6. FALLS für einen Beteiligten ein Amtscode statt eines Landes übermittelt wird, DANN SOLL das System das Speichern ablehnen (Beteiligte haben einen Sitz in einem Land).

Annahme: Typ und Amt werden nicht gegeneinander geprüft (z. B. EM nur für Marken und Designs), weil die Zuordnung je Amt und Schutzrechtsart Sonderfälle hat; die Wahl liegt beim Bearbeiter.

## Nicht Teil dieses Features
- Automatische Übernahme von Amtsdaten
- Priorität und Unterlagen im Detail (Prioritätsansprüche)
- Kosten und Rechnungen
- Akten löschen, Nizza-Klassen, Teilanmeldungen und Abzweigungen (erste Version)

## Bedrohungsbetrachtung
Schutzrechtsdaten sind vertraulich, auch vor der Anmeldung (Art. 11): Alle Seiten und Aktionen prüfen Anmeldung und Rolle auf dem Server. Eingaben werden validiert, Suche und Filter laufen über Parameter (kein SQL aus Eingaben), Ausgaben werden von React maskiert.

## Offene Fragen
Entschieden als Annahmen (siehe REQ-030): keine Nizza-Klassen, interne Nummer Jahr plus laufende Nummer, keine Teilanmeldungen und Abzweigungen in der ersten Version.

Umsetzung in Teilen: Teil 1 REQ-030, 031, 034 (fertig); Teil 2 REQ-032 mit REQ-023 (fertig); Teil 3 REQ-033 (Familien; dieser Stand).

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
| 2026-12-14 | Teil 1 umgesetzt: REQ-030, 031, 034 mit Rollen, Protokoll, Grenzwerten und Annahmen; offene Fragen als Annahmen entschieden | REQ-030, 031, 034 | dieser PR |
| 2026-12-14 | Teil 2 umgesetzt: REQ-032 (mit Entfernen, Rollen, Protokoll), Löschschutz REQ-023 | REQ-032, REQ-023 | dieser PR |
| 2026-12-14 | Teil 3 umgesetzt: REQ-033 Familien (Zuordnen, Entfernen, Rollen, Protokoll) | REQ-033 | dieser PR |
| 2026-12-15 | Regionale und internationale Ämter (EP, EM, WO, BX, EA, AP, OA) als Land/Amt | REQ-030, REQ-035 | – |
