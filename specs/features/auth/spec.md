# Feature: Benutzer, Login und Rollen

## Ziel
Nur angemeldete Personen mit passender Rolle sehen und ändern Daten. Gelöst, wenn ein Lesen-Benutzer nichts ändern kann und ein Admin Benutzer verwalten kann.

## Nutzergeschichten
- Als Admin möchte ich Benutzer anlegen und Rollen vergeben, damit nur Berechtigte Zugriff haben.
- Als Benutzer möchte ich mich mit E-Mail und Passwort anmelden und abmelden.
- Als Leser möchte ich Daten ansehen, ohne sie versehentlich ändern zu können.
- Als Betreiber einer neuen Installation möchte ich beim ersten Start einen Admin erhalten, damit überhaupt jemand Benutzer anlegen kann.
- Als Admin möchte ich das Passwort eines Benutzers zurücksetzen, damit jemand mit vergessenem Passwort oder nach einem Verdacht auf Missbrauch wieder sicher arbeiten kann.
- Als Benutzer möchte ich mein Passwort selbst ändern, damit ich es jederzeit ersetzen kann, wenn ich vermute, dass jemand es kennt.
- Als Admin möchte ich ein deaktiviertes Konto wieder aktivieren, damit eine zurückkehrende Person ihr Konto behält.
- Als Kanzlei möchte ich, dass eine Sitzung nicht unbegrenzt besteht, damit ein vergessener oder fremder Rechner nicht dauerhaft Zugriff hat.

## Requirements

### REQ-001: Anmelden und Abmelden
Status: active

Benutzer melden sich mit E-Mail und Passwort an und wieder ab. Eine Sitzung endet spätestens nach 8 Stunden ohne Aktivität und unabhängig davon spätestens 7 Tage nach der Anmeldung (REQ-009).

Annahme: Als Aktivität zählt jeder Seitenaufruf und jede Aktion des angemeldeten Benutzers.

Akzeptanzkriterien:
1. WENN ein Benutzer gültige Zugangsdaten eingibt, DANN SOLL das System ihn anmelden und zur Startseite führen.
2. FALLS E-Mail oder Passwort falsch sind, DANN SOLL das System eine allgemeine Fehlermeldung zeigen, die nicht verrät, welches von beidem falsch war.
3. FALLS ein Konto nach fünf Fehlversuchen in Folge gesperrt wird, DANN SOLL das System weitere Anmeldungen für 15 Minuten ablehnen.
4. FALLS während einer Sperre korrekte Zugangsdaten eingegeben werden, DANN SOLL das System die Anmeldung trotzdem ablehnen.
5. WENN ein Benutzer sich abmeldet, DANN SOLL das System die Sitzung beenden.
6. SOLANGE die letzte Aktivität einer Sitzung weniger als 8 Stunden zurückliegt und die Höchstdauer nach REQ-009 nicht erreicht ist, SOLL das System die Sitzung aufrechterhalten.
7. FALLS eine Sitzung 8 Stunden oder länger ohne Aktivität war, DANN SOLL das System sie beenden und den Benutzer beim nächsten Aufruf wie einen nicht angemeldeten Besucher behandeln.
8. FALLS die Datenbank nicht erreichbar ist, DANN SOLL das System Anmeldung und Zugriff verweigern, eine verständliche Fehlermeldung zeigen und nichts ändern.

### REQ-002: Zugriff nur mit Anmeldung
Status: active

Alle Seiten und Schnittstellen außer der Anmeldung sind geschützt.

Akzeptanzkriterien:
1. FALLS ein nicht angemeldeter Besucher eine geschützte Seite aufruft, DANN SOLL das System ihn zur Anmeldung umleiten.
2. FALLS eine nicht angemeldete Anfrage an eine Datenschnittstelle geht, DANN SOLL das System sie mit einem Berechtigungsfehler ablehnen.

### REQ-003: Rollen Admin, Bearbeiter, Lesen
Status: active

Jeder Benutzer hat genau eine Rolle; sie bestimmt, was er darf.

Akzeptanzkriterien:
1. SOLANGE ein Benutzer die Rolle Lesen hat, SOLL das System ihm jede ändernde Aktion verweigern, ausgenommen den eigenen Pflicht-Passwortwechsel nach REQ-005, den eigenen Passwortwechsel nach REQ-007 und das Abmelden.
2. SOLANGE ein Benutzer die Rolle Bearbeiter hat, SOLL das System ihm das Verwalten von Benutzern verweigern.
3. FALLS ein Benutzer eine Aktion ohne passende Rolle aufruft, DANN SOLL das System sie serverseitig ablehnen und nichts ändern.

### REQ-004: Benutzerverwaltung
Status: active

Admins legen Benutzer an, ändern Rollen und deaktivieren Konten. Das Zurücksetzen von Passwörtern (REQ-006) und das Reaktivieren deaktivierter Konten (REQ-008) gehören ebenfalls zur Benutzerverwaltung und sind dort beschrieben.

Akzeptanzkriterien:
1. WENN ein Admin einen Benutzer mit gültiger E-Mail, Rolle und Startpasswort anlegt, DANN SOLL das System den Benutzer speichern.
2. FALLS die E-Mail bereits vergeben ist, DANN SOLL das System das Anlegen ablehnen.
3. FALLS das Passwort kürzer als 12 Zeichen ist, DANN SOLL das System es ablehnen.
4. FALLS ein Admin den letzten aktiven Admin deaktiviert oder herabstuft, DANN SOLL das System das ablehnen.
5. WENN ein Konto deaktiviert wird, DANN SOLL das System bestehende Sitzungen des Benutzers beenden.
6. FALLS sich ein Benutzer mit deaktiviertem Konto anmelden will, DANN SOLL das System die Anmeldung mit derselben allgemeinen Fehlermeldung wie bei falschen Zugangsdaten ablehnen.
7. WENN ein Admin einen Benutzer anlegt, DANN SOLL das System für diesen Benutzer einen Passwortwechsel bei der ersten Anmeldung verlangen (Regeln nach REQ-005, Kriterien 9 bis 15).
8. FALLS beim Anlegen oder Ändern eines Benutzers die E-Mail ungültig ist, die Rolle keine der drei Rollen ist oder der Benutzer nicht existiert, DANN SOLL das System die Aktion mit einer verständlichen Fehlermeldung ablehnen und nichts ändern.

### REQ-005: Erster Admin und Pflicht zum Passwortwechsel
Status: active

Eine neue Installation hat noch keinen Benutzer. Beim Start legt das System deshalb einen ersten Admin aus der Konfiguration der Installation an (E-Mail und Startpasswort), sofern noch kein Admin existiert. Weil das Startpasswort in der Konfiguration steht, muss der erste Admin es bei der ersten Anmeldung ändern. Dasselbe gilt für jeden Benutzer, den ein Admin mit Startpasswort anlegt, weil der Admin dieses Passwort kennt. Bis zum Wechsel erreicht der Benutzer nur den Passwortwechsel und die Abmeldung.

Ohne Admin ist das System nicht nutzbar; deshalb bricht der Start bei fehlender oder ungültiger Konfiguration ab, statt ohne Admin weiterzulaufen.

Akzeptanzkriterien:
1. WENN das System startet und noch kein Admin existiert, DANN SOLL das System einen aktiven Admin mit der konfigurierten E-Mail und dem konfigurierten Startpasswort anlegen.
2. WENN das System startet und bereits ein Admin existiert, DANN SOLL das System keinen Benutzer anlegen und keinen bestehenden Benutzer verändern.
3. WENN das System startet und bereits ein Admin existiert, DANN SOLL das System auch ohne konfigurierte E-Mail und ohne konfiguriertes Startpasswort normal starten.
4. FALLS noch kein Admin existiert und E-Mail oder Startpasswort nicht konfiguriert sind, DANN SOLL das System den Start mit einer Fehlermeldung abbrechen, die den fehlenden Wert nennt.
5. FALLS noch kein Admin existiert und die konfigurierte E-Mail keine gültige E-Mail-Adresse ist, DANN SOLL das System den Start mit einer Fehlermeldung abbrechen, die die E-Mail als ungültig nennt.
6. FALLS noch kein Admin existiert und das konfigurierte Startpasswort kürzer als 12 Zeichen ist, DANN SOLL das System den Start mit einer Fehlermeldung abbrechen, die das Startpasswort als zu kurz nennt.
7. Das System SOLL das konfigurierte Startpasswort in keiner Meldung und keinem Protokoll ausgeben.
8. FALLS das System mehrfach gleichzeitig startet, DANN SOLL das System höchstens einen ersten Admin anlegen.
9. WENN sich ein Benutzer anmeldet, der sein Startpasswort noch nicht geändert hat (erster Admin oder von einem Admin angelegter Benutzer), DANN SOLL das System ihn statt zur Startseite zum Passwortwechsel führen.
10. FALLS ein Benutzer mit ausstehendem Passwortwechsel eine andere geschützte Seite als den Passwortwechsel aufruft, DANN SOLL das System ihn zum Passwortwechsel umleiten.
11. FALLS ein Benutzer mit ausstehendem Passwortwechsel eine Datenschnittstelle aufruft, DANN SOLL das System die Anfrage serverseitig mit einem Berechtigungsfehler ablehnen.
12. WENN ein Benutzer mit ausstehendem Passwortwechsel ein neues Passwort mit mindestens 12 Zeichen eingibt, das sich vom bisherigen unterscheidet, DANN SOLL das System es speichern, die Pflicht aufheben und ihn zur Startseite führen.
13. FALLS das neue Passwort kürzer als 12 Zeichen ist, DANN SOLL das System es mit einer verständlichen Fehlermeldung ablehnen und die Pflicht zum Passwortwechsel bestehen lassen.
14. FALLS das neue Passwort dem bisherigen gleicht, DANN SOLL das System es mit einer verständlichen Fehlermeldung ablehnen und die Pflicht zum Passwortwechsel bestehen lassen.
15. FALLS sich ein Benutzer mit ausstehendem Passwortwechsel abmeldet und erneut anmeldet, DANN SOLL das System die Pflicht zum Passwortwechsel beibehalten.
16. FALLS noch kein Admin existiert und die konfigurierte E-Mail bereits einem anderen Benutzer gehört, DANN SOLL das System den Start mit einer Fehlermeldung abbrechen, die die E-Mail als bereits vergeben nennt.

### REQ-006: Passwort eines Benutzers zurücksetzen
Status: active

Ein Admin vergibt einem Benutzer ein neues Startpasswort, etwa wenn das Passwort vergessen wurde oder der Verdacht besteht, dass es jemand anderes kennt. Weil der Admin dieses Passwort kennt, gilt danach wie beim Anlegen die Pflicht zum Passwortwechsel. Laufende Sitzungen des Benutzers enden, damit niemand mit dem alten Passwort angemeldet bleibt; eine Anmeldesperre nach Fehlversuchen wird aufgehoben, damit sich der Benutzer sofort mit dem neuen Startpasswort anmelden kann.

Annahme: Ein Admin setzt sein eigenes Passwort nicht zurück, sondern ändert es nach REQ-007. Das Zurücksetzen verlangt das bisherige Passwort nicht; für das eigene Konto würde es deshalb jedem, der eine fremde Sitzung eines Admins nutzt, das Passwort in die Hand geben, und es würde den Admin selbst abmelden.
Annahme: Auch das Passwort eines deaktivierten Kontos kann zurückgesetzt werden; das Konto bleibt dabei deaktiviert. So kann ein Admin vor dem Reaktivieren (REQ-008) ein neues Startpasswort vergeben.
Annahme: Ob das neue Startpasswort dem bisherigen Passwort gleicht, wird nicht geprüft; der Admin kennt das bisherige Passwort nicht, und der Benutzer muss es ohnehin ändern.
Annahme: Im Protokoll erscheint das Zurücksetzen als "Passwort geändert" mit dem Admin als Benutzer und dem betroffenen Benutzer als Objekt; daran unterscheidet es sich vom Wechsel durch den Benutzer selbst (REQ-007, REQ-005), bei dem Benutzer und Objekt dieselbe Person sind.

Akzeptanzkriterien:
1. WENN ein Admin für einen anderen Benutzer ein neues Startpasswort mit mindestens 12 Zeichen setzt, DANN SOLL das System es als Passwort dieses Benutzers speichern, sodass das bisherige Passwort nicht mehr zur Anmeldung taugt.
2. WENN ein Admin das Passwort eines Benutzers zurücksetzt, DANN SOLL das System von diesem Benutzer bei der nächsten Anmeldung einen Passwortwechsel verlangen (Regeln nach REQ-005, Kriterien 9 bis 15).
3. WENN ein Admin das Passwort eines Benutzers zurücksetzt, DANN SOLL das System alle bestehenden Sitzungen dieses Benutzers beenden.
4. WENN ein Admin das Passwort eines Benutzers zurücksetzt, DANN SOLL das System eine bestehende Anmeldesperre des Kontos (REQ-001, 3) aufheben und bisher gezählte Fehlversuche verwerfen.
5. WENN ein Admin das Passwort eines Benutzers zurücksetzt, DANN SOLL das System einen Protokolleintrag mit Aktion "Passwort geändert", dem Admin als Benutzer, Zeitpunkt und dem betroffenen Benutzer als Objekt ohne alten und neuen Wert speichern.
6. Das System SOLL das neue Startpasswort in keinem Protokolleintrag, keiner Meldung und keinem Betriebsprotokoll ausgeben.
7. WENN ein Admin das Passwort eines deaktivierten Kontos zurücksetzt, DANN SOLL das System das neue Startpasswort speichern und das Konto deaktiviert lassen.
8. FALLS das neue Startpasswort kürzer als 12 Zeichen ist, DANN SOLL das System das Zurücksetzen mit einer verständlichen Fehlermeldung ablehnen und nichts ändern.
9. FALLS der Benutzer nicht existiert, DANN SOLL das System das Zurücksetzen mit der Meldung "Benutzer nicht gefunden." ablehnen und nichts ändern.
10. FALLS ein Admin sein eigenes Passwort zurücksetzen will, DANN SOLL das System das mit einem Hinweis auf den eigenen Passwortwechsel (REQ-007) ablehnen und nichts ändern.
11. FALLS ein Benutzer ohne die Rolle Admin oder mit ausstehendem Passwortwechsel ein Passwort zurücksetzen will, DANN SOLL das System das serverseitig ablehnen und nichts ändern.
12. FALLS das Speichern des Protokolleintrags fehlschlägt, DANN SOLL das System das Zurücksetzen ablehnen, Passwort, Pflicht zum Passwortwechsel, Sitzungen und Anmeldesperre unverändert lassen und eine verständliche Fehlermeldung zeigen (wie REQ-102, 7).
13. FALLS die Datenbank nicht erreichbar ist, DANN SOLL das System das Zurücksetzen ablehnen, eine verständliche Fehlermeldung zeigen und nichts ändern.
14. FALLS sich der Benutzer gleichzeitig mit dem Zurücksetzen mit seinem bisherigen Passwort anmeldet, DANN SOLL das System danach keine Sitzung bestehen lassen, die mit dem bisherigen Passwort eröffnet wurde.

### REQ-007: Eigenes Passwort ändern
Status: active

Jeder angemeldete Benutzer, gleich welcher Rolle, kann sein Passwort jederzeit selbst ändern, zum Beispiel wenn er vermutet, dass jemand es kennt. Dafür gibt er sein aktuelles Passwort ein, damit niemand, der eine fremde offene Sitzung nutzt, das Passwort übernehmen kann. Aus demselben Grund zählt ein falsches aktuelles Passwort als Fehlversuch wie bei der Anmeldung: Sonst könnte jemand an einem offenen Rechner das Passwort beliebig oft raten, ohne dass die Anmeldesperre greift. Nach dem Wechsel enden alle anderen Sitzungen des Benutzers, weil sie mit dem alten Passwort entstanden sein können; die Sitzung, in der er das Passwort geändert hat, bleibt bestehen.

Annahme: Solange ein Pflicht-Passwortwechsel nach REQ-005 aussteht, gilt dieser statt des eigenen Passwortwechsels (REQ-005, 10).
Annahme: Wird das Konto durch Fehlversuche beim Passwortwechsel gesperrt, bleibt die laufende Sitzung bestehen; die Sperre wirkt wie in REQ-001 auf Anmeldungen und zusätzlich auf weitere Passwortwechsel.
Annahme: Ein falscher Versuch beim Passwortwechsel erzeugt keinen Protokolleintrag "Anmeldung fehlgeschlagen", weil er keine Anmeldung ist; die daraus entstehende Sperre wird wie jede Kontosperre protokolliert (REQ-013, 3).
Annahme: Leeres Feld für das aktuelle Passwort und zu kurzes oder gleiches neues Passwort sind Eingabefehler und zählen nicht als Fehlversuch.
Annahme: Wie beim Pflicht-Passwortwechsel gibt es kein Feld "Passwort wiederholen" (siehe "Nicht Teil dieses Features"); wer sich vertippt, erhält von einem Admin ein neues Startpasswort (REQ-006).

Akzeptanzkriterien:
1. WENN ein angemeldeter Benutzer ohne ausstehenden Passwortwechsel sein aktuelles Passwort richtig und ein neues Passwort mit mindestens 12 Zeichen eingibt, das sich vom aktuellen unterscheidet, DANN SOLL das System das neue Passwort speichern und eine Bestätigung zeigen.
2. Das System SOLL den eigenen Passwortwechsel jedem angemeldeten Benutzer ohne ausstehenden Passwortwechsel anbieten, unabhängig von seiner Rolle.
3. WENN ein Benutzer sein Passwort geändert hat, DANN SOLL das System alle anderen Sitzungen dieses Benutzers beenden und die Sitzung, in der er es geändert hat, bestehen lassen.
4. WENN ein Benutzer sein Passwort geändert hat, DANN SOLL das System einen Protokolleintrag mit Aktion "Passwort geändert", dem Benutzer als Benutzer und als Objekt, Zeitpunkt und ohne alten und neuen Wert speichern.
5. Das System SOLL das aktuelle und das neue Passwort in keinem Protokolleintrag, keiner Meldung und keinem Betriebsprotokoll ausgeben.
6. FALLS das eingegebene aktuelle Passwort falsch ist, DANN SOLL das System den Wechsel mit einer verständlichen Fehlermeldung ablehnen und das Passwort nicht ändern.
7. FALLS das eingegebene aktuelle Passwort falsch ist, DANN SOLL das System dies als Fehlversuch in Folge nach REQ-001, Kriterium 3 zählen, gemeinsam mit den Fehlversuchen bei der Anmeldung.
8. FALLS ein falsches aktuelles Passwort das Konto sperrt, DANN SOLL das System einen Protokolleintrag "Konto gesperrt" speichern und eine Meldung zeigen, die auf die vorübergehende Sperre hinweist.
9. FALLS während einer Anmeldesperre ein Passwortwechsel versucht wird, DANN SOLL das System ihn auch bei richtigem aktuellem Passwort ablehnen, auf die vorübergehende Sperre hinweisen und den Versuch nicht zählen.
10. WENN ein Benutzer sein Passwort mit richtigem aktuellem Passwort geändert hat, DANN SOLL das System die bisher gezählten Fehlversuche verwerfen.
11. FALLS das Feld für das aktuelle Passwort leer ist, DANN SOLL das System den Wechsel mit einer verständlichen Fehlermeldung ablehnen, nichts ändern und keinen Fehlversuch zählen.
12. FALLS das neue Passwort kürzer als 12 Zeichen ist, DANN SOLL das System den Wechsel mit einer verständlichen Fehlermeldung ablehnen, nichts ändern und keinen Fehlversuch zählen.
13. FALLS das neue Passwort dem aktuellen gleicht, DANN SOLL das System den Wechsel mit einer verständlichen Fehlermeldung ablehnen, nichts ändern und keinen Fehlversuch zählen.
14. FALLS das Speichern eines Protokolleintrags (Passwort geändert oder Konto gesperrt) fehlschlägt, DANN SOLL das System den Vorgang ablehnen, Passwort, Sitzungen, Fehlversuche und Sperre unverändert lassen und eine verständliche Fehlermeldung zeigen.
15. FALLS die Datenbank nicht erreichbar ist, DANN SOLL das System den Wechsel ablehnen, eine verständliche Fehlermeldung zeigen und nichts ändern.
16. FALLS derselbe Benutzer mehrere Passwortwechsel gleichzeitig abschickt, DANN SOLL das System höchstens einen davon mit dem bisherigen Passwort annehmen.
17. FALLS sich jemand gleichzeitig mit dem Passwortwechsel mit dem bisherigen Passwort anmeldet, DANN SOLL das System danach außer der Sitzung, in der das Passwort geändert wurde, keine Sitzung bestehen lassen, die mit dem bisherigen Passwort eröffnet wurde.

### REQ-008: Deaktiviertes Konto reaktivieren
Status: active

Ein Admin kann ein deaktiviertes Konto wieder aktivieren, etwa wenn eine Person zurückkehrt. Rolle und Passwort bleiben erhalten, damit Protokoll und Zuordnungen bei derselben Person bleiben.

Annahme: Beim Reaktivieren wird kein Passwortwechsel verlangt; der Admin kennt das bisherige Passwort nicht. Soll die Person ein neues Passwort bekommen, setzt der Admin es zusätzlich nach REQ-006 zurück, am besten vor dem Reaktivieren; dann gilt die Pflicht zum Passwortwechsel.
Annahme: Ein beim Deaktivieren bestehender Pflicht-Passwortwechsel bleibt bestehen; eine noch laufende Anmeldesperre wird durch das Reaktivieren nicht aufgehoben.

Akzeptanzkriterien:
1. WENN ein Admin ein deaktiviertes Konto reaktiviert, DANN SOLL das System das Konto als aktiv speichern, sodass sich der Benutzer mit seinem bisherigen Passwort wieder anmelden kann.
2. WENN ein Admin ein deaktiviertes Konto reaktiviert, DANN SOLL das System Rolle, Passwort und eine bestehende Pflicht zum Passwortwechsel unverändert lassen.
3. WENN ein Admin ein deaktiviertes Konto reaktiviert, DANN SOLL das System einen Protokolleintrag mit dem Admin als Benutzer, Zeitpunkt, dem Benutzer als Objekt, altem Status "deaktiviert" und neuem Status "aktiv" speichern.
4. FALLS das Konto bereits aktiv ist, DANN SOLL das System nichts ändern und keinen Protokolleintrag speichern.
5. FALLS der Benutzer nicht existiert, DANN SOLL das System das Reaktivieren mit der Meldung "Benutzer nicht gefunden." ablehnen und nichts ändern.
6. FALLS ein Benutzer ohne die Rolle Admin oder mit ausstehendem Passwortwechsel ein Konto reaktivieren will, DANN SOLL das System das serverseitig ablehnen und nichts ändern.
7. FALLS das Speichern des Protokolleintrags fehlschlägt, DANN SOLL das System das Reaktivieren ablehnen, das Konto deaktiviert lassen und eine verständliche Fehlermeldung zeigen (wie REQ-102, 7).
8. FALLS die Datenbank nicht erreichbar ist, DANN SOLL das System das Reaktivieren ablehnen, eine verständliche Fehlermeldung zeigen und nichts ändern.

### REQ-009: Höchstdauer einer Sitzung
Status: active

Zusätzlich zum Ende nach 8 Stunden ohne Aktivität (REQ-001) endet jede Sitzung spätestens 7 Tage nach der Anmeldung, auch wenn sie ständig genutzt wird. So bleibt ein vergessener oder fremder Rechner nicht dauerhaft angemeldet, und ein entwendeter Sitzungszugang verliert spätestens dann seinen Wert.

Annahme: 7 Tage heißt 7 × 24 Stunden ab dem Zeitpunkt der Anmeldung, unabhängig von Zeitumstellungen.
Annahme: Ein Passwortwechsel (REQ-005, REQ-007) verlängert die laufende Sitzung nicht; die Höchstdauer zählt weiter ab der Anmeldung.
Annahme: Sitzungen, die beim Einführen dieser Regel bereits bestehen, zählen ab ihrer tatsächlichen Anmeldung; Sitzungen, die dann schon 7 Tage oder älter sind, enden beim nächsten Aufruf.
Annahme: Das Ende durch die Höchstdauer ist wie das Ende durch Inaktivität keine Abmeldung und erzeugt keinen Protokolleintrag "Abmeldung".

Akzeptanzkriterien:
1. SOLANGE seit der Anmeldung einer Sitzung weniger als 7 Tage vergangen sind, SOLL das System die Sitzung nicht wegen ihrer Dauer beenden.
2. FALLS seit der Anmeldung einer Sitzung 7 Tage oder mehr vergangen sind, DANN SOLL das System sie beenden und den Benutzer beim nächsten Aufruf wie einen nicht angemeldeten Besucher behandeln (REQ-002), auch wenn die Sitzung bis zuletzt aktiv war.
3. WENN sich ein Benutzer nach dem Ende einer Sitzung durch die Höchstdauer erneut anmeldet, DANN SOLL das System eine neue Sitzung beginnen, für die die Höchstdauer ab dieser Anmeldung gilt.

## Nicht Teil dieses Features
- Selbstregistrierung
- Passwort-Zurücksetzen per E-Mail
- Zwei-Faktor-Anmeldung, Single Sign-on
- Bestätigungsfeld ("Passwort wiederholen") beim Passwortwechsel (gilt für REQ-005 und REQ-007)
- Anzeige und gezieltes Beenden einzelner Sitzungen; Abmelden aller Sitzungen ohne Passwortwechsel
- Regeln zur Passwortqualität über die Mindestlänge hinaus (z. B. Abgleich mit bekannten Passwörtern)
- Protokollierung von Anmeldeereignissen und von Änderungen an Benutzerkonten: gehört zum Feature Audit-Log (REQ-013, REQ-102, REQ-103), das nach diesem Feature gebaut wird; Anmeldung, Sitzungen und Rollen funktionieren ohne es. Das Audit-Log legt dort fest, wie Anmeldung, Abmeldung, Benutzerverwaltung und Start reagieren, wenn ein Eintrag nicht gespeichert werden kann.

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
| 2026-12-10 | Pflicht zum Passwortwechsel auch für von Admins angelegte Benutzer (Julian bestätigt); Start bricht ohne gültige Admin-Konfiguration ab (bestätigt) | REQ-004, REQ-005 | |
| 2026-12-10 | Klärung eingearbeitet: Sitzungsende nach 8 Stunden Inaktivität, Sperre auch bei korrekten Zugangsdaten, Anmeldung deaktivierter Konten, erster Admin per Konfiguration mit Pflicht zum Passwortwechsel (neu), Anmeldeereignisse an Audit-Log (REQ-013) abgegeben; alle freigegeben | REQ-001, REQ-004, REQ-005 | |
| 2026-12-10 | Analyse vor dem Design eingearbeitet: neues Kriterium REQ-001.8 (Datenbank nicht erreichbar), REQ-003.1 präzisiert (Pflicht-Passwortwechsel und Abmelden ausgenommen), neues Kriterium REQ-004.8 (ungültige E-Mail/Rolle, unbekannter Benutzer), REQ-005.10 auf geschützte Seiten bezogen, neues Kriterium REQ-005.16 (E-Mail des ersten Admins vergeben); Bestätigungsfeld und Reaktivieren unter "Nicht Teil dieses Features" | REQ-001, REQ-003, REQ-004, REQ-005 | |
| 2026-12-10 | Umgesetzt und getestet, Status active | REQ-001 bis REQ-005 | |
| 2026-12-11 | "Nicht Teil dieses Features" angepasst: auch Änderungen an Benutzerkonten werden im Audit-Log protokolliert (REQ-102, Klärung Julian); kein neues Verhalten in diesem Feature | REQ-001 bis REQ-005 (nur Text) | |
| 2026-12-15 | Kontosicherheit (Prüfbericht, Befunde S2 und S5, von Julian freigegeben): neu REQ-006 (Passwort zurücksetzen durch Admin), REQ-007 (eigenes Passwort ändern), REQ-008 (Konto reaktivieren), REQ-009 (Höchstdauer einer Sitzung, 7 Tage); REQ-001 Beschreibung und Kriterium 6 um die Höchstdauer ergänzt; REQ-003, 1 nimmt den eigenen Passwortwechsel aus; REQ-004 Beschreibung verweist auf REQ-006 und REQ-008; "Nicht Teil dieses Features" angepasst (freiwilliger Passwortwechsel und Reaktivieren entfernt, Sitzungsübersicht und Passwortqualität ergänzt) | REQ-001, REQ-003, REQ-004, REQ-006, REQ-007, REQ-008, REQ-009 | – |
| 2026-12-15 | Umgesetzt und getestet, Status active | REQ-006 bis REQ-009 | |
