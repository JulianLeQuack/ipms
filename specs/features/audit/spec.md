# Feature: Audit-Log

## Ziel
Jede Änderung an Fachdaten und an Benutzerkonten sowie jedes Anmeldeereignis ist nachvollziehbar und nachträglich nicht veränderbar (Verfassung, Artikel 12). Gelöst, wenn ein Admin im Gesamtprotokoll zu jedem Eintrag Benutzer, Zeitpunkt, Ereignis und, bei Änderungen, alten wie neuen Wert findet und ihn nach Benutzer, Zeitraum und Objekttyp eingrenzen kann, und wenn jeder Benutzer die Historie eines Objekts abrufen kann, das er sehen darf.

Dieses Feature entsteht vor den Fachdaten (Bauplan Schritt 2). Es legt fest, wie protokolliert, gespeichert und angezeigt wird; die Fachdaten-Features (Beteiligte, Akten, Fristen, Dokumente) nutzen es später und weisen in eigenen Kriterien nach, dass ihre Änderungen nach REQ-010 protokolliert werden und ihre Historie nach REQ-104 abrufbar ist.

Annahme: "Fachdaten" sind die in Artikel 12 genannten Objekte: Akten (einschließlich ihrer Zuordnungen zu Beteiligten und Familien), Fristen und Jahresgebühren, Beteiligte, Dokumente.

## Nutzergeschichten
- Als Admin möchte ich sehen, wer wann was geändert hat, damit Fehler und Missbrauch aufklärbar sind.
- Als Admin möchte ich Anmeldeversuche und Kontosperren sehen, damit ich Angriffe auf Konten erkenne.
- Als Bearbeiter oder Leser möchte ich die Änderungshistorie eines Objekts (z. B. einer Akte) sehen, damit ich nachvollziehe, wie ein Wert zustande kam.

## Requirements

### REQ-010: Änderungen an Fachdaten protokollieren
Status: active

Das Anlegen, Ändern und Löschen von Fachdaten erzeugt genau einen Protokolleintrag mit Benutzer, Zeitpunkt, Objekttyp, Objekt, Aktion und, je betroffenem Feld, altem und neuem Wert. Änderung und Eintrag gelingen nur gemeinsam.

Abnahme: In diesem Feature werden die Kriterien an einem Beispielobjekt nachgewiesen, das nur in Tests existiert. Jedes spätere Fachdaten-Feature erhält ein eigenes Kriterium "Änderungen werden nach REQ-010 protokolliert" und weist es dort mit seinen echten Objekten nach.

Annahme: Ein Speichervorgang, der keinen Wert tatsächlich ändert, ist keine Änderung und erzeugt keinen Eintrag.
Annahme: Bei Dokumenten werden die beschreibenden Angaben (z. B. Dateiname, Größe, Akte) als Werte protokolliert, nicht der Dateiinhalt.

Akzeptanzkriterien:
1. WENN ein Benutzer Fachdaten anlegt, ändert oder löscht, DANN SOLL das System genau einen Eintrag mit Benutzer, Zeitpunkt, Objekttyp, Objekt, Aktion sowie altem und neuem Wert speichern.
2. FALLS das Speichern des Protokolleintrags fehlschlägt, DANN SOLL das System die Änderung zurückweisen, nichts an den Fachdaten ändern und eine verständliche Fehlermeldung zeigen.
3. WENN ein Benutzer ein Objekt der Fachdaten anlegt, DANN SOLL das System im Eintrag die Aktion "angelegt" und alle gespeicherten Felder als neue Werte speichern.
4. WENN ein Benutzer ein Objekt der Fachdaten ändert, DANN SOLL das System im Eintrag die Aktion "geändert" und genau die geänderten Felder mit altem und neuem Wert speichern.
5. WENN ein Benutzer ein Objekt der Fachdaten löscht, DANN SOLL das System im Eintrag die Aktion "gelöscht" und alle Felder vor dem Löschen als alte Werte speichern.
6. FALLS ein Speichervorgang keinen Wert tatsächlich ändert, DANN SOLL das System keinen Eintrag speichern.
7. FALLS die Änderung selbst abgelehnt wird oder fehlschlägt, DANN SOLL das System keinen Eintrag speichern.
8. FALLS zwei Benutzer dasselbe Objekt gleichzeitig ändern, DANN SOLL das System für jede gespeicherte Änderung genau einen Eintrag speichern, dessen alter Wert dem unmittelbar zuvor gespeicherten Wert entspricht.
9. Das System SOLL in keinem Eintrag Passwörter, Passwort-Hashes oder Sitzungskennungen als Wert speichern.

### REQ-011: Protokoll ist unveränderlich
Status: active

Einträge können von niemandem über die Anwendung verändert oder gelöscht werden, auch nicht von Admins. Benutzer und Zeitpunkt eines Eintrags bestimmt das System selbst.

Akzeptanzkriterien:
1. Das System SOLL keine Funktion zum Ändern oder Löschen von Protokolleinträgen anbieten.
2. FALLS ein Benutzer mit beliebiger Rolle einen Eintrag über eine Schnittstelle ändern oder löschen will, DANN SOLL das System dies ablehnen und den Eintrag unverändert lassen.
3. Das System SOLL Benutzer und Zeitpunkt jedes Eintrags selbst bestimmen und keine vom Benutzer übermittelten Angaben dafür übernehmen.
4. WENN ein Objekt gelöscht oder ein Benutzerkonto deaktiviert wird, DANN SOLL das System alle bestehenden Einträge zu diesem Objekt bzw. Benutzer unverändert behalten und weiter anzeigen.

### REQ-012: Gesamtprotokoll für Admins
Status: active

Admins sehen alle Einträge (Fachdaten, Benutzerkonten und Anmeldeereignisse) in einer Liste und grenzen sie nach Benutzer, betroffenem Konto, Zeitraum und Objekttyp ein. Andere Rollen haben keinen Zugang.

Annahme: Zeitpunkte werden in der gesetzlichen Zeit Deutschlands (mit Sommerzeit) als TT.MM.JJJJ HH:MM:SS angezeigt; die Grenzen eines Zeitraums sind ganze Kalendertage in dieser Zeit.
Annahme: Benutzer werden mit ihrer E-Mail-Adresse angezeigt; zur Auswahl stehen alle Benutzer, auch deaktivierte.
Annahme: Der Filter nach Benutzer erfasst auch fehlgeschlagene Anmeldungen, deren eingegebene E-Mail die des gewählten Benutzers ist.
Annahme: Zur Auswahl als Objekttyp stehen nur Typen, die die Anwendung im jeweiligen Stand kennt (zunächst "Anmeldung" und "Benutzer", ab den Fachdaten-Features deren Typen).
Annahme: Die Liste zeigt 50 Einträge je Seite.
Annahme: Geblättert wird zu älteren Einträgen und zurück zur ersten Seite; Seitenzahlen werden nicht angezeigt, zurück zur vorigen Seite geht über den Browser.
Annahme: "Einträge dieses Benutzers" sind Einträge, bei denen er der handelnde Benutzer ist, nicht solche, in denen sein Konto das geänderte Objekt ist. Diese zeigt der Filter "Betroffenes Konto" (Kriterium 18); beide Filter sind unabhängig und kombinierbar.

Akzeptanzkriterien:
1. WENN ein Admin das Gesamtprotokoll öffnet, DANN SOLL das System die Einträge nach Zeitpunkt absteigend zeigen, bei gleichem Zeitpunkt den später gespeicherten zuerst.
2. Das System SOLL zu jedem Eintrag Zeitpunkt, Benutzer, Ereignis bzw. Aktion, Objekttyp, Objekt sowie vorhandene alte und neue Werte zeigen.
3. Das System SOLL jeden Zeitpunkt im Format TT.MM.JJJJ HH:MM:SS anzeigen.
4. WENN ein Admin nach einem Benutzer filtert, DANN SOLL das System nur Einträge dieses Benutzers zeigen.
5. WENN ein Admin einen Zeitraum mit Anfangs- und Enddatum im Format TT.MM.JJJJ angibt, DANN SOLL das System nur Einträge zeigen, deren Zeitpunkt zwischen Beginn des Anfangstags und Ende des Endtags liegt.
6. WENN ein Admin nur ein Anfangs- oder nur ein Enddatum angibt, DANN SOLL das System den Zeitraum zur anderen Seite offen lassen.
7. WENN ein Admin nach einem Objekttyp filtert, DANN SOLL das System nur Einträge dieses Objekttyps zeigen.
8. WENN ein Admin mehrere Filter angibt, DANN SOLL das System nur Einträge zeigen, die alle Filter erfüllen.
9. WENN mehr als 50 Einträge passen, DANN SOLL das System sie seitenweise zu je 50 zeigen und beim Blättern die Filter beibehalten.
10. FALLS kein Eintrag zu den Filtern passt, DANN SOLL das System den Hinweis "Keine Einträge gefunden." zeigen.
11. FALLS das Anfangsdatum nach dem Enddatum liegt, DANN SOLL das System eine verständliche Fehlermeldung zeigen und keine Einträge anzeigen.
12. FALLS ein Datum nicht im Format TT.MM.JJJJ vorliegt oder kein gültiger Kalendertag ist, DANN SOLL das System eine verständliche Fehlermeldung zeigen und keine Einträge anzeigen.
13. FALLS ein unbekannter Objekttyp oder ein nicht existierender Benutzer als Filter übergeben wird, DANN SOLL das System eine verständliche Fehlermeldung zeigen und keine Einträge anzeigen.
14. FALLS eine ungültige oder nicht vorhandene Seite angefordert wird, DANN SOLL das System die erste Seite mit denselben Filtern zeigen.
15. FALLS während des Blätterns neue Einträge entstehen, DANN SOLL das System auf den folgenden Seiten keinen Eintrag doppelt zeigen und keinen beim Öffnen der ersten Seite vorhandenen auslassen.
16. FALLS ein angemeldeter Benutzer ohne Rolle Admin das Gesamtprotokoll aufruft, DANN SOLL das System dies serverseitig ablehnen und keine Einträge zeigen.
17. FALLS die Datenbank nicht erreichbar ist, DANN SOLL das System eine verständliche Fehlermeldung zeigen und keine unvollständige Liste als Ergebnis anzeigen.
18. WENN ein Admin nach einem betroffenen Konto filtert, DANN SOLL das System nur Einträge zeigen, deren Objekt dieses Benutzerkonto ist (Objekttyp "Benutzer"), unabhängig vom handelnden Benutzer; FALLS das Konto nicht existiert, DANN SOLL das System eine verständliche Fehlermeldung zeigen und keine Einträge anzeigen.

### REQ-013: Anmeldeereignisse protokollieren
Status: active

Erfolgreiche und fehlgeschlagene Anmeldungen, Kontosperren und Abmeldungen aus dem Feature Benutzer, Login und Rollen (REQ-001) erzeugen einen Protokolleintrag. Sie sind nur im Gesamtprotokoll sichtbar, weil sie zu keiner Akte gehören.

Akzeptanzkriterien:
1. WENN sich ein Benutzer erfolgreich anmeldet, DANN SOLL das System einen Eintrag mit Benutzer, Zeitpunkt und Ereignis "Anmeldung erfolgreich" speichern.
2. WENN eine Anmeldung fehlschlägt, DANN SOLL das System einen Eintrag mit der eingegebenen E-Mail, Zeitpunkt und Ereignis "Anmeldung fehlgeschlagen" speichern.
3. WENN ein Konto wegen Fehlversuchen gesperrt wird, DANN SOLL das System einen Eintrag mit Benutzer, Zeitpunkt und Ereignis "Konto gesperrt" speichern.
4. WENN sich ein Benutzer abmeldet, DANN SOLL das System einen Eintrag mit Benutzer, Zeitpunkt und Ereignis "Abmeldung" speichern.
5. Das System SOLL in keinem Anmeldeeintrag ein eingegebenes Passwort speichern.
6. FALLS das Speichern des Eintrags zu einer erfolgreichen Anmeldung fehlschlägt, DANN SOLL das System die Anmeldung ablehnen (wie REQ-010, Kriterium 2).

### REQ-102: Änderungen an Benutzern protokollieren
Status: active

Das Anlegen von Benutzern, Rollenwechsel, Deaktivierungen, abgeschlossene Pflicht-Passwortwechsel und das Anlegen des ersten Admins beim Start erzeugen einen Protokolleintrag; ebenso das Zurücksetzen eines Passworts durch einen Admin, das Reaktivieren eines Kontos und der eigene Passwortwechsel (Kriterien dazu in REQ-006 bis REQ-008). Sie sind nur im Gesamtprotokoll unter dem Objekttyp "Benutzer" sichtbar. Artikel 12 nennt Benutzerkonten nicht; sie werden trotzdem protokolliert, weil Rollen und Kontostatus bestimmen, wer vertrauliche Daten sieht und ändert (Artikel 11), und eine Rechteausweitung ohne Eintrag nicht aufklärbar wäre.

Akzeptanzkriterien:
1. WENN ein Admin einen Benutzer anlegt, DANN SOLL das System einen Eintrag mit Aktion "angelegt", dem Admin als Benutzer, Zeitpunkt, dem angelegten Benutzer als Objekt sowie E-Mail, Rolle und Status als neuen Werten speichern.
2. WENN ein Admin die Rolle eines Benutzers ändert, DANN SOLL das System einen Eintrag mit alter und neuer Rolle speichern.
3. WENN ein Admin ein Konto deaktiviert, DANN SOLL das System einen Eintrag mit altem Status "aktiv" und neuem Status "deaktiviert" speichern.
4. WENN ein Benutzer seinen Pflicht-Passwortwechsel abschließt, DANN SOLL das System einen Eintrag mit Aktion "Passwort geändert" ohne alten und neuen Wert speichern.
5. WENN das System beim Start den ersten Admin anlegt, DANN SOLL das System einen Eintrag mit Aktion "angelegt" und "System" als Benutzer speichern.
6. Das System SOLL in keinem Eintrag zu Benutzern ein Passwort, Startpasswort oder einen Passwort-Hash speichern.
7. FALLS das Speichern des Eintrags fehlschlägt, DANN SOLL das System die Aktion ablehnen, nichts am Benutzer ändern und eine verständliche Fehlermeldung zeigen.
8. FALLS das Speichern des Eintrags zum ersten Admin beim Start fehlschlägt, DANN SOLL das System den Start mit einer Fehlermeldung abbrechen und keinen Admin anlegen.
9. FALLS die Aktion abgelehnt wird (z. B. nach REQ-004, Kriterien 2, 3, 4 oder 8), DANN SOLL das System keinen Eintrag speichern.
10. WENN ein Admin im Gesamtprotokoll nach dem Objekttyp "Benutzer" filtert, DANN SOLL das System genau die Einträge zu Benutzerkonten zeigen.
11. Das System SOLL Einträge zu Benutzerkonten in keiner Historie eines Objekts der Fachdaten zeigen.
12. FALLS eine Aktion keinen Wert tatsächlich ändert (z. B. Rolle auf dieselbe Rolle setzen, ein bereits deaktiviertes Konto deaktivieren), DANN SOLL das System keinen Eintrag speichern.

### REQ-103: Anmeldeereignisse: Grenz- und Fehlerfälle
Status: active

Ergänzt REQ-013 um Grenzfälle der Sperre, gleichzeitige Versuche, die Behandlung der eingegebenen E-Mail und das Verhalten, wenn ein Anmeldeeintrag nicht gespeichert werden kann.

Kann der Eintrag zu einem Fehlversuch oder einer Sperre nicht gespeichert werden, wird die Anmeldung wie bei nicht erreichbarer Datenbank blockiert, ohne den Fehlversuch zu zählen. Weil auch eine erfolgreiche Anmeldung ohne Eintrag abgelehnt wird (REQ-013, 6), gewinnt ein Angreifer dadurch nichts. Eine Abmeldung wird dagegen immer durchgeführt, damit keine Sitzung an einem fremden Rechner offen bleibt; der fehlende Eintrag erscheint nur im Betriebsprotokoll.

Die eingegebene E-Mail einer fehlgeschlagenen Anmeldung wird nur gespeichert, wenn sie eine gültige E-Mail-Adresse ist, sonst der Vermerk "ungültige Eingabe". So landet ein versehentlich in das E-Mail-Feld getipptes Passwort in aller Regel nicht im Protokoll, und überlange Eingaben füllen es nicht.

Annahme: Gespeichert wird die E-Mail in der Form, in der die Anmeldung sie mit den Benutzerkonten vergleicht.
Annahme: Ein ins E-Mail-Feld getipptes Passwort, das die Form einer gültigen E-Mail-Adresse hat, ist nicht als Passwort erkennbar und wird als eingegebene E-Mail gespeichert. REQ-013, Kriterium 5 und REQ-090, Kriterium 2 beziehen sich auf die Eingabe im Passwortfeld.
Annahme: Wird eine Abmeldung mehrfach abgeschickt (z. B. Doppelklick, zweites Fenster), beendet nur der erste Vorgang eine Sitzung; die übrigen sind keine Abmeldung.

Annahme: Ein Sitzungsende durch Inaktivität (REQ-001, 7) oder durch Deaktivierung des Kontos (REQ-004, 5) ist keine Abmeldung und erzeugt keinen Eintrag "Abmeldung".
Annahme: Auch eine erfolgreiche Anmeldung mit ausstehendem Passwortwechsel (REQ-005, 9) ist "Anmeldung erfolgreich".

Akzeptanzkriterien:
1. WENN der fünfte Fehlversuch in Folge ein Konto sperrt, DANN SOLL das System sowohl einen Eintrag "Anmeldung fehlgeschlagen" als auch einen Eintrag "Konto gesperrt" speichern.
2. WENN während einer Sperre eine Anmeldung abgelehnt wird, DANN SOLL das System einen Eintrag "Anmeldung fehlgeschlagen" und keinen weiteren Eintrag "Konto gesperrt" speichern.
3. FALLS mehrere Anmeldeversuche für dasselbe Konto gleichzeitig eingehen, DANN SOLL das System für jeden Versuch genau einen Eintrag und für jede dabei entstehende Sperre genau einen Eintrag "Konto gesperrt" speichern.
4. FALLS die eingegebene E-Mail leer, länger als 254 Zeichen oder keine gültige E-Mail-Adresse ist, DANN SOLL das System im Eintrag statt der Eingabe den Vermerk "ungültige Eingabe" speichern.
5. FALLS das Speichern des Eintrags zu einer erfolgreichen Anmeldung fehlschlägt, DANN SOLL das System die Meldung aus REQ-001, Kriterium 8 zeigen, keine Sitzung anlegen und den Fehlversuchszähler unverändert lassen.
6. FALLS das Speichern des Eintrags zu einer fehlgeschlagenen Anmeldung oder einer Kontosperre fehlschlägt, DANN SOLL das System die Meldung aus REQ-001, Kriterium 8 zeigen und Fehlversuchszähler und Sperre unverändert lassen.
7. FALLS das Speichern des Eintrags zu einer Abmeldung fehlschlägt, DANN SOLL das System die Sitzung trotzdem beenden und den fehlenden Eintrag nur im Betriebsprotokoll melden, ohne dem Benutzer eine Fehlermeldung zu zeigen.
8. Das System SOLL Anmeldeereignisse in keiner Historie eines Objekts zeigen.
9. FALLS dieselbe Sitzung mehrfach abgemeldet wird, DANN SOLL das System genau einen Eintrag "Abmeldung" speichern.

### REQ-104: Historie eines Objekts
Status: active

Jeder angemeldete Benutzer kann zu einem Objekt der Fachdaten, das er sehen darf, alle zugehörigen Einträge abrufen. Die Fachdaten-Features binden diese Historie in ihre Ansichten ein.

Zur Historie einer Akte gehören auch die Einträge ihrer Fristen, Jahresgebühren, Dokumente und ihrer Zuordnungen zu Beteiligten und Familien, weil Bearbeiter wissen wollen, was mit der Akte insgesamt geschehen ist. Änderungen an den Stammdaten eines Beteiligten (z. B. Anschrift) betreffen viele Akten und erscheinen nur in der Historie des Beteiligten.

Abnahme: In diesem Feature werden die Kriterien an Beispielobjekten nachgewiesen, die nur in Tests existieren (einschließlich eines Beispielobjekts mit untergeordneten Objekten für die Kriterien 8 und 9). Die Anzeige in der Oberfläche und die Kriterien 8 und 9 mit echten Akten und Beteiligten nimmt jeweils das Fachdaten-Feature ab, das das Objekt einführt (zuerst Beteiligte).

Annahme: Nach REQ-003 dürfen alle Rollen alle Fachdaten sehen; die Historie steht daher allen angemeldeten Rollen offen. Kommen später Einschränkungen hinzu, gelten sie auch für die Historie.

Akzeptanzkriterien:
1. WENN ein angemeldeter Benutzer die Historie eines Objekts öffnet, DANN SOLL das System alle Einträge zu diesem Objekt nach Zeitpunkt absteigend mit Zeitpunkt, Benutzer, Aktion sowie altem und neuem Wert je Feld zeigen.
2. Das System SOLL jeden Zeitpunkt in der Historie im Format TT.MM.JJJJ HH:MM:SS anzeigen.
3. WENN mehr als 50 Einträge zum Objekt vorliegen, DANN SOLL das System sie seitenweise zu je 50 zeigen.
4. FALLS zu einem Objekt keine Einträge vorliegen, DANN SOLL das System den Hinweis "Keine Änderungen protokolliert." zeigen.
5. FALLS das angefragte Objekt nicht existiert und nie existiert hat, DANN SOLL das System eine verständliche Fehlermeldung zeigen und keine Einträge anderer Objekte anzeigen.
6. FALLS ein Benutzer die Historie eines Objekts aufruft, das er nicht sehen darf, DANN SOLL das System dies serverseitig ablehnen und keine Einträge zeigen.
7. FALLS die Datenbank nicht erreichbar ist, DANN SOLL das System eine verständliche Fehlermeldung zeigen und keine unvollständige Historie als Ergebnis anzeigen.
8. WENN ein Benutzer die Historie einer Akte öffnet, DANN SOLL das System neben den Einträgen der Akte auch die Einträge ihrer Fristen, Jahresgebühren, Dokumente und ihrer Zuordnungen zu Beteiligten und Familien zeigen.
9. Das System SOLL Änderungen an den Stammdaten eines Beteiligten nur in der Historie dieses Beteiligten und in keiner Historie einer Akte zeigen.

## Nicht Teil dieses Features
- Export des Protokolls
- Aufbewahrungsfristen und Löschkonzept
- Annahme: Schutz gegen Personen mit direktem Zugriff auf Server oder Datenbank (z. B. Manipulationsnachweis über Prüfsummen); geschützt wird gegen Änderungen über die Anwendung (REQ-011).
- Protokollierung reiner Lesezugriffe (wer hat wann eine Akte angesehen)
- Volltextsuche in alten und neuen Werten
- Anzeige der Historie in den Ansichten der Fachdaten: kommt mit dem jeweiligen Fachdaten-Feature (siehe REQ-104)

## Offene Fragen
Keine.

## Prüfliste vor der Freigabe
- [x] Keine KLÄREN-Marker mehr offen
- [x] Jedes Kriterium ist ein einzelner, testbarer SOLL-Satz
- [x] Fehlerfälle und Grenzwerte sind abgedeckt
- [x] Keine Technik in dieser Datei (gehört in design.md)
- [x] Keine spekulativen Funktionen
- [x] Erfolg ist messbar

## Änderungshistorie
| Datum | Änderung | REQ / BUG | PR |
|-------|----------|-----------|----|
| 2026-12-10 | Entwurf beim Einrichten | alle | Setup-PR |
| 2026-12-10 | Kriterium 6 geklärt (ablehnen), REQ-013 freigegeben | REQ-013 | |
| 2026-12-10 | Frage zu Anmeldeereignissen mit "ja" beantwortet; neues Requirement für Anmeldeereignisse | REQ-013 | |
| 2026-12-11 | Überarbeitung vor dem Design: REQ-010 präzisiert (Kriterien 1 und 2 inhaltlich beibehalten, ergänzt um Aktionen, nur geänderte Felder, keine leere Änderung, Atomarität, Nebenläufigkeit, keine Passwörter); REQ-011 um Admins, systembestimmte Angaben und gelöschte Objekte ergänzt; REQ-012 auf das Gesamtprotokoll beschränkt (Anzeige, Filter, Zeitformat, Seiten, Fehlerfälle), bisheriges Kriterium 1 (Historie einer Akte) nach REQ-104 verschoben; REQ-013 unverändert (Grenz- und Fehlerfälle in REQ-103); neu REQ-102 (Benutzerverwaltung, offen), REQ-103 (Grenz- und Fehlerfälle der Anmeldeereignisse), REQ-104 (Historie eines Objekts) | REQ-010, REQ-011, REQ-012, REQ-013, REQ-102, REQ-103, REQ-104 | |
| 2026-12-11 | Klärung eingearbeitet (Julian): Abnahme von REQ-010 und REQ-104 an Beispielobjekten in Tests, Fachdaten-Features weisen mit eigenen Kriterien nach; Benutzerkonten werden protokolliert (REQ-102, neu Kriterien 10 und 11, Objekttyp "Benutzer" in REQ-012); Ausfall des Eintrags bei Fehlversuch und Sperre blockiert die Anmeldung ohne Zählung, Abmeldung wird trotzdem durchgeführt, Fehler nur im Betriebsprotokoll (REQ-103.7 präzisiert); nur gültige E-Mail gespeichert, sonst "ungültige Eingabe"; Umfang der Akten-Historie (REQ-104, neu Kriterien 8 und 9); Ziel um Benutzerkonten ergänzt; alle freigegeben | REQ-010, REQ-011, REQ-012, REQ-102, REQ-103, REQ-104 | |
| 2026-12-11 | Befunde der Analyse vor dem Code: REQ-102 neu Kriterium 12 (Aktion ohne Wertänderung erzeugt keinen Eintrag); REQ-103 neu Kriterium 9 (mehrfaches Abmelden nur ein Eintrag) mit Annahme; REQ-103 Satz zum Passwort im E-Mail-Feld abgeschwächt, Annahme zu Passwörtern in E-Mail-Form (Bezug REQ-013, 5 und REQ-090, 2); REQ-012 Annahmen zum Blättern und zum Benutzerfilter. Bestätigung durch Julian im PR | REQ-012, REQ-102, REQ-103 | |
| 2026-12-11 | Umgesetzt und getestet, Status active | REQ-010, REQ-011, REQ-012, REQ-013, REQ-102, REQ-103, REQ-104 | |
| 2026-12-14 | REQ-012 Kriterium 18: Filter nach betroffenem Konto (Größe S, Wunsch Julian) | REQ-012 | |
| 2026-12-15 | REQ-102 Beschreibung: Zurücksetzen, Reaktivieren und eigener Passwortwechsel ergänzt (nur Text, Kriterien in REQ-006 bis REQ-008) | REQ-102 | |
