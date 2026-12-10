# Feature: Benutzer, Login und Rollen

## Ziel
Nur angemeldete Personen mit passender Rolle sehen und ändern Daten. Gelöst, wenn ein Lesen-Benutzer nichts ändern kann und ein Admin Benutzer verwalten kann.

## Nutzergeschichten
- Als Admin möchte ich Benutzer anlegen und Rollen vergeben, damit nur Berechtigte Zugriff haben.
- Als Benutzer möchte ich mich mit E-Mail und Passwort anmelden und abmelden.
- Als Leser möchte ich Daten ansehen, ohne sie versehentlich ändern zu können.

## Requirements

### REQ-001: Anmelden und Abmelden
Status: draft

Benutzer melden sich mit E-Mail und Passwort an und wieder ab.

Akzeptanzkriterien:
1. WENN ein Benutzer gültige Zugangsdaten eingibt, DANN SOLL das System ihn anmelden und zur Startseite führen.
2. FALLS E-Mail oder Passwort falsch sind, DANN SOLL das System eine allgemeine Fehlermeldung zeigen, die nicht verrät, welches von beidem falsch war.
3. FALLS ein Konto nach fünf Fehlversuchen in Folge gesperrt wird, DANN SOLL das System weitere Anmeldungen für 15 Minuten ablehnen.
4. WENN ein Benutzer sich abmeldet, DANN SOLL das System die Sitzung beenden.

### REQ-002: Zugriff nur mit Anmeldung
Status: draft

Alle Seiten und Schnittstellen außer der Anmeldung sind geschützt.

Akzeptanzkriterien:
1. FALLS ein nicht angemeldeter Besucher eine geschützte Seite aufruft, DANN SOLL das System ihn zur Anmeldung umleiten.
2. FALLS eine nicht angemeldete Anfrage an eine Datenschnittstelle geht, DANN SOLL das System sie mit einem Berechtigungsfehler ablehnen.

### REQ-003: Rollen Admin, Bearbeiter, Lesen
Status: draft

Jeder Benutzer hat genau eine Rolle; sie bestimmt, was er darf.

Akzeptanzkriterien:
1. SOLANGE ein Benutzer die Rolle Lesen hat, SOLL das System ihm jede ändernde Aktion verweigern.
2. SOLANGE ein Benutzer die Rolle Bearbeiter hat, SOLL das System ihm das Verwalten von Benutzern verweigern.
3. FALLS ein Benutzer eine Aktion ohne passende Rolle aufruft, DANN SOLL das System sie serverseitig ablehnen und nichts ändern.

### REQ-004: Benutzerverwaltung
Status: draft

Admins legen Benutzer an, ändern Rollen und deaktivieren Konten.

Akzeptanzkriterien:
1. WENN ein Admin einen Benutzer mit gültiger E-Mail, Rolle und Startpasswort anlegt, DANN SOLL das System den Benutzer speichern.
2. FALLS die E-Mail bereits vergeben ist, DANN SOLL das System das Anlegen ablehnen.
3. FALLS das Passwort kürzer als 12 Zeichen ist, DANN SOLL das System es ablehnen.
4. FALLS ein Admin den letzten aktiven Admin deaktiviert oder herabstuft, DANN SOLL das System das ablehnen.
5. WENN ein Konto deaktiviert wird, DANN SOLL das System bestehende Sitzungen des Benutzers beenden.

## Nicht Teil dieses Features
- Selbstregistrierung
- Passwort-Zurücksetzen per E-Mail
- Zwei-Faktor-Anmeldung, Single Sign-on

## Offene Fragen
- [KLÄREN: Wie wird der erste Admin angelegt (Umgebungsvariable beim Start oder Setup-Befehl)?]
- [KLÄREN: Sitzungsdauer: Vorschlag 8 Stunden Inaktivität.]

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
