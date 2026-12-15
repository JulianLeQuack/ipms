# Feature: Frontend und Bedienbarkeit

## Ziel
Die Oberfläche wirkt einheitlich, ist per Tastatur und Screenreader bedienbar, verliert keine Eingaben und bleibt auch bei großen Datenmengen schnell. Gelöst, wenn alle bestehenden Seiten dieselben Komponenten und Design-Tokens nutzen und die Messwerte unten in CI eingehalten werden.

## Nutzergeschichten
- Als Sachbearbeiter möchte ich Formulare ohne Datenverlust korrigieren können, damit ich nach einem Fehler nichts neu tippen muss.
- Als Nutzer möchte ich eine einheitliche, übersichtliche Oberfläche, damit ich mich auf jeder Seite sofort zurechtfinde.
- Als Nutzer mit Tastatur oder Screenreader möchte ich alle Funktionen erreichen, damit ich nicht auf eine Maus angewiesen bin.

## Requirements

### REQ-130: Design-Grundlage und gemeinsame Komponenten
Status: active

Farben, Abstände und Schrift kommen aus zentralen Design-Tokens; Formularfelder und Meldungen sind gemeinsame Komponenten.

Akzeptanzkriterien:
1. Das System SOLL Farben, Abstände und Schriftgrößen aus zentral definierten Design-Tokens beziehen.
2. Das System SOLL für Text und Hintergrund der Tokens ein Kontrastverhältnis von mindestens 4,5:1 einhalten.
3. WENN ein Formularfeld einen Fehler hat, DANN SOLL das System den Fehlertext direkt am Feld zeigen, per `aria-describedby` mit dem Feld verknüpfen und das Feld mit `aria-invalid` markieren.
4. Das System SOLL jedes Formularfeld mit einer sichtbaren, per `for` verknüpften Beschriftung darstellen.
5. Das System SOLL Fokus per Tastatur sichtbar hervorheben.

### REQ-131: Datumsfelder mit Datepicker
Status: active

Akzeptanzkriterien:
1. Das System SOLL Datumsfelder mit Datepicker und Tastatureingabe im Format TT.MM.JJJJ anbieten.
2. FALLS ein ungültiges Datum eingegeben wird (z. B. 31.02.2026), DANN SOLL das System es mit einem Feldfehler ablehnen.

### REQ-132: Eingabeerhalt und Feldfehler in allen Formularen
Status: active

Akzeptanzkriterien:
1. FALLS die Validierung fehlschlägt, DANN SOLL das System alle eingegebenen Werte erhalten.
2. FALLS die Validierung fehlschlägt, DANN SOLL das System jeden Fehler am betroffenen Feld zeigen.
3. FALLS die Validierung fehlschlägt, DANN SOLL das System den Fokus auf das erste fehlerhafte Feld setzen.
4. Das System SOLL nach einem Fehler nie ein Passwort ins Formular zurückgeben; Anmeldung und Benutzeranlage zeigen ihre Fehler bewusst als Formularmeldung.
5. FALLS die Anmeldung fehlschlägt, DANN SOLL das System die eingegebene E-Mail-Adresse im Formular erhalten und nur das Passwort leeren.

### REQ-133: Einheitliche Seiten, Leer- und Ladezustände
Status: active

Akzeptanzkriterien:
1. Das System SOLL Tabellen, Dialoge, Meldungen und Seitenrahmen auf allen Seiten mit denselben Komponenten darstellen.
2. WENN eine Liste leer ist, DANN SOLL das System einen erklärenden Leerzustand zeigen.
3. WENN eine Aktion läuft, DANN SOLL das System innerhalb von 100 ms einen Ladezustand zeigen.
4. WENN ein Benutzer eine Seite mit ungespeicherten Änderungen verlässt, DANN SOLL das System warnen.
5. FALLS eine aufgerufene Seite, Akte, ein Beteiligter oder ein Dokument nicht existiert, DANN SOLL das System einen deutschen Hinweis im gewohnten Seitenrahmen mit einem Weg zur Startseite bzw. zurück zeigen.
6. Das System SOLL in der Hauptnavigation den Bereich der aktuellen Seite sichtbar und für Screenreader (aktuelle Seite) kennzeichnen.
7. Das System SOLL Status von Akten und Benutzern sowie überfällige Fristen als farbige Kennzeichnung mit Text darstellen; die Farbe allein trägt keine Information.

### REQ-134: Paginierte, sortier- und filterbare Listen
Status: active

Akzeptanzkriterien:
1. Das System SOLL Akten-, Fristen- und Beteiligtenlisten serverseitig paginieren (Standard 50 Einträge).
2. Das System SOLL diese Listen sortier- und filterbar machen.
3. WENN die Datenbank 50 000 Akten enthält, DANN SOLL das System eine Listenseite im p95 in höchstens 500 ms ausliefern.
4. FALLS eine angeforderte Seite oder Sortierung ungültig ist, DANN SOLL das System auf Seite 1 bzw. die Standardsortierung zurückfallen.

### REQ-135: Ladezeit und Bundle-Budget
Status: active

Akzeptanzkriterien:
1. Das System SOLL für Startseite, Akten- und Fälligkeitsliste einen Largest Contentful Paint unter 2,5 s und INP unter 200 ms erreichen.
2. Das System SOLL das JavaScript je Seite auf höchstens 200 KB (gzip) begrenzen.
3. FALLS das Budget überschritten wird, DANN SOLL die CI fehlschlagen (der Akzeptanztest misst gzip-Größe, LCP und Interaktionsdauer).

### REQ-136: Barrierefreiheit (Basis, WCAG 2.2 AA)
Status: active

Akzeptanzkriterien:
1. Das System SOLL alle Funktionen per Tastatur bedienbar machen und einen Link „Zum Inhalt springen“ bieten.
2. Das System SOLL auf den Kernseiten bei einer axe-Prüfung keine Verstöße zeigen.

### REQ-137: Rückfrage vor nicht umkehrbaren Aktionen
Status: active

Akzeptanzkriterien:
1. WENN ein Benutzer „Als erledigt markieren“, „Entfernen“ (Beteiligter aus Akte), „Beteiligten löschen“, „Dokument löschen“, „Diese Akte aus der Familie entfernen“ oder „Deaktivieren“ wählt, DANN SOLL das System erst nach einer Rückfrage mit „Bestätigen“ und „Abbrechen“ ausführen.
2. WENN der Benutzer abbricht, DANN SOLL das System nichts ändern.
3. Das System SOLL „Entfernen“, „Löschen“ und „Deaktivieren“ optisch von „Hinzufügen“ und „Speichern“ unterscheiden (rote Umrandung).
4. WENN ein Admin sein eigenes Konto deaktivieren will, DANN SOLL die Rückfrage darauf hinweisen.

### REQ-138: Kurze Wege zu Anlegen und Bereichen einer Akte
Status: active

Akzeptanzkriterien:
1. WENN ein Benutzer mit Schreibrecht die Akten- oder Beteiligtenliste öffnet, DANN SOLL das System oben einen Link „Neue Akte anlegen“ bzw. „Neuen Beteiligten anlegen“ zeigen, der zum Formular springt.
2. FALLS ein Benutzer nur lesen darf, DANN SOLL das System diesen Link nicht zeigen.
3. WENN ein Benutzer eine Akte öffnet, DANN SOLL das System unter dem Seitenkopf Reiter „Übersicht“, „Beteiligte“, „Fristen“, „Dokumente“ und „Familie“ zeigen, bei Beteiligten, Fristen, Dokumenten und Familie mit der Anzahl der Einträge, mit Schreibrecht zusätzlich „Daten bearbeiten“, und nur den Inhalt des gewählten Reiters darstellen.
4. Der gewählte Reiter SOLL gekennzeichnet sein (sichtbar und per `aria-current`) und über die Adresse (`?bereich=beteiligte|fristen|dokumente|familie|daten`) direkt aufrufbar sein. FALLS der Bereich unbekannt ist oder ein Benutzer ohne Schreibrecht „daten“ aufruft, DANN SOLL das System die Übersicht zeigen.
5. Der Seitenkopf einer Akte SOLL Aktenzeichen, Titel, Status als Kennzeichnung mit Datum, Typ und Land zeigen. Die Übersicht SOLL die Stammdaten und die nächsten höchstens drei offenen Fristen zeigen (überfällige gekennzeichnet), mit Schreibrecht zusätzlich das Formular „Status ändern“.
6. WENN ein Benutzer im Formular „Frist anlegen“ eine andere Art als Jahresgebühr wählt, DANN SOLL das System die Felder Gebührenjahr, Betrag und Währung nicht zeigen.
7. WENN ein Benutzer in der Fälligkeitsliste eine Akte öffnet, DANN SOLL das System den Reiter „Fristen“ dieser Akte zeigen.

### REQ-139: Startseite mit Schnellzugriff
Status: active

Die Startseite ist der Einstieg in die tägliche Arbeit: Fristen im Blick, häufige Aktionen mit einem Klick.

Akzeptanzkriterien:
1. WENN ein Benutzer die Startseite öffnet, DANN SOLL das System eine Aktensuche zeigen, die zur Aktenliste mit dem Suchbegriff führt.
2. WENN ein Benutzer mit Schreibrecht die Startseite öffnet, DANN SOLL das System Schnellaktionen „Neue Akte anlegen“ und „Neuen Beteiligten anlegen“ zeigen, die zum jeweiligen Formular führen.
3. FALLS ein Benutzer nur lesen darf, DANN SOLL das System diese Schnellaktionen nicht zeigen.

## Nicht Teil dieses Features
Mehrsprachigkeit, Dark Mode, eigene Komponentenbibliothek von Dritten.

## Änderungshistorie
| Datum | Änderung | REQ / BUG | PR |
|-------|----------|-----------|----|
| 2026-12-15 | Spec angelegt, REQ-130 umgesetzt | REQ-130 bis REQ-136 | #24 |
| 2026-12-15 | Datepicker, Feldfehler, Eingabeerhalt, Fokus | REQ-131, REQ-132 | #25 |
| 2026-12-15 | Listen seitenweise, sortierbar, Leerzustände der Listen | REQ-134 | #26 |
| 2026-12-15 | Ladezustand, Warnung bei ungespeicherten Änderungen, Bundle-/Vitals-Budget, axe, Sprunglink | REQ-133, REQ-135, REQ-136 | – |
| 2026-12-15 | Rückfrage vor Erledigen, Entfernen, Löschen, Deaktivieren | REQ-137 | – |
| 2026-12-15 | Neu-Anlegen-Link oben, Abschnittsnavigation der Akte | REQ-138 | – |
| 2026-12-15 | Rückfrage auch bei Dokument löschen | REQ-137 | – |
| 2026-12-15 | E-Mail bleibt nach fehlgeschlagener Anmeldung, deutsche Hinweisseite bei unbekannten Seiten, Rückfrage beim Entfernen aus der Familie | REQ-132, REQ-133, REQ-137 | – |
| 2026-12-15 | Neues Erscheinungsbild: Kopfzeile mit aktiver Navigation, Seitenkopf, Karten, Kennzeichnungen, Tabellenrahmen | REQ-130, REQ-133 | – |
| 2026-12-15 | Akte mit Seitenkopf und Reitern statt langer Seite, Jahresgebühr-Felder nur bei Jahresgebühr, Fälligkeitsliste öffnet den Reiter Fristen | REQ-138 | – |
| 2026-12-15 | Startseite mit Aktensuche und Schnellaktionen | REQ-139 | – |
