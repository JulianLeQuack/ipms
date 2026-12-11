# Feature: Benutzer, Login und Rollen

## Ziel
Nur angemeldete Personen mit passender Rolle sehen und ändern Daten. Gelöst, wenn ein Lesen-Benutzer nichts ändern kann und ein Admin Benutzer verwalten kann.

## Nutzergeschichten
- Als Admin möchte ich Benutzer anlegen und Rollen vergeben, damit nur Berechtigte Zugriff haben.
- Als Benutzer möchte ich mich mit E-Mail und Passwort anmelden und abmelden.
- Als Leser möchte ich Daten ansehen, ohne sie versehentlich ändern zu können.
- Als Betreiber einer neuen Installation möchte ich beim ersten Start einen Admin erhalten, damit überhaupt jemand Benutzer anlegen kann.

## Requirements

### REQ-001: Anmelden und Abmelden
Status: active

Benutzer melden sich mit E-Mail und Passwort an und wieder ab. Eine Sitzung endet spätestens nach 8 Stunden ohne Aktivität.

Annahme: Als Aktivität zählt jeder Seitenaufruf und jede Aktion des angemeldeten Benutzers.

Akzeptanzkriterien:
1. WENN ein Benutzer gültige Zugangsdaten eingibt, DANN SOLL das System ihn anmelden und zur Startseite führen.
2. FALLS E-Mail oder Passwort falsch sind, DANN SOLL das System eine allgemeine Fehlermeldung zeigen, die nicht verrät, welches von beidem falsch war.
3. FALLS ein Konto nach fünf Fehlversuchen in Folge gesperrt wird, DANN SOLL das System weitere Anmeldungen für 15 Minuten ablehnen.
4. FALLS während einer Sperre korrekte Zugangsdaten eingegeben werden, DANN SOLL das System die Anmeldung trotzdem ablehnen.
5. WENN ein Benutzer sich abmeldet, DANN SOLL das System die Sitzung beenden.
6. SOLANGE die letzte Aktivität einer Sitzung weniger als 8 Stunden zurückliegt, SOLL das System die Sitzung aufrechterhalten.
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
1. SOLANGE ein Benutzer die Rolle Lesen hat, SOLL das System ihm jede ändernde Aktion verweigern, ausgenommen den eigenen Pflicht-Passwortwechsel nach REQ-005 und das Abmelden.
2. SOLANGE ein Benutzer die Rolle Bearbeiter hat, SOLL das System ihm das Verwalten von Benutzern verweigern.
3. FALLS ein Benutzer eine Aktion ohne passende Rolle aufruft, DANN SOLL das System sie serverseitig ablehnen und nichts ändern.

### REQ-004: Benutzerverwaltung
Status: active

Admins legen Benutzer an, ändern Rollen und deaktivieren Konten.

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

## Nicht Teil dieses Features
- Selbstregistrierung
- Passwort-Zurücksetzen per E-Mail
- Zwei-Faktor-Anmeldung, Single Sign-on
- Freiwilliger Passwortwechsel außerhalb der Pflicht aus REQ-005
- Bestätigungsfeld ("Passwort wiederholen") beim Passwortwechsel
- Reaktivieren deaktivierter Konten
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
