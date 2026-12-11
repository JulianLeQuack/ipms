# Feature: Audit-Log

## Ziel
Jede Änderung an Fachdaten und jedes Anmeldeereignis ist nachvollziehbar und nachträglich nicht veränderbar (Verfassung, Artikel 12). Gelöst, wenn ein Admin im Gesamtprotokoll zu jedem Eintrag Benutzer, Zeitpunkt, Ereignis und, bei Änderungen, alten wie neuen Wert findet und ihn nach Benutzer, Zeitraum und Objekttyp eingrenzen kann, und wenn jeder Benutzer die Historie eines Objekts abrufen kann, das er sehen darf.

Dieses Feature entsteht vor den Fachdaten (Bauplan Schritt 2). Es legt fest, wie protokolliert, gespeichert und angezeigt wird; die Fachdaten-Features (Beteiligte, Akten, Fristen, Dokumente) nutzen es später und weisen in eigenen Kriterien nach, dass ihre Änderungen nach REQ-010 protokolliert werden und ihre Historie nach REQ-104 abrufbar ist.

Annahme: "Fachdaten" sind die in Artikel 12 genannten Objekte: Akten (einschließlich ihrer Zuordnungen zu Beteiligten und Familien), Fristen und Jahresgebühren, Beteiligte, Dokumente.

## Nutzergeschichten
- Als Admin möchte ich sehen, wer wann was geändert hat, damit Fehler und Missbrauch aufklärbar sind.
- Als Admin möchte ich Anmeldeversuche und Kontosperren sehen, damit ich Angriffe auf Konten erkenne.
- Als Bearbeiter oder Leser möchte ich die Änderungshistorie eines Objekts (z. B. einer Akte) sehen, damit ich nachvollziehe, wie ein Wert zustande kam.

## Requirements

### REQ-010: Änderungen an Fachdaten protokollieren
Status: draft

Das Anlegen, Ändern und Löschen von Fachdaten erzeugt genau einen Protokolleintrag mit Benutzer, Zeitpunkt, Objekttyp, Objekt, Aktion und, je betroffenem Feld, altem und neuem Wert. Änderung und Eintrag gelingen nur gemeinsam.

[KLÄREN: Ist es als Abnahme dieses Features richtig, REQ-010 an einem Beispielobjekt nachzuweisen, das nur in Tests existiert, und jedem späteren Fachdaten-Feature ein eigenes Kriterium "Änderungen werden nach REQ-010 protokolliert" mitzugeben, das dort mit echten Objekten getestet wird? Vorschlag: ja; die Alternative, REQ-010 bis zum ersten Fachdaten-Feature offen zu lassen, liefert in diesem Feature keine prüfbare Grundlage.]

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
Status: draft

Einträge können von niemandem über die Anwendung verändert oder gelöscht werden, auch nicht von Admins. Benutzer und Zeitpunkt eines Eintrags bestimmt das System selbst.

Akzeptanzkriterien:
1. Das System SOLL keine Funktion zum Ändern oder Löschen von Protokolleinträgen anbieten.
2. FALLS ein Benutzer mit beliebiger Rolle einen Eintrag über eine Schnittstelle ändern oder löschen will, DANN SOLL das System dies ablehnen und den Eintrag unverändert lassen.
3. Das System SOLL Benutzer und Zeitpunkt jedes Eintrags selbst bestimmen und keine vom Benutzer übermittelten Angaben dafür übernehmen.
4. WENN ein Objekt gelöscht oder ein Benutzerkonto deaktiviert wird, DANN SOLL das System alle bestehenden Einträge zu diesem Objekt bzw. Benutzer unverändert behalten und weiter anzeigen.

### REQ-012: Gesamtprotokoll für Admins
Status: draft

Admins sehen alle Einträge (Fachdaten und Anmeldeereignisse) in einer Liste und grenzen sie nach Benutzer, Zeitraum und Objekttyp ein. Andere Rollen haben keinen Zugang.

Annahme: Zeitpunkte werden in der gesetzlichen Zeit Deutschlands (mit Sommerzeit) als TT.MM.JJJJ HH:MM:SS angezeigt; die Grenzen eines Zeitraums sind ganze Kalendertage in dieser Zeit.
Annahme: Benutzer werden mit ihrer E-Mail-Adresse angezeigt; zur Auswahl stehen alle Benutzer, auch deaktivierte.
Annahme: Der Filter nach Benutzer erfasst auch fehlgeschlagene Anmeldungen, deren eingegebene E-Mail die des gewählten Benutzers ist.
Annahme: Zur Auswahl als Objekttyp stehen nur Typen, die die Anwendung im jeweiligen Stand kennt (zunächst "Anmeldung", ab den Fachdaten-Features deren Typen).
Annahme: Die Liste zeigt 50 Einträge je Seite.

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

### REQ-013: Anmeldeereignisse protokollieren
Status: approved

Erfolgreiche und fehlgeschlagene Anmeldungen, Kontosperren und Abmeldungen aus dem Feature Benutzer, Login und Rollen (REQ-001) erzeugen einen Protokolleintrag. Sie sind nur im Gesamtprotokoll sichtbar, weil sie zu keiner Akte gehören.

Akzeptanzkriterien:
1. WENN sich ein Benutzer erfolgreich anmeldet, DANN SOLL das System einen Eintrag mit Benutzer, Zeitpunkt und Ereignis "Anmeldung erfolgreich" speichern.
2. WENN eine Anmeldung fehlschlägt, DANN SOLL das System einen Eintrag mit der eingegebenen E-Mail, Zeitpunkt und Ereignis "Anmeldung fehlgeschlagen" speichern.
3. WENN ein Konto wegen Fehlversuchen gesperrt wird, DANN SOLL das System einen Eintrag mit Benutzer, Zeitpunkt und Ereignis "Konto gesperrt" speichern.
4. WENN sich ein Benutzer abmeldet, DANN SOLL das System einen Eintrag mit Benutzer, Zeitpunkt und Ereignis "Abmeldung" speichern.
5. Das System SOLL in keinem Anmeldeeintrag ein eingegebenes Passwort speichern.
6. FALLS das Speichern des Eintrags zu einer erfolgreichen Anmeldung fehlschlägt, DANN SOLL das System die Anmeldung ablehnen (wie REQ-010, Kriterium 2).
### REQ-102: Änderungen an Benutzern protokollieren
Status: draft

[KLÄREN: Sollen Änderungen an Benutzerkonten protokolliert werden, obwohl Artikel 12 nur Akten, Fristen, Beteiligte und Dokumente nennt? Vorschlag: ja, mit den Kriterien unten (Anlegen, Rollenwechsel, Deaktivieren, Passwortwechsel, erster Admin beim Start), sichtbar nur im Gesamtprotokoll unter dem Objekttyp "Benutzer". Begründung: Wer Rollen vergibt oder Konten deaktiviert, bestimmt, wer vertrauliche Daten sieht und ändert (Artikel 11); ohne Eintrag ist eine Rechteausweitung nicht aufklärbar. Bei "nein" entfällt dieses Requirement (deprecated).]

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

### REQ-103: Anmeldeereignisse: Grenz- und Fehlerfälle
Status: draft

Ergänzt REQ-013 um Grenzfälle der Sperre, gleichzeitige Versuche, die Behandlung der eingegebenen E-Mail und das Verhalten, wenn ein Anmeldeeintrag nicht gespeichert werden kann.

[KLÄREN: Was soll geschehen, wenn der Eintrag zu einer fehlgeschlagenen Anmeldung, einer Kontosperre oder einer Abmeldung nicht gespeichert werden kann? Vorschlag: Fehlversuch und Sperre werden wie ein Ausfall nach REQ-001, Kriterium 8 behandelt (Meldung "derzeit nicht möglich", Fehlversuchszähler und Sperre unverändert, Kriterium 6); die Abmeldung wird trotzdem durchgeführt und der Ausfall dem Betreiber gemeldet (Kriterium 7). Begründung: Weil auch eine erfolgreiche Anmeldung ohne Eintrag abgelehnt wird (REQ-013, 6), gewinnt ein Angreifer nichts, wenn ungezählte Versuche nicht protokolliert werden; eine verweigerte Abmeldung dagegen ließe eine Sitzung an einem fremden Rechner offen.]

[KLÄREN: Soll bei einer fehlgeschlagenen Anmeldung die eingegebene E-Mail immer gespeichert werden, auch wenn sie keine gültige E-Mail-Adresse ist? Vorschlag: nein; gespeichert wird sie nur, wenn sie eine gültige E-Mail-Adresse ist (wie bei der Anmeldung bereinigt), sonst der Vermerk "ungültige Eingabe" (Kriterium 4). Begründung: Benutzer tippen gelegentlich ihr Passwort in das E-Mail-Feld; so landet es nicht im Protokoll (REQ-013, 5), und überlange Eingaben füllen das Protokoll nicht.]

Annahme: Ein Sitzungsende durch Inaktivität (REQ-001, 7) oder durch Deaktivierung des Kontos (REQ-004, 5) ist keine Abmeldung und erzeugt keinen Eintrag "Abmeldung".
Annahme: Auch eine erfolgreiche Anmeldung mit ausstehendem Passwortwechsel (REQ-005, 9) ist "Anmeldung erfolgreich".

Akzeptanzkriterien:
1. WENN der fünfte Fehlversuch in Folge ein Konto sperrt, DANN SOLL das System sowohl einen Eintrag "Anmeldung fehlgeschlagen" als auch einen Eintrag "Konto gesperrt" speichern.
2. WENN während einer Sperre eine Anmeldung abgelehnt wird, DANN SOLL das System einen Eintrag "Anmeldung fehlgeschlagen" und keinen weiteren Eintrag "Konto gesperrt" speichern.
3. FALLS mehrere Anmeldeversuche für dasselbe Konto gleichzeitig eingehen, DANN SOLL das System für jeden Versuch genau einen Eintrag und für jede dabei entstehende Sperre genau einen Eintrag "Konto gesperrt" speichern.
4. FALLS die eingegebene E-Mail leer, länger als 254 Zeichen oder keine gültige E-Mail-Adresse ist, DANN SOLL das System im Eintrag statt der Eingabe den Vermerk "ungültige Eingabe" speichern.
5. FALLS das Speichern des Eintrags zu einer erfolgreichen Anmeldung fehlschlägt, DANN SOLL das System die Meldung aus REQ-001, Kriterium 8 zeigen, keine Sitzung anlegen und den Fehlversuchszähler unverändert lassen.
6. FALLS das Speichern des Eintrags zu einer fehlgeschlagenen Anmeldung oder einer Kontosperre fehlschlägt, DANN SOLL das System die Meldung aus REQ-001, Kriterium 8 zeigen und Fehlversuchszähler und Sperre unverändert lassen.
7. FALLS das Speichern des Eintrags zu einer Abmeldung fehlschlägt, DANN SOLL das System die Sitzung trotzdem beenden und den fehlenden Eintrag dem Betreiber im Betriebsprotokoll melden.
8. Das System SOLL Anmeldeereignisse in keiner Historie eines Objekts zeigen.

### REQ-104: Historie eines Objekts
Status: draft

Jeder angemeldete Benutzer kann zu einem Objekt der Fachdaten, das er sehen darf, alle zugehörigen Einträge abrufen. Die Fachdaten-Features binden diese Historie in ihre Ansichten ein.

[KLÄREN: Was gehört zur Historie einer Akte? Vorschlag: die Einträge der Akte selbst und die ihrer Fristen, Jahresgebühren, Dokumente und Zuordnungen zu Beteiligten und Familien; Änderungen an den Stammdaten eines Beteiligten (z. B. Anschrift) erscheinen nur in der Historie des Beteiligten. Begründung: Bearbeiter fragen "was ist mit dieser Akte passiert", und eine geänderte Frist gehört dazu; die Anschrift eines Beteiligten betrifft dagegen viele Akten.]

[KLÄREN: Ist es als Abnahme dieses Features richtig, REQ-104 an einem Beispielobjekt nachzuweisen, das nur in Tests existiert, und die Anzeige in der Oberfläche jeweils mit dem Fachdaten-Feature abzunehmen, das das Objekt einführt (zuerst Beteiligte)? Vorschlag: ja, aus demselben Grund wie bei REQ-010.]

Annahme: Nach REQ-003 dürfen alle Rollen alle Fachdaten sehen; die Historie steht daher allen angemeldeten Rollen offen. Kommen später Einschränkungen hinzu, gelten sie auch für die Historie.

Akzeptanzkriterien:
1. WENN ein angemeldeter Benutzer die Historie eines Objekts öffnet, DANN SOLL das System alle Einträge zu diesem Objekt nach Zeitpunkt absteigend mit Zeitpunkt, Benutzer, Aktion sowie altem und neuem Wert je Feld zeigen.
2. Das System SOLL jeden Zeitpunkt in der Historie im Format TT.MM.JJJJ HH:MM:SS anzeigen.
3. WENN mehr als 50 Einträge zum Objekt vorliegen, DANN SOLL das System sie seitenweise zu je 50 zeigen.
4. FALLS zu einem Objekt keine Einträge vorliegen, DANN SOLL das System den Hinweis "Keine Änderungen protokolliert." zeigen.
5. FALLS das angefragte Objekt nicht existiert und nie existiert hat, DANN SOLL das System eine verständliche Fehlermeldung zeigen und keine Einträge anderer Objekte anzeigen.
6. FALLS ein Benutzer die Historie eines Objekts aufruft, das er nicht sehen darf, DANN SOLL das System dies serverseitig ablehnen und keine Einträge zeigen.
7. FALLS die Datenbank nicht erreichbar ist, DANN SOLL das System eine verständliche Fehlermeldung zeigen und keine unvollständige Historie als Ergebnis anzeigen.

## Nicht Teil dieses Features
- Export des Protokolls
- Aufbewahrungsfristen und Löschkonzept
- Annahme: Schutz gegen Personen mit direktem Zugriff auf Server oder Datenbank (z. B. Manipulationsnachweis über Prüfsummen); geschützt wird gegen Änderungen über die Anwendung (REQ-011).
- Protokollierung reiner Lesezugriffe (wer hat wann eine Akte angesehen)
- Volltextsuche in alten und neuen Werten
- Anzeige der Historie in den Ansichten der Fachdaten: kommt mit dem jeweiligen Fachdaten-Feature (siehe REQ-104)

## Offene Fragen
Die Marker stehen an den betroffenen Requirements:
- F1 (REQ-010): Abnahme ohne Fachdaten an einem Beispielobjekt in Tests? Vorschlag: ja.
- F2 (REQ-102): Benutzerverwaltung protokollieren? Vorschlag: ja (Anlegen, Rolle, Deaktivieren, Passwortwechsel, erster Admin).
- F3 (REQ-103): Ausfall des Eintrags bei Fehlversuch, Sperre, Abmeldung? Vorschlag: Fehlversuch und Sperre wie Datenbankausfall ohne Zustandsänderung; Abmeldung trotzdem, Meldung an den Betreiber.
- F4 (REQ-103): Eingegebene E-Mail nur speichern, wenn gültig? Vorschlag: ja, sonst "ungültige Eingabe".
- F5 (REQ-104): Umfang der Historie einer Akte? Vorschlag: Akte mit Fristen, Gebühren, Dokumenten und Zuordnungen; Stammdaten der Beteiligten getrennt.
- F6 (REQ-104): Abnahme ohne Fachdaten wie F1? Vorschlag: ja.

## Prüfliste vor der Freigabe
- [ ] Keine KLÄREN-Marker mehr offen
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
