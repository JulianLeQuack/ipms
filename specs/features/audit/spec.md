# Feature: Audit-Log

## Ziel
Jede Änderung an Fachdaten ist nachvollziehbar. Gelöst, wenn zu jeder Änderung Benutzer, Zeitpunkt und alter wie neuer Wert einsehbar sind.

## Nutzergeschichten
- Als Admin möchte ich sehen, wer wann was geändert hat.
- Als Bearbeiter möchte ich die Änderungshistorie einer Akte sehen.

## Requirements

### REQ-010: Änderungen protokollieren
Status: draft

Das Anlegen, Ändern und Löschen von Fachdaten erzeugt einen Protokolleintrag.

Akzeptanzkriterien:
1. WENN ein Benutzer Fachdaten anlegt, ändert oder löscht, DANN SOLL das System einen Eintrag mit Benutzer, Zeitpunkt, Objekt, altem und neuem Wert speichern.
2. FALLS das Speichern des Protokolleintrags fehlschlägt, DANN SOLL das System auch die Änderung selbst zurückweisen.

### REQ-011: Protokoll ist nur lesbar
Status: draft

Einträge können nicht verändert oder gelöscht werden.

Akzeptanzkriterien:
1. Das System SOLL keine Funktion zum Ändern oder Löschen von Protokolleinträgen anbieten.
2. FALLS ein Benutzer einen Eintrag über die Schnittstelle ändern oder löschen will, DANN SOLL das System dies ablehnen.

### REQ-012: Protokoll ansehen
Status: draft

Admins sehen das gesamte Protokoll, Bearbeiter und Leser die Historie der Objekte, die sie sehen dürfen.

Akzeptanzkriterien:
1. WENN ein Benutzer die Historie einer Akte öffnet, DANN SOLL das System die Einträge zu dieser Akte nach Zeit absteigend zeigen.
2. WENN ein Admin das Gesamtprotokoll öffnet, DANN SOLL das System nach Benutzer, Zeitraum und Objekttyp filtern lassen.
3. FALLS ein Nicht-Admin das Gesamtprotokoll aufruft, DANN SOLL das System dies ablehnen.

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

## Nicht Teil dieses Features
- Export des Protokolls
- Aufbewahrungsfristen und Löschkonzept

## Offene Fragen
Keine.

## Prüfliste vor der Freigabe
- [ ] Keine KLÄREN-Marker mehr offen
- [ ] Jedes Kriterium ist ein einzelner, testbarer SOLL-Satz
- [ ] Fehlerfälle und Grenzwerte sind abgedeckt
- [ ] Keine Technik in dieser Datei (gehört in design.md)
- [ ] Keine spekulativen Funktionen
- [ ] Erfolg ist messbar

## Änderungshistorie
| Datum | Änderung | REQ / BUG | PR |
|-------|----------|-----------|----|
| 2026-12-10 | Entwurf beim Einrichten | alle | Setup-PR |
| 2026-12-10 | Kriterium 6 geklärt (ablehnen), REQ-013 freigegeben | REQ-013 | |
| 2026-12-10 | Frage zu Anmeldeereignissen mit "ja" beantwortet; neues Requirement für Anmeldeereignisse | REQ-013 | |
